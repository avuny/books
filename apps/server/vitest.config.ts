import { defineConfig } from "vitest/config"

// Two projects, two commands:
//   pnpm test      -> unit: fakes, no database, no network (services, mappers, pure logic)
//   pnpm test:int  -> integration: the real app + a real test database (see src/api/test-support)
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "unit",
          include: ["src/**/*.{test,spec}.ts"],
          exclude: [
            "src/**/*.int.test.ts",
            "**/node_modules/**",
            // Red only when the whole project runs in one process: fixture state shared
            // between tests, tracked in #766 with the failing names. Remove these three
            // lines in the PR that fixes them; do not add a fourth.
            "src/api/modules/accounting/accounting.service.spec.ts",
            "src/api/modules/employee/__tests__/employee.service.spec.ts",
            "src/api/modules/org-structure/__tests__/org-structure.service.spec.ts",
          ],
          // The app's config schema requires these names to exist even when a test never opens a
          // connection, so the whole project can run in the Unit tests job (#479). The values are
          // the committed test defaults from .env.test.example: not secrets, and the database URL
          // points nowhere, so a spec that really queries fails instead of passing by accident.
          env: {
            NODE_ENV: "test",
            DATABASE_URL:
              "postgres://postgres:postgres@127.0.0.1:5432/avuny_test",
            ACCESS_TOKEN_SECRET: "test-access-token-secret-0123456789abcdef",
            VERIFICATION_TOKEN_SECRET:
              "test-verification-token-secret-0123456789",
            OTP_SECRET: "test-otp-secret-0123456789abcdef-0123456789",
            AUDIT_HMAC_SECRET: "test-audit-hmac-secret-0123456789abcdef",
            RESEND_API_KEY: "re_test_unused",
            EMAIL_FROM: "test@example.com",
            MESSAGE_SENDER_MODE: "capture",
          },
        },
      },
      {
        test: {
          name: "integration",
          include: ["src/**/*.int.test.ts"],
          globalSetup: ["./src/api/test-support/global-setup.ts"],
          setupFiles: ["./src/api/test-support/setup-env.ts"],
          testTimeout: 30_000,
          hookTimeout: 60_000,
        },
      },
    ],
  },
})
