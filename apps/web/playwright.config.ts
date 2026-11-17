import { defineConfig, devices } from "@playwright/test";

const CI = Boolean(process.env.CI);

// End-to-end tests against the running stack (API + web, dev database).
// Prerequisites: Postgres up and `pnpm seed` run; the tests do not seed.
export default defineConfig({
  testDir: "e2e",
  forbidOnly: CI,
  // In CI, `next dev` builds each page the first time it is opened, which can
  // take longer than the default 5 s (S2.5 to S2.7 failed intermittently
  // waiting for /patient after sign-in). Locally the pages are usually built
  // already, so the default stays and slow pages still show up quickly.
  expect: { timeout: CI ? 20_000 : 5_000 },
  use: {
    baseURL: "http://localhost:3000",
    trace: "retain-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],
  // Locally an already running `pnpm dev` is reused; CI always starts fresh.
  webServer: [
    {
      command: "pnpm --filter @stridecheck/api dev",
      // Health answers 503 while the database is down, so this also waits for Postgres.
      url: "http://localhost:3001/api/v1/health",
      reuseExistingServer: !CI,
      timeout: 60_000,
    },
    {
      command: "pnpm --filter @stridecheck/web dev",
      url: "http://localhost:3000/login",
      reuseExistingServer: !CI,
      timeout: 120_000,
    },
  ],
});
