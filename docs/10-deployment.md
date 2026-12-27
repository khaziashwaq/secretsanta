# 10. Deployment

**Not yet done.** The production start command has been run locally with production settings; nothing has been deployed.

Deploy in this order, because each step needs a value from the one before.

1. **Neon.** Create a project in Singapore. Copy the *direct* connection string, including `?sslmode=require`. To prove it works, put `DATABASE_URL="<the string>"` in `.env.local` at the top of the project (Git ignores it), then in `api/`:

   ```bash
   uv run --env-file ../.env.local alembic upgrade head
   ```

   ```bash
   uv run --env-file ../.env.local python -m app.check_database
   ```

   The first creates the tables. The second writes a test account, reads it back and undoes it.
2. **Resend.** Verify a domain you own. Without one, Resend delivers only to your own address.
3. **Render.** New, Blueprint, choose this repository. Fill in:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | From Neon |
   | `WEB_ORIGIN` | The web address, `https://…`, without a trailing slash |
   | `PROXY_SECRET` | `openssl rand -base64 32` |
   | `TICK_SECRET` | `openssl rand -base64 32` |
   | `ADDRESS_KEYS` | `{"1":"<openssl rand -base64 32>"}` |
   | `RESEND_API_KEY`, `EMAIL_FROM` | From Resend |
   | `PLAN_PAYMENT_URL` | Optional. Your Razorpay link for the mail club plan. Until it's set, no club is asked to pay |

   **Keep a copy of `ADDRESS_KEYS` in a password manager.** If it is lost, every stored address is unreadable.
4. **Vercel.** Import the repository with root directory `web`. Set `API_ORIGIN` (the Render address), `PROXY_SECRET` (the same value), `SITE_URL` (the public web address, used for shared links) and `NEXT_PUBLIC_SUPPORT_EMAIL` (an inbox you read).
5. **Scheduler.** In the GitHub repository, under Settings, Secrets and variables, Actions, add a *variable* `API_URL` (the Render address, no trailing slash) and a *secret* `TICK_SECRET` (the same value as on Render). `.github/workflows/tick.yml` then runs hourly. GitHub runs schedules only from the default branch, and pauses them after 60 days without repository activity. Deadlines still hold if it stops, but nothing happens until someone opens the exchange.
6. **Check.** Sign up with a real address, confirm it, log in, save an address, reload, log out. Then create an exchange and run the Scheduler workflow by hand; it should succeed.

7. **Become the administrator.** Sign up on the live site first. Then, on your own computer, in `api/`:

   ```bash
   DATABASE_URL='<from Neon>' uv run python -m app.admin grant YOUR_EMAIL
   ```

   An admin link appears on your home page. Look there daily while exchanges are running.
8. **Open the first exchange** before sharing the link, so visitors have something to join.

The API refuses to start in production with a missing or development secret, and names the ones to fix.

**Changing the address key.** Add `"2"` beside `"1"` in `ADDRESS_KEYS` and set `ADDRESS_KEY_VERSION=2`. New and edited addresses use the new key. Keep the old one until every row has moved.
