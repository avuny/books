import { defineConfig } from "@playwright/test"

import {
  API_PORT,
  API_URL,
  OUTBOX_FILE,
  REPO_ROOT,
  SERVER_PACKAGE,
  WEB_PORT,
  WEB_URL,
} from "./e2e/support/env.ts"

/**
 * The screenshot job (docs/ops/ui-captures.md), separate from `playwright.config.ts` so it
 * never joins the shard plan and never fails a test run: it produces images, it asserts nothing.
 * The two servers are the same commands the e2e config starts, on the same ports.
 */
const server = `pnpm --filter ${SERVER_PACKAGE}`

export default defineConfig({
  testDir: "./e2e/captures",
  testMatch: "**/*.capture.ts",
  fullyParallel: false,
  workers: 1,
  // One worker by design: the set shares one account, one organization and one browser, so the
  // screens run back to back and the whole set has to fit in a single test budget. The set reached
  // its last screens at ten minutes on 2026-12-10 (run 48634090536), which is the old budget, so a
  // screen added after that could only ever time out. The job allows 45 minutes for the before and
  // after runs together, and the base run keeps its own budget from the base branch.
  timeout: 20 * 60_000,
  reporter: [["list"]],
  use: {
    baseURL: WEB_URL,
    // A capture run asserts nothing, so a stuck action used to consume its budget in silence
    // (#1813): thirty seconds for an action and forty-five for a navigation put a name on it.
    actionTimeout: 30_000,
    navigationTimeout: 45_000,
  },
  webServer: [
    {
      command: `${server} test:db:reset && ${server} test:e2e-server`,
      cwd: REPO_ROOT,
      url: `${API_URL}/api/health`,
      timeout: 300_000,
      reuseExistingServer: false,
      stdout: "pipe",
      stderr: "pipe",
      env: {
        PORT: String(API_PORT),
        // The capture env is a test env by name (#1953): the OpenAPI generate step that
        // `test:e2e-server` runs first imports the app, and module-facts.ts refuses to boot
        // with MODULE_FACTS_FIXTURE=capture unless NODE_ENV says test or development. Without
        // this, every capture job dies before the server starts.
        NODE_ENV: "test",
        API_MODULE_GATE: "off",
        // Photographs the module screen's refusal state (#979). Inert in any other run; the server
        // refuses to boot with it in production.
        MODULE_FACTS_FIXTURE: "capture",
        CORS_ORIGINS: WEB_URL,
        MESSAGE_OUTBOX_FILE: OUTBOX_FILE,
        OTP_MAX_SENDS_PER_IP_PER_HOUR: "10000",
        SIGNIN_MAX_FAILURES_PER_IP: "10000",
      },
    },
    {
      command: `pnpm --filter @avuny/books-web exec vite --port ${WEB_PORT} --strictPort`,
      cwd: REPO_ROOT,
      url: WEB_URL,
      timeout: 120_000,
      reuseExistingServer: false,
      stdout: "pipe",
      stderr: "pipe",
      env: { VITE_API_URL: API_URL },
    },
  ],
})
