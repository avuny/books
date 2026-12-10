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
  use: { baseURL: WEB_URL },
  webServer: [
    {
      command: `pnpm --filter @avuny/platform-server exec tsx scripts/seed-capture-admin.ts && pnpm --filter @avuny/platform-server exec tsx scripts/serve-local.ts`,
      cwd: process.cwd(),
      url: `${API_URL}/api/health`,
      timeout: 300_000,
      reuseExistingServer: false,
      stdout: "pipe",
      stderr: "pipe",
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
      stdout: "pipe",
      stderr: "pipe",
      env: { VITE_PLATFORM_API_URL: API_URL },
    },
  ],
})
