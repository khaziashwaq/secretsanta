# 5. Architecture

> **Changed on 26 December 2026.** The product is now City in a Box. Members pack and photograph a box before matching, wishlists are optional, and arrived boxes can be guessed at in public. Read "Santa" as sender and "gift" as box. [The status page](../DEVELOPMENT_STATUS.md) lists what changed.

```
Browser ──► Vercel: Next.js ──/api/* proxied──► Render: FastAPI ──► Neon PostgreSQL
                                                   │  ▲
                     Resend, courier, Razorpay ◄───┘  │ webhooks (direct)
                                Scheduler ── POST /internal/tick
```

## Decisions

| Decision | Why | Rejected |
|---|---|---|
| Single repo, `web/` and `api/` | One change, one review | Separate repos |
| Modular monolith | Matching and booking need plain transactions | Services, message queue |
| Browser calls `/api` on the web domain, proxied to Render | Vercel and Render's default domains are different sites, so browsers can block the refresh cookie. Proxying makes it first-party and removes CORS | Direct cross-site calls |
| Synchronous SQLAlchemy with psycopg 3 | Simpler transactions and tests, no async-driver issues with Neon's pooler. Ample for MVP load | asyncpg |
| Access token (15 min) in memory; refresh token in an `HttpOnly`, `Secure`, `SameSite=Lax` cookie, rotated on use. A token stays usable for 10 seconds after rotation, so two tabs or a lost reply don't log anyone out | A stolen refresh token is detected on reuse and its whole family revoked | Tokens in localStorage |
| PostgreSQL for rate limits, notification outbox and idempotency | One source of truth, no extra service | Redis, Celery |
| One idempotent `/internal/tick` | Free Render sleeps after 15 minutes, so in-process timers would silently miss deadlines | APScheduler |

## Layout

```
api/app/
  core/        config, db, security, crypto, errors, logging, rate limiting
  modules/<auth|users|exchanges (with voting)|wishlists|matching|shipping|payments|notifications|trust|admin>/
               router.py → service.py → repository.py, plus models.py, schemas.py
  jobs/        tick.py
api/migrations/   api/tests/{unit,integration}/
```

Routers translate HTTP. Services own rules and transactions. Repositories own queries. Modules call each other's services, never each other's tables. Matching and vote counting are pure functions with no database.

## Matching

1. Lock the exchange row; stop if it is not in `review`. Two simultaneous triggers cannot both proceed.
2. Drop incomplete members; cancel if below the minimum.
3. Shuffle securely and link everyone in **one ring**: each person gives to the next. With three or more people this rules out self-gifts, duplicates and reciprocal pairs, for odd and even counts alike.
4. Blocked pairs may not be neighbours. Shuffle, then untangle blocked neighbours; if that fails, a bounded search. If still impossible, record one failed run, change nothing else, log an error, and retry on each tick for 24 hours before cancelling.
5. Insert assignments, freeze addresses, set `matched`, queue notifications, commit together.

A ring also makes withdrawal simple: in A→B→C, if B leaves, A gives to C. The repair is a new audited `match_run`; old assignments are superseded, never edited. If a block rules that out, the shortest chain of changes that works is used; if none exists, the gap stays, a failed run is recorded and an error is logged. In a three-person ring the repair leaves a reciprocal pair, which is accepted.

## Booking without double charges

`quote → approve → pay → book`

1. Client sends an `Idempotency-Key`; replays return the first answer.
2. Lock the assignment; check the quote is approved, unexpired, within the ceiling and paid.
3. Insert the shipment as `booking` and **commit**, then call the courier outside the transaction.
4. Success stores the AWB. A definite refusal becomes `booking_failed` and triggers a refund. **A timeout becomes `booking_unknown`**: we ask the courier using our own reference and never blindly retry.

## Webhooks and reconciliation

Verify the signature over raw bytes, store with a unique event key, return 200, then process. Duplicates do nothing. Late events are recorded but never move a parcel backwards; `delivered` and `returned_to_origin` are final except by an admin. The tick polls live shipments not updated for 6 hours, replays failed webhooks and compares payments with the provider.

## Changing an exchange

Every change locks the exchange row, reads the clock *after* getting the lock, applies any deadline that has passed, and only then acts. So the last place goes to one person, and a vote that waited past the deadline is late. When a person and an exchange are both locked, the person comes first.

## Scheduler

`tick` runs hourly in development and every 10 minutes for real exchanges: advance exchanges, match, send queued email, sync shipments, expire old data. Every step is safe to repeat and locks its rows with `SKIP LOCKED`. Deadlines are also checked on every request, so a late tick delays a notification but never accepts a late vote. A late tick also reaches the same decision as a punctual one: membership is counted as it stood at the joining deadline. Trigger: a scheduled GitHub Action (`.github/workflows/tick.yml`) during development, a Render cron job (from $1 a month) for launch.

## Shipping provider interface

```python
class ShippingProvider(Protocol):
    capabilities: Capabilities   # pickup? label? webhooks? price_kind; arbitrary_sender
    def check_serviceability(self, origin_pin, dest_pin) -> Serviceability: ...
    def quote(self, parcel) -> list[Quote]: ...
    def create_shipment(self, booking, reference) -> Booking: ...      # includes AWB if issued
    def find_by_reference(self, reference) -> Booking | None: ...      # resolves unknown outcomes
    def generate_awb(self, booking) -> str: ...
    def generate_label(self, booking) -> bytes: ...
    def schedule_pickup(self, booking, slot) -> Pickup: ...
    def cancel(self, booking) -> CancelResult: ...
    def track(self, awb) -> list[TrackingEvent]: ...
    def parse_webhook(self, headers, raw_body) -> list[TrackingEvent]: ...
```

Unsupported operations raise `NotSupported`, and the interface shows only what `capabilities` allows. `PaymentProvider` follows the same pattern: `create_order`, `verify_payment`, `parse_webhook`, `refund`, `fetch`.

Simulated providers refuse to start when `ENVIRONMENT=production`.

## Security

Argon2id passwords; identical responses whether or not an email exists; rate limits on login, reset, join, vote, quote and address reveal; ownership checks in services, returning 404 rather than 403 where existence is private; logs carry ids and never addresses, phones, tokens or assignment pairs; every address reveal is audited. Admin accounts are granted by command line, never through the API. The API trusts the visitor's IP only from requests carrying the web proxy's shared secret.

## Free-tier limits that shape the design

| Service | Limit | Consequence |
|---|---|---|
| Render free | Sleeps after 15 minutes, about a minute to wake; SMTP ports blocked | Landing page is served by Vercel and cached; Resend is used over HTTPS |
| Resend free | 100 emails a day, 3,000 a month | A 100-person match uses the whole day. The outbox sends parcel emails first and retries for about a day. Account email is sent straight away instead, so its one-time tokens are never stored |
| Vercel Hobby | Personal or non-commercial use only | Fine for development; a paid plan is likely needed once payments go live |
| Neon free | Scales to zero after 5 minutes idle; published compute allowances vary by page | Each tick keeps the database awake about 5 minutes. Every 10 minutes is roughly 90 compute-hours a month at the smallest size, against a published 100 (some pages say 50); hourly is about 15. Hence hourly until launch |
| Razorpay | 2% + GST per payment, UPI included | About ₹2.17 on a ₹92 label. With a ₹0 platform fee, the platform pays it |
