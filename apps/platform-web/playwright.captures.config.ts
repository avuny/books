import { defineConfig } from "@playwright/test"

import { CAPTURE_ADMIN } from "./e2e/captures/credentials.ts"

/**
 * The back-office screenshot job (`docs/ops/ui-captures.md`). It starts the platform API on the
 * throw-away test database through `apps/platform-server/scripts/serve-local.ts`, seeds the admin
 * the capture signs in with, and serves the app. Nothing here asserts; it produces images.
 */
const API_PORT = 8788
const API_URL = `http://localhost:${API_PORT}`
const WEB_PORT = 5274
const WEB_URL = `http://localhost:${WEB_PORT}`

export default defineConfig({
  testDir: "./e2e/captures",
  testMatch: "**/*.capture.ts",
  fullyParallel: false,
  workers: 1,
  timeout: 10 * 60_000,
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
      // Seed first: the API starts with an empty admin table, and the capture needs an account.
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
