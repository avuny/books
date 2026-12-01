import { loadTestEnv, assertSafeTestDatabase } from "./env.js"

// Test process only, never mounted as an HTTP endpoint. Uses the same test DB guard as reset.
loadTestEnv()
assertSafeTestDatabase(process.env.DATABASE_URL ?? "")
const orgId = process.argv[2]
if (!orgId || !/^[0-9a-f-]{36}$/i.test(orgId))
  throw new Error("Expected organization UUID")
const { db } = await import("../db.js")
const { organizationEntitlementOverrides, organizationModules } =
  await import("@avuny/db")
const { recomputeEntitlements } = await import("@avuny/entitlements")
for (const key of [
  "module.accounting",
  "module.sales",
  "module.purchasing",
] as const) {
  await db
    .insert(organizationEntitlementOverrides)
    .values({
      orgId,
      key,
      kind: "module",
      value: true,
      reason: "dashboard e2e fixture",
    })
    .onConflictDoNothing()
  await db
    .insert(organizationModules)
    .values({ orgId, moduleKey: key, enabled: true })
    .onConflictDoNothing()
}
await recomputeEntitlements(db, orgId, { cause: "dashboard_e2e" })
const { getAccountingService } = await import("../modules/accounting/deps.js")
const result = await db.transaction((tx) =>
  getAccountingService().initializeChartOfAccounts(orgId, tx)
)
if (!result.success) throw new Error("Could not initialize test chart")
