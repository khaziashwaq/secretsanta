# 10. Deployment

**Not yet done.** The production start command has been run locally with production settings; nothing has been deployed.

Deploy in this order, because each step needs a value from the one before.

1. **Neon.** Create a project in Singapore. Copy the *direct* connection string, including `?sslmode=require`.
2. **Resend.** Verify a domain you own. Without one, Resend delivers only to your own address.
3. **Render.** New, Blueprint, choose this repository. Fill in:

   | Variable | Value |
   |---|---|
   | `DATABASE_URL` | From Neon |
   | `WEB_ORIGIN` | The web address, `https://…`, without a trailing slash |
   | `PROXY_SECRET` | `openssl rand -base64 32` |
   | `ADDRESS_KEYS` | `{"1":"<openssl rand -base64 32>"}` |
   | `RESEND_API_KEY`, `EMAIL_FROM` | From Resend |

   **Keep a copy of `ADDRESS_KEYS` in a password manager.** If it is lost, every stored address is unreadable.
4. **Vercel.** Import the repository with root directory `web`. Set `API_ORIGIN` (the Render address), `PROXY_SECRET` (the same value) and `SITE_URL`.
5. **Check.** Sign up with a real address, confirm it, log in, save an address, reload, log out.

The API refuses to start in production with a missing or development secret, and names the ones to fix.

**Changing the address key.** Add `"2"` beside `"1"` in `ADDRESS_KEYS` and set `ADDRESS_KEY_VERSION=2`. New and edited addresses use the new key. Keep the old one until every row has moved.
