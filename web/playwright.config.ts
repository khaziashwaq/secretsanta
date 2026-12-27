import { defineConfig, devices } from "@playwright/test";

// Runs the production build against a real API and its own database.
const WEB = "http://localhost:3100";
const API = "http://localhost:8100";

export default defineConfig({
  testDir: "tests/e2e",
  fullyParallel: true,
  workers: 3,
  forbidOnly: !!process.env.CI,
  reporter: "list",
  use: { baseURL: WEB, trace: "off" },
  projects: [
    { name: "desktop", use: { ...devices["Desktop Chrome"] } },
    { name: "phone", use: { ...devices["Pixel 7"] } },
  ],
  webServer: [
    {
      command: "uv run alembic upgrade head && uv run uvicorn app.main:app --port 8100",
      cwd: "../api",
      url: `${API}/api/v1/health`,
      env: {
        ENVIRONMENT: "test",
        DATABASE_URL: process.env.E2E_DATABASE_URL ?? "postgresql://postgres@localhost:5432/secretly_e2e",
        WEB_ORIGIN: WEB,
        PLAN_PAYMENT_URL: "https://rzp.io/rzp/postday",
        DEV_MAILBOX_DIR: "../web/test-results-mail",
      },
    },
    {
      command: "npm run build && npx next start -p 3100",
      url: WEB,
      timeout: 180_000,
      env: { API_ORIGIN: API, SITE_URL: WEB },
    },
  ],
});
