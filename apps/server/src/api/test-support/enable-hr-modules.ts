import { loadTestEnv } from "./env.js"

// Test-only script: enable the HR modules for one e2e organization directly
// in the CI test database.
//
//   pnpm --filter @avuny/books-server exec tsx src/api/test-support/enable-hr-modules.ts <orgId> [modules]
//
//   The optional second argument is a comma-separated subset (e.g.
//   `hr_core`) to enable instead of the full list; default is all.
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
// hr_onboarding (dependsOn hr_core) is enabled as well so the
// checklists / settlements journeys are effective (#473).
// hr_performance (dependsOn hr_core) is enabled as well so the
// reviews / goals journeys are effective (#474).
// hr_training (dependsOn hr_core) is enabled as well so the
// training / certifications journeys are effective (#475).
// hr_reports (dependsOn hr_core, soft-depends on hr_attendance /
// hr_leave / hr_training) is enabled as well so the reports hub
// and dashboard widgets are effective (#476).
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
  enableHrOnboarding,
  enableHrPerformance,
  enableHrRecruitment,
  enableHrReports,
  enableHrSelfService,
  enableHrTraining,
} = await import("./factories.js")
const { recomputeEntitlements } = await import("@avuny/entitlements")

const orgId = process.argv[2]
if (
  !orgId ||
  !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(
    orgId,
  )
) {
  console.error("usage: enable-hr-modules.ts <orgId> [modules]")
  process.exit(2)
}

// Optional second argument: a comma-separated subset to enable instead
// of the full list — e.g. `hr_core` for a test that needs an
// org-structure position while hr_recruitment stays disabled (#472).
// Default is the full list, so existing callers are unchanged.
const ALL_MODULES = [
  "hr_core",
  "hr_attendance",
  "hr_leave",
  "hr_expenses",
  "hr_recruitment",
  "hr_onboarding",
  "hr_performance",
  "hr_self_service",
  "hr_training",
  "hr_reports",
  "accounting",
] as const
type ModuleKey = (typeof ALL_MODULES)[number]
const modules: readonly ModuleKey[] = process.argv[3]
  ? (process.argv[3]
      .split(",")
      .map((s) => s.trim())
      .filter(Boolean) as ModuleKey[])
  : ALL_MODULES
for (const key of modules) {
  if (!(ALL_MODULES as readonly string[]).includes(key)) {
    console.error(`unknown module: ${key} (usage: enable-hr-modules.ts <orgId> [modules])`)
    process.exit(2)
  }
}

const enablers: Record<ModuleKey, (orgId: string) => Promise<unknown>> = {
  hr_core: enableHrCore,
  hr_attendance: enableHrAttendance,
  hr_leave: enableHrLeave,
  hr_expenses: enableHrExpenses,
  hr_recruitment: enableHrRecruitment,
  hr_onboarding: enableHrOnboarding,
  hr_performance: enableHrPerformance,
  hr_self_service: enableHrSelfService,
  hr_training: enableHrTraining,
  hr_reports: enableHrReports,
  accounting: enableAccountingForPosting,
}
for (const key of modules) await enablers[key](orgId)

const { snapshot } = await recomputeEntitlements(db, orgId, {
  cause: "e2e_enable_hr_modules",
  reason: "Playwright e2e arrange step: enable HR modules for the test org",
})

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
// it. Test-only, no plan change, no production code. Only when accounting
// was requested: a subset enable (e.g. hr_core alone) must not seed the
// chart or the attachments feature.
if (modules.includes("accounting")) {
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
}

console.log(
  `HR modules enabled for org ${orgId}: ${states.join(", ")} (snapshot v${snapshot.version})${modules.includes("accounting") ? "; accounting chart seeded, attachments feature enabled" : ""}`,
)
process.exit(0)
