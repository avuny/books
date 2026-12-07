/**
 * The platform admin the capture job seeds
 * (`apps/platform-server/scripts/seed-capture-admin.ts`) and signs in with.
 *
 * A capture run has no secret to fetch: the password and the TOTP secret are fixed test values,
 * and the seed refuses to run against anything but the local test database.
 */
export const CAPTURE_ADMIN = {
  email: "capture-admin@avuny.test",
  password: "Capture-Admin-1!",
  /** Base32, 20 bytes. The server encrypts it at rest with the test key from loadTestEnv. */
  totpSecret: "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP",
} as const
