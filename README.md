# City in a Box

Pack a small box of the place you live and post it to a stranger. A box from their city comes to you, and everyone gets to guess where it came from.

**Working now:** the whole journey. Create or join an exchange, vote on a budget, pack a box and photograph it, get matched, post it at the counter, and thank whoever sent yours. Volunteers step in for missing boxes. Administrators check photos and handle problems. Booking couriers online is not built; see [DEVELOPMENT_STATUS.md](DEVELOPMENT_STATUS.md).

**Stack:** Next.js and Tailwind (`web/`) on Vercel, FastAPI (`api/`) on Render, PostgreSQL on Neon.

## Run it

You need Python 3.13 with [uv](https://docs.astral.sh/uv/), Node 22, and PostgreSQL 16. No keys or accounts are needed: every setting has a development default.

```bash
createdb -h localhost -U postgres secretly
```

```bash
cd api && uv sync && uv run alembic upgrade head && uv run uvicorn app.main:app --reload
```

In a second terminal:

```bash
cd web && npm install && npm run dev
```

Open http://localhost:3000. Emails are not sent in development; each one is saved in `api/.dev-mailbox/`, and the link is in its `text`. The API reference is at http://localhost:3000/api/docs.

Deadlines are applied when someone opens an exchange, but emails wait for the scheduler. To run it by hand:

```bash
curl -X POST -H "X-Tick-Secret: development-tick-secret" http://localhost:8000/api/v1/internal/tick
```

To make a confirmed account an administrator, in `api/`:

```bash
uv run python -m app.admin grant EMAIL
```

Someone who never sent their box can't join another exchange until you clear it:

```bash
uv run python -m app.admin forgive EMAIL
```

The same app also holds Postday, for people who run a mail club: open the front page. City in a Box is at `/city`. To take a club's page offline, or bring it back with `show-club`:

```bash
uv run python -m app.admin hide-club NAME
```

To record that a club has paid for its plan (`free` undoes it, `founder` means free for good):

```bash
uv run python -m app.admin set-plan NAME paid
```

To change a setting, copy `api/.env.example` to `api/.env`, or `web/.env.example` to `web/.env.local`.

## Check it

| Where | Command | What |
|---|---|---|
| `api/` | `uv run pytest` | Tests on a real database. Needs `createdb secretly_test` once |
| `api/` | `uv run ruff check . && uv run mypy` | Lint and types |
| `web/` | `npm test` | Unit tests |
| `web/` | `npm run lint && npm run typecheck` | Lint and types |
| `web/` | `npm run e2e` | Whole journeys on desktop and phone, with accessibility checks. Needs `createdb secretly_e2e` and `npx playwright install chromium` once |

After changing the API's inputs or outputs, run `npm run types` in `web/`.

## Documents

1. [Product requirements](docs/01-product-requirements.md)
2. [User journeys](docs/02-user-journeys.md)
3. [Wireframes and visual direction](docs/03-wireframes.md)
4. [Database schema](docs/04-database.md)
5. [Architecture](docs/05-backend-architecture.md)
6. [API contracts](docs/06-api-contracts.md)
7. [Frontend structure](docs/07-frontend.md)
8. [Courier research](docs/08-courier-research.md)
9. [Milestones](docs/09-milestones.md)
10. [Deployment](docs/10-deployment.md)

The product name and support address are in `web/config/brand.ts` and the API's `BRAND_NAME`; colours are in `web/app/globals.css`.
