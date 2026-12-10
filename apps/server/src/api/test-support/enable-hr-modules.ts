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
// Enabling accounting alone is NOT enough for the postings: give, disburse,
// approve, reimburse, settle and recover resolve their mapping keys
// (EMPLOYEE_ADVANCES, EMPLOYEE_LOANS, EXPENSE_CLAIMS_PAYABLE,
// GENERAL_EXPENSES) against the org's chart of accounts, and a fresh org
// has no chart — the posting fails 409 HR_ACCOUNT_MAPPING_MISSING while
// the document keeps its new state (D1 status-first order, so the API
// poll sees GIVEN/DISBURSED but the UI never refetches a success). So
// accounting is enabled with `enableAccountingForPosting`, the exact
// helper the expenses int tests use, which also seeds the default chart +
// mappings idempotently.
//
// Receipts need one more thing: a fresh org has no plan data, so
// `feature.attachments` is off and `uploadAttachment` refuses every
// upload with 403 ATTACHMENT_UPLOADS_UNAVAILABLE (reads stay open — the
// e2e receipt poll sees an empty list). The script therefore writes the
// feature and the same finite starter limits the attachment int tests use
// (`attachment.routes.int.test.ts` arrange) straight into the stored
// snapshot AFTER the recompute below — a recompute would overwrite it.
// Same mechanism the leave journeys rely on for the modules above:
// test-only, no plan change, nothing in production code.
//
// Safety: loadTestEnv() refuses to run unless TEST_DATABASE_URL points at a
// local test database (localhost / db.localtest.me, database name containing
// test/e2e). Nothing here touches production code.
loadTestEnv()

const { db } = await import("../db.js")
const {
  enableAccountingForPosting,
  enableHrAttendance,
  enableHrCore,
  enableHrExpenses,
  enableHrLeave,
  enableHrRecruitment,
  enableHrSelfService,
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
await enableHrRecruitment(orgId)
await enableHrSelfService(orgId)
await enableAccountingForPosting(orgId)

const { snapshot } = await recomputeEntitlements(db, orgId, {
  cause: "e2e_enable_hr_modules",
  reason: "Playwright e2e arrange step: enable HR modules for the test org",
})

const modules = [
  "hr_core",
  "hr_attendance",
  "hr_leave",
  "hr_expenses",
  "hr_recruitment",
  "hr_self_service",
  "accounting",
] as const
const states = modules.map((k) => `${k}=${snapshot.modules[k]?.state}`)
if (modules.some((k) => snapshot.modules[k]?.state !== "enabled")) {
  console.error(
    `HR modules not enabled for org ${orgId}: ${states.join(", ")}`,
  )
  process.exit(1)
}
// Receipts: a fresh org has no plan data, so `feature.attachments` is off
// and `uploadAttachment` refuses every upload with 403
// ATTACHMENT_UPLOADS_UNAVAILABLE (reads stay open — the e2e receipt poll
// sees an empty list). Give this org the feature and the same finite
// starter limits the attachment int tests use
// (`attachment.routes.int.test.ts` arrange), written straight into the
// stored snapshot AFTER the recompute above — a recompute would overwrite
// it. Test-only, no plan change, no production code.
const { organizationEntitlements, sql } = await import("@avuny/db")
const { eq } = await import("drizzle-orm")
await db
  .update(organizationEntitlements)
  .set({
    resolved: sql`jsonb_set(jsonb_set(resolved, '{features}', coalesce(resolved->'features', '{}'::jsonb) || '{"feature.attachments": true}'::jsonb), '{limits}', coalesce(resolved->'limits', '{}'::jsonb) || ${JSON.stringify(
      {
        "limit.attachment_max_bytes": 10 * 1024 * 1024,
        "limit.storage_bytes": 100 * 1024 * 1024,
      },
    )}::jsonb)`,
  })
  .where(eq(organizationEntitlements.orgId, orgId))
const after = await db
  .select({ resolved: organizationEntitlements.resolved })
  .from(organizationEntitlements)
  .where(eq(organizationEntitlements.orgId, orgId))
  .limit(1)
const features = (
  after[0]?.resolved as { features?: Record<string, unknown> } | null
)?.features
if (features?.["feature.attachments"] !== true) {
  console.error(`Attachments feature not enabled for org ${orgId}`)
  process.exit(1)
}

console.log(
  `HR modules enabled for org ${orgId}: ${states.join(", ")} (snapshot v${snapshot.version}); accounting chart seeded, attachments feature enabled`,
)
process.exit(0)
