import { loadTestEnv } from "./env.js"

// Test-only script: enable the HR modules for one e2e organization directly
// in the CI test database.
//
//   pnpm --filter @avuny/books-server exec tsx src/api/test-support/enable-hr-modules.ts <orgId>
//
// Called by the Playwright helper `apps/web/e2e/support/hr-modules.ts` from
// the leave journeys' arrange step (Bot-001 decision, #479 comment
// 7379895270): no new HTTP endpoint (not even a gated test-only one) and no
// plan change. It reuses exactly what the integration tests use:
// `setModuleOverride` in ./factories.ts (entitlement override row +
// organization_modules switch row + stored-snapshot delete) followed by the
// same `recomputeEntitlements` the entitlement recompute int test uses.
// hr_attendance is enabled too because hr_leave depends on it
// (PRODUCT_MODULES: hr_leave dependsOn hr_core + hr_attendance), so the
// resolver can only report hr_leave `enabled` when all three are on.
// hr_expenses (dependsOn hr_core) and accounting are enabled as well so
// the expenses journeys can post journals; the resolver reports each
// module `enabled` only when its own dependencies are on.
//
// Safety: loadTestEnv() refuses to run unless TEST_DATABASE_URL points at a
// local test database (localhost / db.localtest.me, database name containing
// test/e2e). Nothing here touches production code.
loadTestEnv()

const { db } = await import("../db.js")
const {
  enableAccounting,
  enableHrAttendance,
  enableHrCore,
  enableHrExpenses,
  enableHrLeave,
} = await import("./factories.js")
const { recomputeEntitlements } = await import("@avuny/entitlements")

const orgId = process.argv[2]
if (
  !orgId ||
  !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    orgId,
  )
) {
  console.error("usage: enable-hr-modules.ts <orgId>")
  process.exit(2)
}

await enableHrCore(orgId)
await enableHrAttendance(orgId)
await enableHrLeave(orgId)
await enableHrExpenses(orgId)
await enableAccounting(orgId)

const { snapshot } = await recomputeEntitlements(db, orgId, {
  cause: "e2e_enable_hr_modules",
  reason: "Playwright e2e arrange step: enable HR modules for the test org",
})

const modules = [
  "hr_core",
  "hr_attendance",
  "hr_leave",
  "hr_expenses",
  "accounting",
] as const
const states = modules.map((k) => `${k}=${snapshot.modules[k]?.state}`)
if (modules.some((k) => snapshot.modules[k]?.state !== "enabled")) {
  console.error(
    `HR modules not enabled for org ${orgId}: ${states.join(", ")}`,
  )
  process.exit(1)
}
console.log(
  `HR modules enabled for org ${orgId}: ${states.join(", ")} (snapshot v${snapshot.version})`,
)
process.exit(0)
