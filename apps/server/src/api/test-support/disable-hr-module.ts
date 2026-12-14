import { loadTestEnv } from "./env.js"

// Test-only script: disable one owning HR module for one e2e organization
// directly in the CI test database.
//
//   pnpm --filter @avuny/books-server exec tsx src/api/test-support/disable-hr-module.ts <hr_leave|hr_expenses> <orgId>
//
// Called by the Playwright helper `disableHrModuleForE2E` in
// `apps/web/e2e/specs/hr-self-service.e2e.ts` (AC2: the leave section
// vanishes when hr_leave is off). It reuses exactly what the integration
// tests use: `setModuleOverride` in ./factories.ts (entitlement override
// row + organization_modules switch row + stored-snapshot delete) followed
// by the same `recomputeEntitlements` the entitlement recompute int test
// uses.
//
// This is a FILE, not `tsx -e`, on purpose: the inline form failed
// deterministically in CI (round-5 e2e 3/4, AC2) with exit 1 and no usable
// stderr, while the file form is the exact shape of the proven
// `enable-hr-modules.ts` this mirrors. No new HTTP endpoint, no plan
// change, nothing in production code.
//
// Safety: loadTestEnv() refuses to run unless TEST_DATABASE_URL points at a
// local test database (localhost / db.localtest.me, database name containing
// test/e2e). Nothing here touches production code.
loadTestEnv()

const { db } = await import("../db.js")
const { disableHrLeave, disableHrExpenses } = await import("./factories.js")
const { recomputeEntitlements } = await import("@avuny/entitlements")

const moduleKey = process.argv[2]
const orgId = process.argv[3]
if (
  (moduleKey !== "hr_leave" && moduleKey !== "hr_expenses") ||
  !orgId ||
  !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    orgId,
  )
) {
  console.error(
    "usage: disable-hr-module.ts <hr_leave|hr_expenses> <orgId>",
  )
  process.exit(2)
}

const disableFn =
  moduleKey === "hr_leave" ? disableHrLeave : disableHrExpenses

await disableFn(orgId)

const { snapshot } = await recomputeEntitlements(db, orgId, {
  cause: "e2e_disable_hr_module",
  reason: "Playwright e2e arrange step: disable one owning module",
})

const state = snapshot.modules[moduleKey]?.state
if (state === "enabled") {
  console.error(
    `${moduleKey} still enabled for org ${orgId} after disable + recompute (snapshot v${snapshot.version})`,
  )
  process.exit(1)
}

console.log(
  `Disabled ${moduleKey} for org ${orgId} (snapshot v${snapshot.version}, ${moduleKey}=${state})`,
)
process.exit(0)
