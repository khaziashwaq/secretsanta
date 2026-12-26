-- Secretly: reference schema (design artefact).
-- The Identity, exchange, voting, wishlist, matching and notification tables are built: api/migrations is authoritative for them, and this file matches it.
-- The rest is the design for later milestones.
-- Conventions: UUID keys; money = bigint paise (*_paise); timestamptz in UTC; status = text + CHECK
-- (cheaper to evolve than native enums); every foreign key is indexed.
-- "Encrypted" columns hold AES-256-GCM output produced by the API, never by Postgres.

CREATE EXTENSION IF NOT EXISTS citext;

-- ───────────── Identity ─────────────
CREATE TABLE users (
  id                uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  email             citext NOT NULL UNIQUE,
  password_hash     text,                         -- argon2id; NULL for Google-only accounts
  role              text NOT NULL DEFAULT 'member' CHECK (role IN ('member','admin')),
  status            text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended','deleted')),
  token_version     integer NOT NULL DEFAULT 1,   -- raised to end every session at once
  email_verified_at timestamptz,
  phone_verified_at timestamptz,
  adult_attested_at timestamptz NOT NULL,         -- 18+ only
  terms_version     text NOT NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  updated_at        timestamptz NOT NULL DEFAULT now(),
  deleted_at        timestamptz
);

CREATE TABLE user_identities (                    -- Google OAuth-ready
  id         uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id    uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  provider   text NOT NULL,
  subject    text NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, subject)
);
CREATE INDEX ON user_identities (user_id);

