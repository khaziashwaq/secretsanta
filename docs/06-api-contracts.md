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
| `POST /reports` | V | `{username or exchange_slug, details}`. 10 a day |
| `GET`, `PUT /users/me/wishlist` | U | `{items: [{title, url, note}], avoid, note}`, replaced as a whole. Optional |
| **Exchanges** | | |
| `GET /exchanges` | P | Public and still open. `q, theme, state, budget_max_paise, sort=closing\|newest` |
| `POST /exchanges` | V K | 2 to 5 `budgets_paise` and five `dates`. The creator joins at once |
| `GET /exchanges/mine` | U | Joined or created, newest first |
| `GET /exchanges/{slug}` | P or invite | Includes `budgeting`, `postage` and `viewer`. Private exchanges take the invitation in an `X-Invite` header; without it, 404 as if missing |
| `PATCH /exchanges/{slug}`, `POST …/cancel` | creator | 409 `too_late`: dates are fixed once someone else joins, budgets once someone votes |
| `POST /exchanges/{slug}/invite` | creator | Replaces a private invitation; the old link stops working |
| `POST /exchanges/{slug}/join` | V | `{max_total_paise?}`. Joining twice is harmless. 409 `exchange_full`, `joining_closed`, `owes_a_box`; 422 `outside_region`, `state_needed` |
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
| `PUT /exchanges/{slug}/box` | M | `{photo?, city, state_code, clue, is_public}`; the photo is base64, needed the first time. Until matching. 422 `invalid_photo` |
| `GET /boxes`, `GET /boxes/{id}` | P | Arrived, approved boxes: clue, four states, number of guesses. **Never the origin or the packer** |
| `GET /boxes/{id}/photo` | P | Before the box is on the wall, only its packer and administrators; others get 404 |
| `POST /boxes/{id}/guess` | P | `{state_code}`; answers with the city, state and how many were right |
| `GET /boxes/map` | P | How many boxes have arrived from each state |
| `POST /admin/boxes/{id}/review` | A | `{action: approve, send_back or keep_private}` |
| `GET /exchanges/{slug}/my-assignment` | M | Recipient's public profile, city, state, preferences and wishlist, or 404 `not_matched` |
| `POST /exchanges/{slug}/my-assignment/open` | M | The same, and remembers the parcel was opened |
| `POST /exchanges/{slug}/my-assignment/address` | S | The full address; recorded. A POST because of that |
| `POST /exchanges/{slug}/my-assignment/sent` | S | `{carrier, tracking_number}`. Again to correct it |
| `POST /exchanges/{slug}/received` | M | `{thank_you}` |
| `POST /exchanges/{slug}/problem` | M | `{kind: missing, damaged or unsafe, details}` |
| `PUT /exchanges/{slug}/volunteer` | M | `{volunteer}` |

`my-assignment` addresses take `?kind=backup` for a volunteer's second gift. A recipient's own gift is `viewer.incoming`, which **never contains the courier, number or origin**. Courier quotes, booking, webhooks and payments were planned but not built.

| Endpoint | Who | Notes |
|---|---|---|
| **Other** | | |
| `GET /notifications` | U | The newest 20 |
| `POST /notifications/read` | U | `{until}`: everything up to that moment is read |
| `GET /admin/overview` | A | Reports, problems, running exchanges, counts and the record |
| `POST /admin/reports/{id}/resolve` | A | `{action: close, suspend_person or cancel_exchange, reason}` |
| `POST /admin/problems/{id}/resolve` | A | `{action: close or find_backup, reason}` |
| `GET /health`, `POST /internal/tick` | P, X | The tick needs an `X-Tick-Secret` header; otherwise 404 |

