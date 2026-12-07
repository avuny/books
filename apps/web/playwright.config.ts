import { defineConfig, devices } from "@playwright/test"
import {
  API_PORT,
  API_URL,
  OUTBOX_FILE,
  REPO_ROOT,
  SERVER_PACKAGE,
  WEB_PORT,
  WEB_URL,
} from "./e2e/support/env.ts"

const server = `pnpm --filter ${SERVER_PACKAGE}`

export default defineConfig({
  testDir: "./e2e/specs",
  testMatch: "**/*.e2e.ts", // not *.spec.ts: web's vitest would pick those up
  globalSetup: "./e2e/global-setup.ts",
  globalTeardown: "./e2e/global-teardown.ts",
  fullyParallel: true, // every test registers its own user, so tests never share rows
  forbidOnly: !!process.env.CI,
  // The heavy journeys (HR leave, data import) run the real API and database through the UI and
  // pass 30s under load, which is Playwright's default. 90s keeps the assertion signal and stops
  // them failing on the clock alone.
  timeout: 90_000,
  retries: process.env.CI ? 1 : 0,
  // Three workers per job. The cap was two because four browsers on the old two-shard layout
  // saturated the import staging step, which then waited 5s for "N rows staged" and failed five
  // data-import specs (#700). That wait is a normal expect on the 90s test timeout now, and the
  // four shards spread the same load over twice as many runners, so the third worker is tried
  // here with the retry count as the guard: a spec that needs its retry means the load is still
  // too high and the number goes back to two (#644).
  workers: process.env.CI ? 3 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: WEB_URL,
    locale: "en-US", // specs read English copy from the contracts locale files
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  projects: [{ name: "chromium", use: { ...devices["Desktop Chrome"] } }],

  webServer: [
    {
      // 1) rebuild the test database (drop -> migrate -> seed), 2) start the REAL API on it.
      command: `${server} test:db:reset && ${server} test:e2e-server`,
      cwd: REPO_ROOT,
      url: `${API_URL}/api/health`,
      timeout: 300_000,
      reuseExistingServer: false, // a stale server could be pointed at the wrong database
      stdout: "pipe",
      stderr: "pipe",
      env: {
        PORT: String(API_PORT),
        // The browser specs arrange data through many modules on fresh organizations, so the plan
        // gate is off here. The API integration tests cover the gate.
        API_MODULE_GATE: "off",
        CORS_ORIGINS: WEB_URL,
        MESSAGE_OUTBOX_FILE: OUTBOX_FILE,
        // Every browser and API call comes from 127.0.0.1, so lift the per-IP throttles.
        OTP_MAX_SENDS_PER_IP_PER_HOUR: "10000",
        SIGNIN_MAX_FAILURES_PER_IP: "10000",
      },
    },
    {
      command: `pnpm --filter @avuny/books-web exec vite --port ${WEB_PORT} --strictPort`,
      cwd: REPO_ROOT,
      url: WEB_URL,
      timeout: 120_000,
      reuseExistingServer: !process.env.CI,
      stdout: "pipe",
      stderr: "pipe",
      env: { VITE_API_URL: API_URL },
    },
  ],
})
