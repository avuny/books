import { resolve } from "node:path"

import { defineConfig } from "@playwright/test"

import { CAPTURE_ADMIN } from "./e2e/captures/credentials.ts"

/**
 * The back-office journey job (#1147). Where the capture job produces images, this one drives a
 * flow and asserts what the screen says at each step, so a change that breaks the wording fails a
 * check instead of producing a picture nobody compares.
 *
 * It reuses the capture environment on purpose: the same throw-away test database, the same seeded
 * admin, the same local API. A journey run against a deployed environment would be a write to real
 * data, and the board's rule is that nothing here touches one.
 */
const API_PORT = 8788
const API_URL = `http://localhost:${API_PORT}`
const WEB_PORT = 5274
const WEB_URL = `http://localhost:${WEB_PORT}`

// The customer app, for the journeys that cross the two surfaces (#1092): the onboarding story
// proves that a value saved in the platform admin is what the customer app's next organization
// consumes, which no single-app run can show. Same throw-away database as the platform API above,
// so the two servers read and write one set of rows.
const TENANT_API_PORT = 4100
const TENANT_API_URL = `http://localhost:${TENANT_API_PORT}`
const TENANT_WEB_PORT = 5174
const TENANT_WEB_URL = `http://localhost:${TENANT_WEB_PORT}`
/** Every message the tenant API "sends" lands here; the sign-up journey reads its OTP. */
const OUTBOX_FILE = resolve(process.cwd(), "../web/.e2e/outbox.jsonl")

process.env.PLATFORM_WEB_URL = WEB_URL
process.env.TENANT_WEB_URL = TENANT_WEB_URL
process.env.OUTBOX_FILE = OUTBOX_FILE

/**
 * The customer app is opt-in: only the journeys that cross the two surfaces need it, and starting
 * two more servers for the journeys that do not would change the environment they run in for no
 * gain. The capture job sets `JOURNEY_TENANT=1` for the onboarding journey alone.
 */
const TENANT_ENABLED = process.env.JOURNEY_TENANT === "1"

export default defineConfig({
  testDir: "./e2e/journeys",
  testMatch: "**/*.journey.ts",
  fullyParallel: false,
  workers: 1,
  // One journey is a sequence of screens, not a hundred cases: the default 30 seconds is a
  // capture's budget, not a flow's.
  timeout: 15 * 60_000,
  expect: { timeout: 60_000 },
  reporter: [["list"]],
  // Actions and navigations get their own budgets. Without them Playwright waits for the whole test
  // timeout on a locator that never resolves, and the failure reads "Test timeout of 900000ms
  // exceeded" with no line - which is how the sixth run of the onboarding journey spent fifteen
  // minutes learning nothing.
  use: { baseURL: WEB_URL, actionTimeout: 30_000, navigationTimeout: 45_000 },
  webServer: [
    {
      // The reference seed first, then the admin: publishing a Business Application needs a
      // current app catalog snapshot, and that snapshot comes from the books server's own seed
      // (`seed:test` runs `apps/server/src/api/seed.ts`). Without it the editor's publish answers
      // 409 CATALOG_SNAPSHOT_MISSING, which is what the first two runs of the editor journey hit -
      // the capture job seeds this earlier in the run, but the base capture resets the database
      // before the journeys start, so a journey cannot rely on it being there.
      command: `pnpm --filter @avuny/books-server seed:test && pnpm --filter @avuny/platform-server exec tsx scripts/seed-capture-admin.ts && pnpm --filter @avuny/platform-server exec tsx scripts/serve-local.ts`,
      cwd: process.cwd(),
      url: `${API_URL}/api/health`,
      timeout: 300_000,
      reuseExistingServer: false,
      stdout: "pipe" as const,
      stderr: "pipe" as const,
      env: {
        PORT: String(API_PORT),
        CORS_ORIGINS: WEB_URL,
        WEB_APP_URL: WEB_URL,
        CAPTURE_ADMIN_EMAIL: CAPTURE_ADMIN.email,
        CAPTURE_ADMIN_PASSWORD: CAPTURE_ADMIN.password,
        CAPTURE_ADMIN_TOTP_SECRET: CAPTURE_ADMIN.totpSecret,
      },
    },
    {
      command: `pnpm --filter @avuny/platform-web exec vite --port ${WEB_PORT} --strictPort`,
      cwd: process.cwd(),
      url: WEB_URL,
      timeout: 120_000,
      reuseExistingServer: false,
      stdout: "pipe" as const,
      stderr: "pipe" as const,
      env: { VITE_PLATFORM_API_URL: API_URL },
    },
    ...(TENANT_ENABLED
      ? [
          {
            // The customer app's server. Deliberately without `test:db:reset`: a reset between the
            // admin's save and the customer's sign-up would wipe the setting the journey just wrote.
            command: `pnpm --filter @avuny/books-server test:e2e-server`,
            cwd: resolve(process.cwd(), "../.."),
            url: `${TENANT_API_URL}/api/health`,
            timeout: 300_000,
            reuseExistingServer: false,
            stdout: "pipe" as const,
            stderr: "pipe" as const,
            env: {
              PORT: String(TENANT_API_PORT),
              API_MODULE_GATE: "off",
              CORS_ORIGINS: TENANT_WEB_URL,
              MESSAGE_OUTBOX_FILE: OUTBOX_FILE,
              OTP_MAX_SENDS_PER_IP_PER_HOUR: "10000",
              SIGNIN_MAX_FAILURES_PER_IP: "10000",
            },
          },
          {
            command: `pnpm --filter @avuny/books-web exec vite --port ${TENANT_WEB_PORT} --strictPort`,
            cwd: resolve(process.cwd(), "../.."),
            url: TENANT_WEB_URL,
            timeout: 120_000,
            reuseExistingServer: false,
            stdout: "pipe" as const,
            stderr: "pipe" as const,
            env: { VITE_API_URL: TENANT_API_URL },
          },
        ]
      : []),
  ],
})
