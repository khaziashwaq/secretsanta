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
  cancel_reason        text CHECK (cancel_reason IN ('too_few_people','creator','no_match')),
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

CREATE TABLE exchange_members (                   -- a later milestone adds backup_volunteer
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
  kind         text NOT NULL CHECK (kind IN ('initial','repair','admin_rematch')),
  status       text NOT NULL CHECK (status IN ('succeeded','failed')),
  triggered_by uuid REFERENCES users,
  reason       text,
  created_at   timestamptz NOT NULL,
  CHECK (kind <> 'admin_rematch' OR (triggered_by IS NOT NULL AND reason IS NOT NULL))
);
CREATE UNIQUE INDEX one_initial_match ON match_runs (exchange_id) WHERE kind = 'initial' AND status = 'succeeded';
CREATE INDEX ON match_runs (exchange_id);
CREATE INDEX ON match_runs (triggered_by);

CREATE TABLE assignments (                        -- later milestones add backups and more statuses
  id           uuid PRIMARY KEY,
  exchange_id  uuid NOT NULL,
  match_run_id uuid NOT NULL REFERENCES match_runs,
  santa_id     uuid NOT NULL,
  recipient_id uuid NOT NULL,
  status       text NOT NULL DEFAULT 'active' CHECK (status IN ('active','superseded')),
  created_at   timestamptz NOT NULL,
  opened_at    timestamptz,                       -- when the Santa opened the parcel
  ended_at     timestamptz,
  FOREIGN KEY (santa_id, exchange_id)     REFERENCES exchange_members (id, exchange_id),
  FOREIGN KEY (recipient_id, exchange_id) REFERENCES exchange_members (id, exchange_id),
  CHECK (santa_id <> recipient_id),
  CHECK ((status = 'active') = (ended_at IS NULL))
);
CREATE UNIQUE INDEX one_gift_given    ON assignments (santa_id)     WHERE status = 'active';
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

-- ───────────── Shipping ─────────────
CREATE TABLE shipping_quotes (                    -- append-only: a new price is a new row
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id       uuid NOT NULL REFERENCES assignments,
  request_id          uuid NOT NULL,              -- groups the options shown together
  provider            text NOT NULL,              -- mock | self_ship | shiprocket | delhivery
  provider_ref        text,
  courier_name        text NOT NULL,
  service_level       text NOT NULL,
  price_kind          text NOT NULL CHECK (price_kind IN ('simulated','published_tariff','live_quote')),
  origin_pin          text NOT NULL,
  dest_pin            text NOT NULL,
  weight_grams        integer NOT NULL CHECK (weight_grams BETWEEN 1 AND 35000),
  length_mm           integer NOT NULL CHECK (length_mm > 0),
  width_mm            integer NOT NULL CHECK (width_mm > 0),
  height_mm           integer NOT NULL CHECK (height_mm > 0),
  shipping_paise      bigint NOT NULL CHECK (shipping_paise >= 0),
  tax_paise           bigint CHECK (tax_paise >= 0),   -- NULL = provider did not state it; UI must say so
  platform_fee_paise  bigint NOT NULL DEFAULT 0 CHECK (platform_fee_paise >= 0),
  total_paise         bigint GENERATED ALWAYS AS (shipping_paise + coalesce(tax_paise,0) + platform_fee_paise) STORED,
  quoted_at           timestamptz NOT NULL DEFAULT now(),
  expires_at          timestamptz NOT NULL,
  confirmed_at        timestamptz,                -- the sender agreed to exactly this row
  UNIQUE (id, assignment_id)
);
CREATE INDEX ON shipping_quotes (assignment_id, quoted_at DESC);

CREATE TABLE shipments (
  id                   uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id        uuid NOT NULL,
  quote_id             uuid NOT NULL,
  provider             text NOT NULL,
  provider_ref         text,
  awb                  text,
  label_key            text,
  status               text NOT NULL DEFAULT 'awaiting_shipment' CHECK (status IN
    ('awaiting_shipment','booking','booking_unknown','booking_failed','label_generated','pickup_scheduled',
     'picked_up','in_transit','out_for_delivery','delivered','delayed','failed_delivery',
     'returned_to_origin','cancelled')),
  charged_paise          bigint,                  -- what the sender paid; never changes after booking
  courier_billed_paise   bigint,                  -- what the courier billed us; difference is ours
  receipt_confirmed_at   timestamptz,
  last_synced_at         timestamptz,
  created_at             timestamptz NOT NULL DEFAULT now(),
  updated_at             timestamptz NOT NULL DEFAULT now(),
  FOREIGN KEY (quote_id, assignment_id) REFERENCES shipping_quotes (id, assignment_id)
);
CREATE UNIQUE INDEX one_live_shipment ON shipments (assignment_id)
  WHERE status NOT IN ('cancelled','booking_failed','returned_to_origin');  -- a double click cannot book twice
CREATE UNIQUE INDEX ON shipments (provider, awb) WHERE awb IS NOT NULL;
CREATE INDEX ON shipments (quote_id, assignment_id);
CREATE INDEX shipments_to_sync ON shipments (last_synced_at NULLS FIRST)
  WHERE status IN ('booking_unknown','label_generated','pickup_scheduled','picked_up','in_transit',
                   'out_for_delivery','delayed','failed_delivery');

