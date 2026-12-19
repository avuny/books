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

/** Specs that set the platform-wide new-organization defaults for their own run (#1736). */
const ORG_DEFAULTS_SPEC = /\.org-defaults\.e2e\.ts$/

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
  // Assertions wait 15s instead of Playwright's 5s default. The 5s was the real cause of the one
  // spec that failed its first attempt in every run and passed on the retry: the HR expense
  // advance journey waits for a page heading after a sign-in, and on a cold Vite server with two
  // workers that navigation takes longer than 5s (#897). A retry hid it, so the suite was green
  // while the journey never passed first time. The test timeout stays 90s; only the wait before
  // an assertion is allowed to call a page slow.
  expect: { timeout: 15_000 },
  retries: process.env.CI ? 1 : 0,
  // Two workers per job. Four was tried with the two shards (#700) and the data-import specs fail:
  // their staging step waits 5s for the server (e2e/support/data-import.ts), which is not enough
  // when four browsers hammer the same API. Sharding is the lever; the workers wait for the import
  // step to get cheaper (#644).
  workers: process.env.CI ? 2 : undefined,
  reporter: process.env.CI ? [["github"], ["html", { open: "never" }]] : "list",
  use: {
    baseURL: WEB_URL,
    locale: "en-US", // specs read English copy from the contracts locale files
    // Playwright's action and navigation timeouts default to none, so a locator that never resolves
    // waits for the whole test budget and the report says only "Test timeout of Nms exceeded" with
    // no line - nine capture runs were spent on exactly that (#1813). Thirty seconds for an action
    // and forty-five for a navigation turn a hang into a named failure.
    actionTimeout: 30_000,
    navigationTimeout: 45_000,
    trace: "retain-on-failure",
    screenshot: "only-on-failure",
  },
  // Specs that override the platform-wide new-organization defaults (#1736) live in their own
  // project, and the two projects never run at the same time. The row those specs write is global:
  // while it is set, ANY organisation any concurrently running spec creates gets the overridden
  // plan, and a spec that never asked for it can pass by luck - the same class as #1217's global
  // default-plan race. Resetting it in `afterAll` does not help, because the window is the hazard.
  //
  // `workers` is a run-wide option, not a per-project one, so CI runs this project as a second
  // invocation with `--workers=1` (see .github/workflows/tests.yml, "Run the e2e shard"). Run it the
  // same way locally: `playwright test --project=chromium-org-defaults --workers=1`. Running the
  // whole suite in one invocation puts two of these files on two workers; the helper then refuses
  // the second holder instead of racing it, so that mistake fails loudly.
  projects: [
    {
      name: "chromium",
      testIgnore: ORG_DEFAULTS_SPEC,
      use: { ...devices["Desktop Chrome"] },
    },
    {
      name: "chromium-org-defaults",
      testMatch: ORG_DEFAULTS_SPEC,
      fullyParallel: false,
      use: { ...devices["Desktop Chrome"] },
    },
  ],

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
        // The test env sets NODE_ENV=test, and @avuny/logger defaults to `silent` there, so the
        // error behind a 500 never reached the job log. #931 is the case: three endpoints
        // returned 500 in the same second and the server printed nothing, which left the cause
        // unrecoverable from the artifact. Errors only, so a run stays quiet unless it fails.
        LOG_LEVEL: "error",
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
      // Same-origin, the shape #1591 creates: the app is built with no API origin, so every
      // call goes to this origin and the Vite proxy forwards it to the test API. A spec can then
      // assert the browser never reaches the API origin at all.
      env: { VITE_API_URL: "/", VITE_DEV_API_PROXY: API_URL },
    },
  ],
})
