import { execFileSync } from "node:child_process"
import { writeFileSync } from "node:fs"
import { isNull } from "drizzle-orm"
import { units } from "@avuny/db"
import { loadTestEnv } from "./env.js"
import { bootstrapDatabase } from "./database.js"
import {
  createTestApp,
  createUser,
  createOrganization,
  expectOk,
} from "./index.js"

/**
 * Deterministic seed for the CI emulator preview (#790).
 *
 * Test-support only. Runs against the disposable test database and
 * nothing else: loadTestEnv() refuses any database whose name is not
 * test/e2e and any non-local host, and bootstrapDatabase() drops the
 * schema first. Never point this at a real database.
 *
 * What it builds, always the same:
 *   - fresh schema from the real migrations + the reference data the
 *     integration suite seeds (system roles, units, sidebar, catalog,
 *     plans, accounting defaults);
 *   - one preview owner (preview@example.com) + one org ("Preview
 *     Org", USD, UTC) through the REAL sign-up/OTP and org endpoints;
 *   - accounting/sales/purchasing modules + chart of accounts, via
 *     the dashboard e2e fixture (same helper the web e2e run uses);
 *   - one item category + three items, two customers + one vendor,
 *     through the real API — these are the rows the Maestro capture
 *     flow taps (item names are stable: "Preview Notebook", ...).
 *
 * What it does NOT do: it cannot sign the mobile app in. The app's
 * auth is still a scaffold (useSession() returns null, #788). The
 * manifest below hands the preview-only session hook (once approved)
 * what it needs to mint a session for the emulator run: the org id
 * and the test-only credentials.
 *
 * Usage (CI):
 *   pnpm --filter @avuny/books-server exec tsx src/api/test-support/preview-seed.ts --out "$RUNNER_TEMP/preview-seed.json"
 *
 * The manifest is a CI-workspace-only file. It carries test-only
 * credentials for a disposable database: NEVER print it, NEVER copy
 * it into an artifact, NEVER commit it. Only a redacted summary goes
 * to stdout.
 */

const args = process.argv.slice(2)
const outIndex = args.indexOf("--out")
const outPath = outIndex === -1 ? undefined : args[outIndex + 1]
if (!outPath) {
  throw new Error("preview-seed: --out <manifest-path> is required")
}

loadTestEnv()
const { db } = await import("../db.js")
await bootstrapDatabase(db)

const t = await createTestApp()
const owner = await createUser(t.app, {
  identifier: "preview@example.com",
  name: "Preview Owner",
})
const org = await createOrganization(owner, {
  code: "preview-org",
  name: "Preview Org",
  defaultCurrency: "USD",
  timezone: "UTC",
  ownerUsername: "preview-owner",
})

// Modules + chart of accounts, reusing the dashboard e2e fixture
// verbatim (it does its own loadTestEnv + safety check).
execFileSync(
  "pnpm",
  [
    "--filter",
    "@avuny/books-server",
    "exec",
    "tsx",
    "src/api/test-support/dashboard-e2e-fixture.ts",
    org.id,
  ],
  { stdio: "inherit" }
)

const [unit] = await db
  .select({ id: units.id })
  .from(units)
  .where(isNull(units.orgId))
  .limit(1)
if (!unit) throw new Error("preview-seed: no system unit found")

const category = expectOk(
  await owner.api.post<{ id: string }>(
    `/itemCategory/organizations/${org.id}/item-categories`,
    { json: { name: "Preview Supplies" } }
  ),
  201
)

const itemNames = [
  { name: "Preview Notebook", sku: "PREVIEW-NB-001" },
  { name: "Preview Pen", sku: "PREVIEW-PEN-001" },
  { name: "Preview Desk Lamp", sku: "PREVIEW-LAMP-001" },
] as const
const items: { id: string; name: string; sku: string }[] = []
for (const item of itemNames) {
  const created = expectOk(
    await owner.api.post<{ id: string }>(
      `/item/organizations/${org.id}/items`,
      {
        json: {
          name: item.name,
          sku: item.sku,
          categoryId: category.id,
          baseUnitId: unit.id,
        },
      }
    ),
    201
  )
  items.push({ id: created.id, name: item.name, sku: item.sku })
}

const party = async (
  displayName: string,
  role: "CUSTOMER" | "VENDOR"
) => {
  const created = expectOk(
    await owner.api.post<{ id: string }>(
      `/party/organizations/${org.id}/parties`,
      {
        json: {
          partyType: "PERSON",
          displayName,
          roles: [role],
        },
      }
    ),
    201
  )
  return { id: created.id, displayName }
}
const customers = [
  await party("Preview Customer One", "CUSTOMER"),
  await party("Preview Customer Two", "CUSTOMER"),
]
const vendors = [await party("Preview Vendor", "VENDOR")]

const manifest = {
  orgId: org.id,
  orgName: org.name,
  orgCode: org.code,
  ownerIdentifier: owner.identifier,
  ownerPassword: owner.password,
  ownerUserId: owner.id,
  items,
  customers,
  vendors,
  createdAt: new Date().toISOString(),
}
writeFileSync(outPath, JSON.stringify(manifest, null, 2))

// Redacted summary only: org, identifier, counts. No password, no token.
console.log(`preview-seed: org ${org.id} (${org.name})`)
console.log(`preview-seed: owner ${owner.identifier}`)
console.log(
  `preview-seed: ${items.length} items, ${customers.length} customers, ${vendors.length} vendors`
)
console.log(`preview-seed: manifest written to ${outPath}`)
process.exit(0)
