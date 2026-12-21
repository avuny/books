import bcrypt from "bcryptjs"

import {
  createDbClient,
  currencies,
  eq,
  organizations,
  platformAdminRoles,
  platformAdmins,
  platformRoles,
  timezones,
} from "@avuny/db"

import { loadTestEnv } from "../src/api/test-support/env.js"
import { encryptTotpSecret } from "../src/api/modules/platform-auth/platform-auth.crypto.js"
import { syncPlatformRoles } from "../src/api/modules/platform-role/platform-role.seed.js"

/**
 * Seeds the platform admin the UI capture job signs in with (`docs/ops/ui-captures.md`).
 *
 * The real path is invite -> set password -> enroll TOTP in the browser, which is three screens
 * and a QR code; a capture job needs a session, not a rehearsal of that journey (the integration
 * suites already cover it). So this writes an already-active admin with a known password and a
 * fixed TOTP secret, both supplied by the caller, and grants it super_admin.
 *
 * It runs through `loadTestEnv`, so it refuses to touch anything but a local test database, and it
 * encrypts the TOTP secret with the same key the server decrypts it with.
 */
loadTestEnv()

const email = process.env.CAPTURE_ADMIN_EMAIL
const password = process.env.CAPTURE_ADMIN_PASSWORD
const totpSecret = process.env.CAPTURE_ADMIN_TOTP_SECRET

if (!email || !password || !totpSecret) {
  throw new Error(
    "CAPTURE_ADMIN_EMAIL, CAPTURE_ADMIN_PASSWORD and CAPTURE_ADMIN_TOTP_SECRET are required"
  )
}

const url = process.env.DATABASE_URL
if (!url) throw new Error("DATABASE_URL is not set")

const db = createDbClient(url)
await syncPlatformRoles(db)

const [superAdmin] = await db
  .select()
  .from(platformRoles)
  .where(eq(platformRoles.key, "super_admin"))
if (!superAdmin)
  throw new Error("super_admin role is missing after the role sync")

const passwordHash = await bcrypt.hash(
  password,
  Number(process.env.BCRYPT_ROUNDS ?? 4)
)
const totpSecretEnc = encryptTotpSecret(totpSecret)
const totpEnabledAt = new Date()

const [existing] = await db
  .select()
  .from(platformAdmins)
  .where(eq(platformAdmins.email, email))

let adminId: string
if (existing) {
  await db
    .update(platformAdmins)
    .set({
      passwordHash,
      status: "active",
      totpSecretEnc,
      totpEnabledAt,
      failedAttempts: 0,
      lockedUntil: null,
    })
    .where(eq(platformAdmins.id, existing.id))
  adminId = existing.id
} else {
  const [created] = await db
    .insert(platformAdmins)
    .values({
      email,
      name: "Capture Admin",
      passwordHash,
      status: "active",
      totpSecretEnc,
      totpEnabledAt,
    })
    .returning({ id: platformAdmins.id })
  if (!created) throw new Error("the capture admin was not created")
  adminId = created.id
}

await db
  .insert(platformAdminRoles)
  .values({ adminId, roleId: superAdmin.id })
  .onConflictDoNothing()

// One organisation for the record screens (#1772): organisations are created
// by tenant sign-up, which the capture environment does not run, so without
// this row the organisations list is empty and the record — with its wired
// app-type section — cannot be photographed at all. Its currency/timezone
// reference rows ride along so the insert holds on a database the reference
// seed has not reached yet.
await db
  .insert(currencies)
  .values({ code: "EGP", name: "Egyptian pound" })
  .onConflictDoNothing()
await db.insert(timezones).values({ name: "UTC" }).onConflictDoNothing()
await db
  .insert(organizations)
  .values({
    code: "capture-org",
    name: "Capture Organization",
    defaultCurrency: "EGP",
    timezone: "UTC",
  })
  .onConflictDoNothing()

console.log(`capture admin ready: ${email}`)