CREATE TABLE refresh_tokens (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  family_id   uuid NOT NULL,                      -- replay of a rotated token revokes the family
  token_hash  bytea NOT NULL UNIQUE,              -- SHA-256; the raw token is never stored
  expires_at  timestamptz NOT NULL,
  rotated_at  timestamptz,
  revoked_at  timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON refresh_tokens (user_id);
CREATE INDEX ON refresh_tokens (family_id);

CREATE TABLE one_time_tokens (                    -- email verification, password reset
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id     uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  purpose     text NOT NULL CHECK (purpose IN ('verify_email','reset_password')),
  token_hash  bytea NOT NULL UNIQUE,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON one_time_tokens (user_id, purpose);

CREATE TABLE user_profiles (                      -- everything here may be shown to others, except pin_code
  user_id             uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  username            citext NOT NULL UNIQUE CHECK (username ~ '^[a-z0-9_]{3,24}$'),
  display_name        text NOT NULL CHECK (char_length(display_name) BETWEEN 1 AND 40),
  avatar_key          text NOT NULL DEFAULT 'parcel',  -- one of the bundled illustrations
  city                text,
  state_code          text,
  pin_code            text CHECK (pin_code ~ '^[1-9][0-9]{5}$'),  -- private: estimates only
  interests           text[] NOT NULL DEFAULT '{}',
  liked_categories    text[] NOT NULL DEFAULT '{}',
  disliked_categories text[] NOT NULL DEFAULT '{}',
  updated_at          timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE addresses (                          -- one private delivery/pickup address per row
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id        uuid NOT NULL REFERENCES users,
  key_version    smallint NOT NULL,
  ciphertext     bytea NOT NULL,                  -- recipient name, phone, lines, landmark (one JSON blob)
  nonce          bytea NOT NULL CHECK (octet_length(nonce) = 12),
  pin_code       text NOT NULL CHECK (pin_code ~ '^[1-9][0-9]{5}$'),
  city           text NOT NULL,
  state_code     text NOT NULL,
  is_default     boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  updated_at     timestamptz NOT NULL DEFAULT now()  -- edited in place; matching freezes a copy per assignment
);
CREATE INDEX ON addresses (user_id);
CREATE UNIQUE INDEX one_default_address ON addresses (user_id) WHERE is_default;

CREATE TABLE user_blocks (                        -- blocked pairs are never matched, in either direction
  blocker_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  blocked_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (blocker_id, blocked_id),
  CHECK (blocker_id <> blocked_id)
);
CREATE INDEX ON user_blocks (blocked_id);

-- ───────────── Exchanges, voting ─────────────
CREATE TABLE exchanges (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  creator_id           uuid NOT NULL REFERENCES users,
  creation_key         uuid NOT NULL,             -- the client's Idempotency-Key: a retry can't create a second one
  slug                 text NOT NULL UNIQUE,
  name                 text NOT NULL CHECK (char_length(name) BETWEEN 3 AND 80),
  description          text NOT NULL DEFAULT '',
  theme                text NOT NULL,
  cover_key            text NOT NULL,             -- key of a bundled illustration (no uploads in MVP)
  visibility           text NOT NULL CHECK (visibility IN ('public','private')),
  invite_version       integer NOT NULL DEFAULT 1, -- the invitation is derived from this and a server secret
  allowed_states       text[] CHECK (cardinality(allowed_states) > 0),  -- NULL = all India
  min_participants     integer NOT NULL,
  max_participants     integer NOT NULL,
  status               text NOT NULL DEFAULT 'open' CHECK (status IN
                         ('open','voting','review','matched','completed','cancelled')),
  cancel_reason        text CHECK (cancel_reason IN ('too_few_people','creator','no_match','admin')),
  winning_amount_paise bigint,
  join_deadline        timestamptz NOT NULL,
  voting_deadline      timestamptz NOT NULL,
  matching_at          timestamptz NOT NULL,
  dispatch_deadline    timestamptz NOT NULL,
  delivery_deadline    timestamptz NOT NULL,
  created_at           timestamptz NOT NULL DEFAULT now(),
  updated_at           timestamptz NOT NULL DEFAULT now(),
  UNIQUE (creator_id, creation_key),
  CHECK (min_participants >= 3 AND min_participants <= max_participants AND max_participants <= 500),
  CHECK (join_deadline <= voting_deadline
     AND voting_deadline + interval '24 hours' <= matching_at   -- time to leave if the budget is too high
     AND matching_at < dispatch_deadline
     AND dispatch_deadline < delivery_deadline),
  CHECK ((status = 'cancelled') = (cancel_reason IS NOT NULL)),
  CHECK (status IN ('open','voting','cancelled') OR winning_amount_paise IS NOT NULL)
);
CREATE INDEX exchanges_discovery ON exchanges (join_deadline, id) WHERE visibility = 'public' AND status = 'open';
CREATE INDEX ON exchanges (status);

CREATE TABLE exchange_members (                   -- one row per person per exchange
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exchange_id        uuid NOT NULL REFERENCES exchanges,
  user_id            uuid NOT NULL REFERENCES users,
  status             text NOT NULL DEFAULT 'active' CHECK (status IN ('active','left','withdrawn','removed')),
  max_total_paise    bigint CHECK (max_total_paise > 0),  -- private spending ceiling
  joined_at          timestamptz NOT NULL,
  ended_at           timestamptz,
  UNIQUE (exchange_id, user_id),                  -- rejoining reactivates this row
  UNIQUE (id, exchange_id),
  CHECK ((status = 'active') = (ended_at IS NULL)),
  backup_volunteer  boolean NOT NULL DEFAULT false,
  withdrawal_reason text,                         -- after matching only; administrators see it
  CHECK ((status = 'withdrawn') = (withdrawal_reason IS NOT NULL))
);
CREATE INDEX ON exchange_members (user_id);

CREATE TABLE budget_options (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  exchange_id   uuid NOT NULL REFERENCES exchanges ON DELETE CASCADE,
  amount_paise  bigint NOT NULL CHECK (amount_paise BETWEEN 10000 AND 1000000 AND mod(amount_paise, 100) = 0),
  UNIQUE (exchange_id, amount_paise),
  UNIQUE (id, exchange_id)
);

CREATE TABLE budget_votes (
  member_id    uuid PRIMARY KEY,                  -- one vote per member, enforced here
  exchange_id  uuid NOT NULL,
  option_id    uuid NOT NULL,
  voted_at     timestamptz NOT NULL,
  FOREIGN KEY (member_id, exchange_id) REFERENCES exchange_members (id, exchange_id) ON DELETE CASCADE,
  FOREIGN KEY (option_id, exchange_id) REFERENCES budget_options (id, exchange_id)
);
CREATE INDEX ON budget_votes (option_id, exchange_id);

-- ───────────── Wishlists ─────────────
CREATE TABLE wishlists (                          -- preferred categories live on user_profiles
  user_id    uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE,
  avoid      text NOT NULL DEFAULT '',
  note       text NOT NULL DEFAULT '',
  updated_at timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE wishlist_items (
  user_id  uuid NOT NULL REFERENCES wishlists ON DELETE CASCADE,
  position smallint NOT NULL CHECK (position BETWEEN 1 AND 5),
  title    text NOT NULL CHECK (char_length(title) BETWEEN 1 AND 120),
  url      text CHECK (url ~ '^https://'),        -- shown, never fetched
  note     text NOT NULL DEFAULT '',
  PRIMARY KEY (user_id, position)
);

CREATE TABLE match_runs (                         -- every attempt, successful or not
  id           uuid PRIMARY KEY,
  exchange_id  uuid NOT NULL REFERENCES exchanges,
  kind         text NOT NULL CHECK (kind IN ('initial','repair','admin_rematch','backup')),
  status       text NOT NULL CHECK (status IN ('succeeded','failed')),
  triggered_by uuid REFERENCES users,
  reason       text,
  created_at   timestamptz NOT NULL,
  CHECK (kind <> 'admin_rematch' OR (triggered_by IS NOT NULL AND reason IS NOT NULL))
);
CREATE UNIQUE INDEX one_initial_match ON match_runs (exchange_id) WHERE kind = 'initial' AND status = 'succeeded';
CREATE INDEX ON match_runs (exchange_id);
CREATE INDEX ON match_runs (triggered_by);

CREATE TABLE assignments (                        -- a changed match is a new row
  id           uuid PRIMARY KEY,
  exchange_id  uuid NOT NULL,
  match_run_id uuid NOT NULL REFERENCES match_runs,
  santa_id     uuid NOT NULL,
  recipient_id uuid NOT NULL,
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active','superseded','defaulted','lost')),
  kind         text NOT NULL DEFAULT 'primary' CHECK (kind IN ('primary','backup')),
  created_at   timestamptz NOT NULL,
  opened_at    timestamptz,                       -- when the Santa opened the parcel
  ended_at     timestamptz,
  FOREIGN KEY (santa_id, exchange_id)     REFERENCES exchange_members (id, exchange_id),
  FOREIGN KEY (recipient_id, exchange_id) REFERENCES exchange_members (id, exchange_id),
  CHECK (santa_id <> recipient_id),
  CHECK ((status = 'active') = (ended_at IS NULL))
);
CREATE UNIQUE INDEX one_gift_given    ON assignments (santa_id, kind) WHERE status = 'active';
CREATE UNIQUE INDEX one_gift_received ON assignments (recipient_id) WHERE status = 'active';
CREATE INDEX ON assignments (exchange_id);
CREATE INDEX ON assignments (match_run_id);
CREATE INDEX ON assignments (santa_id, exchange_id);
CREATE INDEX ON assignments (recipient_id, exchange_id);

CREATE TABLE delivery_addresses (                 -- sealed copy made at matching, erased when the membership ends
  member_id   uuid PRIMARY KEY REFERENCES exchange_members ON DELETE CASCADE,
  key_version smallint NOT NULL,
  ciphertext  bytea NOT NULL,                     -- bound to the member and their user id
  nonce       bytea NOT NULL CHECK (octet_length(nonce) = 12),
  pin_code    text NOT NULL,
  city        text NOT NULL,
  state_code  text NOT NULL,
  created_at  timestamptz NOT NULL
);

-- ───────────── Sending ─────────────
-- Tables for booking couriers and taking postage payments were designed but not built; see git history.
CREATE TABLE shipments (                          -- the recipient never sees the courier or number
  assignment_id   uuid PRIMARY KEY REFERENCES assignments,
  carrier         text NOT NULL CHECK (carrier IN ('india_post','dtdc','delhivery','blue_dart','other')),
  tracking_number text,
  sent_at         timestamptz NOT NULL,
  received_at     timestamptz,
  thank_you       text NOT NULL DEFAULT ''
);

CREATE TABLE problems (                           -- something wrong with a gift someone should receive
  id          uuid PRIMARY KEY,
  member_id   uuid NOT NULL REFERENCES exchange_members,
  kind        text NOT NULL CHECK (kind IN ('missing','damaged','unsafe','no_santa')),
  details     text NOT NULL DEFAULT '',
  resolution  text,
  created_at  timestamptz NOT NULL DEFAULT now(),
  resolved_at timestamptz,
  CHECK ((resolved_at IS NULL) = (resolution IS NULL))
);
CREATE UNIQUE INDEX one_open_problem ON problems (member_id) WHERE resolved_at IS NULL;
CREATE INDEX ON problems (member_id);

-- ───────────── Trust, admin, news ─────────────
CREATE TABLE reports (
  id              uuid PRIMARY KEY,
  reporter_id     uuid NOT NULL REFERENCES users,
  subject_user_id uuid REFERENCES users,
  exchange_id     uuid REFERENCES exchanges,
  details         text NOT NULL,
  resolution      text,
  created_at      timestamptz NOT NULL DEFAULT now(),
  resolved_at     timestamptz,
  CHECK (num_nonnulls(subject_user_id, exchange_id) = 1),
  CHECK ((resolved_at IS NULL) = (resolution IS NULL))
);
CREATE INDEX ON reports (created_at) WHERE resolved_at IS NULL;
CREATE INDEX ON reports (reporter_id);
CREATE INDEX ON reports (subject_user_id);
CREATE INDEX ON reports (exchange_id);

CREATE TABLE audit_logs (                         -- admin actions and address openings; only ever added to
  id         uuid PRIMARY KEY,
  actor_id   uuid NOT NULL REFERENCES users,
  action     text NOT NULL,
  subject_id uuid NOT NULL,
  reason     text NOT NULL DEFAULT '',
  created_at timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ON audit_logs (actor_id);
CREATE INDEX ON audit_logs (created_at);

CREATE TABLE notifications (                      -- in-app news and email outbox in one table; never names a pair
  id              uuid PRIMARY KEY,
  user_id         uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  exchange_id     uuid NOT NULL REFERENCES exchanges,
  kind            text NOT NULL,
  dedupe_key      text NOT NULL UNIQUE,
  email_status    text NOT NULL DEFAULT 'pending' CHECK (email_status IN ('pending','sent','skipped','failed')),
  attempts        smallint NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT now(),
  read_at         timestamptz,
  created_at      timestamptz NOT NULL DEFAULT clock_timestamp()
);
CREATE INDEX ON notifications (user_id, created_at);
CREATE INDEX ON notifications (exchange_id);
CREATE INDEX email_outbox ON notifications (next_attempt_at) WHERE email_status = 'pending';

-- ───────────── Plumbing ─────────────
CREATE TABLE rate_limits (                        -- fixed window; replaces Redis
  bucket        text NOT NULL,                    -- e.g. login:ip:<hash>
  window_start  timestamptz NOT NULL,
  hits          integer NOT NULL DEFAULT 1,
  PRIMARY KEY (bucket, window_start)
);
CREATE INDEX ON rate_limits (window_start);

-- Packed boxes. Only members with one are matched. The photo is erased when nobody needs it any more.
CREATE TABLE boxes (
    id uuid PRIMARY KEY,
    member_id uuid NOT NULL UNIQUE REFERENCES exchange_members (id),
    photo bytea,
    city text NOT NULL CHECK (char_length(city) BETWEEN 2 AND 60),
    state_code text NOT NULL,
    clue text NOT NULL DEFAULT '' CHECK (char_length(clue) <= 200),
    is_public boolean NOT NULL,
    review text NOT NULL DEFAULT 'pending' CHECK (review IN ('pending', 'approved', 'declined')),
    guesses integer NOT NULL DEFAULT 0,
    right_guesses integer NOT NULL DEFAULT 0 CHECK (right_guesses BETWEEN 0 AND guesses),
    packed_at timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ix_boxes_pending ON boxes (packed_at) WHERE review = 'pending';
-- Boxes missed before this no longer stop someone joining.
ALTER TABLE users ADD COLUMN forgiven_at timestamptz;
