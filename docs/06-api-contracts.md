# 6. API contracts

Base path `/api/v1`. JSON. Times are ISO 8601 UTC. Money is integer paise in fields ending `_paise`. Lists use `?cursor=&limit=` and return `{items, next_cursor}`. FastAPI publishes the exact OpenAPI schema; the web client's types are generated from it (`npm run types` in `web/`).

```json
{"error": {"code": "voting_closed", "message": "Voting closed on 12 January at 8:00 pm.", "fields": {}, "request_id": "…"}}
```

Access: **P** public, **U** signed in, **V** verified email, **M** member, **S** the assigned Santa, **A** admin, **X** system. **K** requires an `Idempotency-Key` header.

| Endpoint | Access | Notes |
|---|---|---|
| **Authentication** | | |
| `POST /auth/register` | P | `{email, password, display_name, is_adult, terms_version}`. Always 202, so it never reveals who has an account. A username is generated and can be changed later |
| `POST /auth/login` | P | `{access_token, expires_in}` and refresh cookie |
| `POST /auth/refresh`, `POST /auth/logout` | cookie | Rotates. Reuse of an old token returns 401 `session_revoked` and ends that login, except within 10 seconds, which covers two tabs |
| `POST /auth/verify-email`, `/auth/resend-verification` | P | |
| `POST /auth/forgot-password`, `/auth/reset-password` | P | Reset ends all sessions |
| `GET /auth/google/start`, `/callback` | P | 501 until configured |
| **Users** | | |
| `GET`, `PATCH /users/me` | U | |
| `POST /users/me/delete` | U | `{password}`. Erases profile and addresses, anonymises the account |
| `GET /users/{username}` | P | Public fields only |
| `GET`, `POST /users/me/addresses`, `PUT`, `DELETE …/{id}` | U | At most 5 |
| `GET /users/me/blocks` | U | |
| `POST`, `DELETE /users/{username}/block` | V, U | 204, whether or not it changed a match. 20 blocks a day |
| `POST /reports` | V | Milestone 4 |
| `GET`, `PUT /users/me/wishlist` | U | `{items: [{title, url, note}], avoid, note}`, replaced as a whole. 409 `wishlist_in_use` below three ideas once matched |
| **Exchanges** | | |
| `GET /exchanges` | P | Public and still open. `q, theme, state, budget_max_paise, sort=closing\|newest` |
| `POST /exchanges` | V K | 2 to 5 `budgets_paise` and five `dates`. The creator joins at once |
| `GET /exchanges/mine` | U | Joined or created, newest first |
| `GET /exchanges/{slug}` | P or invite | Includes `budgeting`, `postage` and `viewer`. Private exchanges take the invitation in an `X-Invite` header; without it, 404 as if missing |
| `PATCH /exchanges/{slug}`, `POST …/cancel` | creator | 409 `too_late`: dates are fixed once someone else joins, budgets once someone votes |
| `POST /exchanges/{slug}/invite` | creator | Replaces a private invitation; the old link stops working |
| `POST /exchanges/{slug}/join` | V | `{max_total_paise?}`. Joining twice is harmless. 409 `exchange_full`, `joining_closed`; 422 `outside_region`, `state_needed` |
| `POST /exchanges/{slug}/leave` | M | 204. After matching it needs `{reason}`: `budget`, `postage`, `time` or `other`; otherwise 422 `reason_needed` |
| `PATCH /exchanges/{slug}/membership` | M | `{max_total_paise}`, private to the member |
| `GET /exchanges/{slug}/members` | M | Public profile fields only |
| **Budget voting** | | |
| `GET /exchanges/{slug}/budgets` | P or invite | Options, counts, postage estimate, own vote if any |
| `POST /exchanges/{slug}/votes` | M | `{option_id}`; creates or replaces. 409 `voting_closed` |
| `GET /exchanges/{slug}/results` | P or invite | 409 `no_result` before the deadline |
| **Matching** | | |
| `POST /exchanges/{slug}/match` | A | Applies what is due; never early, never twice. Returns `{status, participant_count}`, **never pairs** |
| `POST /exchanges/{slug}/rematch` | A | `{reason}`. From milestone 5, refused once any shipment is live |
| `GET /exchanges/{slug}/my-assignment` | M | Recipient's public profile, city, state, preferences and wishlist, or 404 `not_matched` |
| `POST /exchanges/{slug}/my-assignment/open` | M | The same, and remembers the parcel was opened |
| `POST /assignments/{id}/address` | S | Reveals the address; audited. POST because it has a recorded effect |
| **Shipping** | | |
| `POST /shipments/quote` | S | `{assignment_id, weight_grams, length_mm, width_mm, height_mm, origin_address_id}` |
| `POST /shipments/quotes/{id}/confirm` | S | `{total_paise}` must equal the quote. 409 `quote_expired`, `price_changed`, `over_limit` |
| `POST /shipments` | S K | `{quote_id}` or, for drop-off, `{quote_id, awb}` |
| `GET /shipments/{id}`, `…/tracking` | S, recipient, A | **Recipient's version omits AWB, courier reference, locations and price** |
| `GET /shipments/{id}/label`, `POST …/cancel` | S | |
| `POST /assignments/{id}/received`, `POST …/disputes` | recipient | |
| `POST /shipments/webhook/{provider}` | signature | |
| **Payments** | | |
| `POST /payments/create` | S K | `{quote_id}`; the amount comes from the quote, never the client |
| `POST /payments/verify` | S | |
| `POST /payments/webhook` | signature | Raw-body HMAC, deduplicated by event id |
| **Other** | | |
| `GET /notifications` | U | The newest 20 |
| `POST /notifications/read` | U | `{until}`: everything up to that moment is read |
| `GET /admin/overview`, `/admin/{exchanges,shipments,payments,reports,disputes,audit-logs}` | A | |
| `POST /admin/…/{action}` | A K | Every action requires `reason` |
| `GET /health`, `POST /internal/tick` | P, X | The tick needs an `X-Tick-Secret` header; otherwise 404 |

**Quote example.** `tax_paise: null` means the provider did not state tax; the interface must say so.

```json
{"request_id": "…", "gift_budget_paise": 50000, "options": [{
  "id": "…", "courier_name": "Simulated Express", "service_level": "standard", "price_kind": "simulated",
  "shipping_paise": 9200, "tax_paise": null, "platform_fee_paise": 0,
  "total_paise": 9200, "estimated_expenditure_paise": 59200, "within_limit": true,
  "eta_days": [4, 6], "expires_at": "2027-01-22T13:10:00Z"}]}
```