CREATE TABLE tracking_events (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  shipment_id   uuid NOT NULL REFERENCES shipments ON DELETE CASCADE,
  dedupe_key    text NOT NULL,                    -- provider event id, or hash of (status, time, location)
  status        text NOT NULL,
  raw_status    text NOT NULL,
  location      text,                             -- shown to the sender and admins only
  occurred_at   timestamptz NOT NULL,
  source        text NOT NULL CHECK (source IN ('webhook','poll','simulator','manual')),
  created_at    timestamptz NOT NULL DEFAULT now(),
  UNIQUE (shipment_id, dedupe_key)
);

-- ───────────── Payments (shipping only) ─────────────
CREATE TABLE payments (
  id                  uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id             uuid NOT NULL REFERENCES users,
  quote_id            uuid NOT NULL REFERENCES shipping_quotes,
  provider            text NOT NULL,
  provider_order_id   text,
  provider_payment_id text,
  amount_paise        bigint NOT NULL CHECK (amount_paise > 0),
  refunded_paise      bigint NOT NULL DEFAULT 0,
  status              text NOT NULL DEFAULT 'created' CHECK (status IN
                        ('created','authorized','captured','failed','refund_pending','refunded')),
  failure_code        text,
  created_at          timestamptz NOT NULL DEFAULT now(),
  updated_at          timestamptz NOT NULL DEFAULT now(),
  CHECK (refunded_paise BETWEEN 0 AND amount_paise)
);
CREATE UNIQUE INDEX ON payments (provider, provider_order_id);
CREATE UNIQUE INDEX one_live_payment ON payments (quote_id) WHERE status <> 'failed';
CREATE INDEX ON payments (user_id);

-- ───────────── Trust, admin ─────────────
CREATE TABLE disputes (
  id             uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id  uuid NOT NULL REFERENCES assignments,
  opened_by      uuid NOT NULL REFERENCES users,
  kind           text NOT NULL CHECK (kind IN ('missing_gift','damaged','inappropriate','not_sent','other')),
  description    text NOT NULL,
  status         text NOT NULL DEFAULT 'open' CHECK (status IN ('open','investigating','resolved','rejected')),
  resolution     text,
  resolved_by    uuid REFERENCES users,
  created_at     timestamptz NOT NULL DEFAULT now(),
  resolved_at    timestamptz
);
CREATE UNIQUE INDEX ON disputes (assignment_id, opened_by, kind) WHERE status IN ('open','investigating');
CREATE INDEX ON disputes (opened_by);
CREATE INDEX ON disputes (resolved_by);

CREATE TABLE reports (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  reporter_id  uuid NOT NULL REFERENCES users,
  subject_user_id     uuid REFERENCES users,
  subject_exchange_id uuid REFERENCES exchanges,
  reason       text NOT NULL,
  details      text NOT NULL DEFAULT '',
  status       text NOT NULL DEFAULT 'open' CHECK (status IN ('open','actioned','dismissed')),
  created_at   timestamptz NOT NULL DEFAULT now(),
  CHECK (num_nonnulls(subject_user_id, subject_exchange_id) = 1)
);
CREATE INDEX ON reports (reporter_id);
CREATE INDEX ON reports (subject_user_id);
CREATE INDEX ON reports (subject_exchange_id);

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

CREATE TABLE audit_logs (                         -- append-only; app role gets INSERT and SELECT only
  id           bigint GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id     uuid REFERENCES users,             -- NULL = system
  action       text NOT NULL,                     -- e.g. address.revealed, exchange.rematched
  entity_type  text NOT NULL,
  entity_id    uuid NOT NULL,
  reason       text,
  metadata     jsonb NOT NULL DEFAULT '{}',
  created_at   timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ON audit_logs (entity_type, entity_id, created_at DESC);
CREATE INDEX ON audit_logs (actor_id);

-- ───────────── Plumbing ─────────────
CREATE TABLE webhook_events (                     -- stored before processing, so failures can be replayed
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  provider      text NOT NULL,
  event_key     text NOT NULL,
  payload       jsonb NOT NULL,
  processed_at  timestamptz,
  attempts      smallint NOT NULL DEFAULT 0,
  last_error    text,
  received_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (provider, event_key)
);
CREATE INDEX ON webhook_events (received_at) WHERE processed_at IS NULL;

CREATE TABLE idempotency_keys (
  user_id       uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  key           text NOT NULL,
  route         text NOT NULL,
  request_hash  bytea NOT NULL,                   -- same key + different body = 422
  status_code   smallint,
  response      jsonb,
  created_at    timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (user_id, route, key)
);

CREATE TABLE rate_limits (                        -- fixed window; replaces Redis
  bucket        text NOT NULL,                    -- e.g. login:ip:<hash>
  window_start  timestamptz NOT NULL,
  hits          integer NOT NULL DEFAULT 1,
  PRIMARY KEY (bucket, window_start)
);
CREATE INDEX ON rate_limits (window_start);
