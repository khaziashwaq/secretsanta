# 4. Database schema

> **Changed on 26 December 2026.** The product is now City in a Box. Members pack and photograph a box before matching, wishlists are optional, and arrived boxes can be guessed at in public. Read "Santa" as sender and "gift" as box. [The status page](../DEVELOPMENT_STATUS.md) lists what changed.

The full design is in [schema.sql](schema.sql). It loads cleanly on PostgreSQL 16. Alembic migrations will be authoritative once they exist, added milestone by milestone, not all at once.

```mermaid
erDiagram
  users ||--|| user_profiles : has
  users ||--o{ addresses : owns
  users ||--|| wishlists : has
  wishlists ||--o{ wishlist_items : lists
  exchanges ||--o{ exchange_members : has
  users ||--o{ exchange_members : joins
  exchanges ||--o{ budget_options : offers
  exchange_members ||--o| budget_votes : casts
  budget_options ||--o{ budget_votes : receives
  exchanges ||--o{ match_runs : runs
  match_runs ||--o{ assignments : creates
  exchange_members ||--o{ assignments : "gives / receives"
  assignments ||--o{ shipping_quotes : priced_by
  shipping_quotes ||--o{ payments : paid_by
  shipping_quotes ||--o{ shipments : booked_as
  shipments ||--o{ tracking_events : reports
  assignments ||--o{ disputes : raises
```

The database, not just the code, enforces these. Each was tested by attempting the violation:

| Rule | Mechanism |
|---|---|
| One membership per person per exchange | `UNIQUE (exchange_id, user_id)` |
| One vote per member, only for that exchange's options | Primary key on `member_id`, composite foreign keys |
| Matching cannot succeed twice | Partial unique index on successful initial runs |
| No self-gifting; one gift given and one received | `CHECK`, two partial unique indexes |
| No double booking | One live shipment per assignment |
| At least 24 hours to leave after the vote | `CHECK` on dates |
| Admin rematch needs a person and a reason | `CHECK` |

Beyond the requested tables: `user_identities`, `refresh_tokens`, `one_time_tokens`, `user_blocks`, `match_runs`, `webhook_events`, `idempotency_keys` and `rate_limits`. The last is why Redis is unnecessary.

**Conventions.** `bigint` paise; `timestamptz` UTC, displayed in Asia/Kolkata; status as text with `CHECK`. The application's database role cannot alter tables, and can only insert and read `audit_logs`.

**Address encryption.** AES-256-GCM in the API, key in an environment variable, bound to the row and owner so ciphertext cannot be swapped between rows. `key_version` allows rotation. PIN, city and state stay readable because quoting needs them. This protects against a leaked database or backup, not against a compromised API server.
