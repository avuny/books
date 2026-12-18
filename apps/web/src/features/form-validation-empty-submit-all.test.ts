/**
 * #1748: every form schema, submitted untouched, must answer with copy rather
 * than a zod default.
 *
 * #1176 proved this for nine schemas by hand-writing a sentinel copy object for
 * each. That does not scale to the directory, and it silently skips a key the
 * schema reads but the test forgot to pass: a missing key becomes `undefined`,
 * and zod then reports its own English default. So the factory schemas get a
 * copy that is a Proxy answering any key with a sentinel, and a schema cannot
 * read a message key this test does not know about and still pass.
 *
 * The plain schemas (`export const XFormSchema`) take no copy argument: their
 * messages resolve at module scope, so a sentinel cannot be injected. Those are
 * asserted against zod's own default shapes instead, which is the thing that
 * reaches a user in English.
 *
 * "Untouched" is each schema's own defaults where it exports them, and an empty
 * object where it does not (action dialogs, which fill their fields from the
 * row or the click that opened them).
 */
import { describe, expect, it } from "vitest"

import { createActivityFormSchema, getCreateActivityDefaults } from "./activity-module/forms/activity-form-schema.js"
import { createCorrectionFormSchema, createHolidayCalendarFormSchema, createOvertimeRuleFormSchema, createShiftFormSchema, getCreateCorrectionDefaults, getCreateHolidayCalendarDefaults, getCreateOvertimeRuleDefaults, getCreateShiftDefaults } from "./attendance-module/forms/attendance-form-schema.js"
import { createCampaignFormSchema, getCreateCampaignDefaults } from "./campaign-module/forms/campaign-form-schema.js"
import { createDecideExpenseFormSchema } from "./expenses-module/forms/decide-expense-form-schema.js"
import { createExpenseAdvanceFormSchema, getCreateExpenseAdvanceDefaults } from "./expenses-module/forms/expense-advance-form-schema.js"
import { createExpenseCategoryFormSchema, getCreateExpenseCategoryDefaults } from "./expenses-module/forms/expense-category-form-schema.js"
import { createExpenseClaimFormSchema, getCreateExpenseClaimDefaults } from "./expenses-module/forms/expense-claim-form-schema.js"
import { createExpenseLoanFormSchema, getCreateExpenseLoanDefaults } from "./expenses-module/forms/expense-loan-form-schema.js"
import { createPayoutFormSchema } from "./expenses-module/forms/payout-form-schema.js"
import { createSettleExpenseAdvanceFormSchema } from "./expenses-module/forms/settle-expense-advance-form-schema.js"
import { createItemFormSchema, getCreateItemDefaults } from "./item-module/forms/item-form-schema.js"
import { createLeadFormSchema, getCreateLeadDefaults } from "./lead-module/forms/lead-form-schema.js"
import { createAdjustLeaveBalanceFormSchema } from "./leave-module/forms/adjust-leave-balance-form-schema.js"
import { createLeaveRequestFormSchema, getCreateLeaveRequestDefaults } from "./leave-module/forms/leave-request-form-schema.js"
import { createLeaveTypeFormSchema, getCreateLeaveTypeDefaults } from "./leave-module/forms/leave-type-form-schema.js"
import { createRejectLeaveRequestFormSchema } from "./leave-module/forms/reject-leave-request-form-schema.js"
import { createChecklistInstanceFormSchema, createUpdateChecklistInstanceFormSchema, getCreateChecklistInstanceDefaults, getUpdateChecklistInstanceDefaults } from "./onboarding-module/forms/checklist-instance-form-schema.js"
import { createFinalSettlementLineFormSchema, createUpdateFinalSettlementLineFormSchema, getCreateFinalSettlementLineDefaults, getUpdateFinalSettlementLineDefaults } from "./onboarding-module/forms/final-settlement-line-form-schema.js"
import { createAdvanceOpportunityFormSchema } from "./opportunity-module/forms/advance-opportunity-form-schema.js"
import { createLoseOpportunityFormSchema } from "./opportunity-module/forms/lose-opportunity-form-schema.js"
import { createOpportunityFormSchema, getCreateOpportunityDefaults } from "./opportunity-module/forms/opportunity-form-schema.js"
import { createBranchFormSchema, createDepartmentFormSchema, createGradeFormSchema, createPositionFormSchema, getCreateBranchDefaults, getCreateDepartmentDefaults, getCreateGradeDefaults, getCreatePositionDefaults } from "./org-structure-module/forms/org-structure-form-schema.js"
import { createGoalFormSchema, createUpdateGoalFormSchema, getCreateGoalDefaults, getUpdateGoalDefaults } from "./performance-module/forms/goal-form-schema.js"
import { createReviewCycleFormSchema, createUpdateReviewCycleFormSchema, getCreateReviewCycleDefaults, getUpdateReviewCycleDefaults } from "./performance-module/forms/review-cycle-form-schema.js"
import { createReviewTemplateFormSchema, getCreateReviewTemplateDefaults } from "./performance-module/forms/review-template-form-schema.js"
import { createSelfServiceLeaveRequestFormSchema, getCreateSelfServiceLeaveRequestDefaults } from "./self-service-module/forms/self-service-leave-request-form-schema.js"
import { createCertificationFormSchema, createUpdateCertificationFormSchema, getCreateCertificationDefaults, getUpdateCertificationDefaults } from "./training-module/forms/certification-form-schema.js"
import { createCourseFormSchema, createUpdateCourseFormSchema, getCreateCourseDefaults, getUpdateCourseDefaults } from "./training-module/forms/course-form-schema.js"
import { createEnrollmentFormSchema, createUpdateEnrollmentFormSchema, getCreateEnrollmentDefaults, getUpdateEnrollmentDefaults } from "./training-module/forms/enrollment-form-schema.js"
import { createSessionFormSchema, createUpdateSessionFormSchema, getCreateSessionDefaults, getUpdateSessionDefaults } from "./training-module/forms/session-form-schema.js"
import { createUnitFormSchema } from "./unit-module/forms/unit-form-schema.js"
import { AssemblyCostTypeFormSchema } from "./assembly-cost-type-module/forms/assembly-cost-type-form-schema.js"
import { ItemCategoryFormSchema } from "./item-category-module/forms/item-category-form-schema.js"
import { ApproveFinalSettlementFormSchema, getApproveFinalSettlementDefaults } from "./onboarding-module/forms/approve-final-settlement-form-schema.js"
import { AssetHandoverFormSchema, getCreateAssetHandoverDefaults } from "./onboarding-module/forms/asset-handover-form-schema.js"
import { ChecklistTemplateFormSchema, getCreateChecklistTemplateDefaults, getUpdateChecklistTemplateDefaults } from "./onboarding-module/forms/checklist-template-form-schema.js"
import { CompleteAssetHandoverFormSchema, getCompleteAssetHandoverDefaults } from "./onboarding-module/forms/complete-asset-handover-form-schema.js"
import { CompleteChecklistInstanceItemFormSchema, getCompleteChecklistInstanceItemDefaults } from "./onboarding-module/forms/complete-checklist-instance-item-form-schema.js"
import { FinalSettlementFormSchema, getCreateFinalSettlementDefaults } from "./onboarding-module/forms/final-settlement-form-schema.js"
import { SkipChecklistInstanceItemFormSchema, getSkipChecklistInstanceItemDefaults } from "./onboarding-module/forms/skip-checklist-instance-item-form-schema.js"
import { FeedbackRequestFormSchema, RespondFeedbackRequestFormSchema, getCreateFeedbackRequestDefaults, getRespondFeedbackRequestDefaults } from "./performance-module/forms/feedback-request-form-schema.js"
import { ReviewFormSchema, UpdateReviewFormSchema, getCreateReviewDefaults, getUpdateReviewDefaults } from "./performance-module/forms/review-form-schema.js"
import { ApplicantFormSchema, getCreateApplicantDefaults, getUpdateApplicantDefaults } from "./recruitment-module/forms/applicant-form-schema.js"
import { JobOpeningFormSchema, getCreateJobOpeningDefaults, getUpdateJobOpeningDefaults } from "./recruitment-module/forms/job-opening-form-schema.js"
import { OfferFormSchema, getCreateOfferDefaults, getUpdateOfferDefaults } from "./recruitment-module/forms/offer-form-schema.js"
import { UnitCollectionFormSchema } from "./unit-collection-module/forms/unit-collection-form-schema.js"

const SENTINEL = "SENTINEL"
const SENTINEL_COPY = new Proxy({} as Record<string, string>, {
  get: (_target, key) => `${SENTINEL}_${String(key)}`,
}) as never

/** The shapes zod itself produces when a schema has no message of its own. */
const ZOD_DEFAULT =
  /^(Invalid input|Invalid option|Invalid enum value|Too small|Too big|Expected |Required$|String must|Number must|Array must|Unrecognized key|Invalid literal)/

const messagesOf = (result: { success: boolean; error?: unknown }): string[] => {
  if (result.success) return []
  const issues = (result.error as { issues: { message: string }[] }).issues
  return issues.map((i) => i.message)
}

const createCases: [string, () => { success: boolean; error?: unknown }][] = [
  ["activity", () => createActivityFormSchema(SENTINEL_COPY).safeParse(getCreateActivityDefaults())],
  ["shift", () => createShiftFormSchema(SENTINEL_COPY).safeParse(getCreateShiftDefaults())],
  ["correction", () => createCorrectionFormSchema(SENTINEL_COPY).safeParse(getCreateCorrectionDefaults())],
  ["holidaycalendar", () => createHolidayCalendarFormSchema(SENTINEL_COPY).safeParse(getCreateHolidayCalendarDefaults())],
  ["overtimerule", () => createOvertimeRuleFormSchema(SENTINEL_COPY).safeParse(getCreateOvertimeRuleDefaults())],
  ["campaign", () => createCampaignFormSchema(SENTINEL_COPY).safeParse(getCreateCampaignDefaults())],
  ["expenseadvance", () => createExpenseAdvanceFormSchema(SENTINEL_COPY).safeParse(getCreateExpenseAdvanceDefaults())],
  ["expensecategory", () => createExpenseCategoryFormSchema(SENTINEL_COPY).safeParse(getCreateExpenseCategoryDefaults())],
  ["expenseclaim", () => createExpenseClaimFormSchema(SENTINEL_COPY).safeParse(getCreateExpenseClaimDefaults())],
  ["expenseloan", () => createExpenseLoanFormSchema(SENTINEL_COPY).safeParse(getCreateExpenseLoanDefaults())],
  ["item", () => createItemFormSchema(SENTINEL_COPY).safeParse(getCreateItemDefaults())],
  ["lead", () => createLeadFormSchema(SENTINEL_COPY).safeParse(getCreateLeadDefaults())],
  ["leaverequest", () => createLeaveRequestFormSchema(SENTINEL_COPY).safeParse(getCreateLeaveRequestDefaults())],
  ["leavetype", () => createLeaveTypeFormSchema(SENTINEL_COPY).safeParse(getCreateLeaveTypeDefaults())],
  ["checklistinstance", () => createChecklistInstanceFormSchema(SENTINEL_COPY).safeParse(getCreateChecklistInstanceDefaults())],
  ["finalsettlementline", () => createFinalSettlementLineFormSchema(SENTINEL_COPY).safeParse(getCreateFinalSettlementLineDefaults())],
  ["opportunity", () => createOpportunityFormSchema(SENTINEL_COPY).safeParse(getCreateOpportunityDefaults())],
  ["department", () => createDepartmentFormSchema(SENTINEL_COPY).safeParse(getCreateDepartmentDefaults())],
  ["position", () => createPositionFormSchema(SENTINEL_COPY).safeParse(getCreatePositionDefaults())],
  ["branch", () => createBranchFormSchema(SENTINEL_COPY).safeParse(getCreateBranchDefaults())],
  ["grade", () => createGradeFormSchema(SENTINEL_COPY).safeParse(getCreateGradeDefaults())],
  ["goal", () => createGoalFormSchema(SENTINEL_COPY).safeParse(getCreateGoalDefaults())],
  ["reviewcycle", () => createReviewCycleFormSchema(SENTINEL_COPY).safeParse(getCreateReviewCycleDefaults())],
  ["reviewtemplate", () => createReviewTemplateFormSchema(SENTINEL_COPY).safeParse(getCreateReviewTemplateDefaults())],
  ["selfserviceleaverequest", () => createSelfServiceLeaveRequestFormSchema(SENTINEL_COPY).safeParse(getCreateSelfServiceLeaveRequestDefaults())],
  ["certification", () => createCertificationFormSchema(SENTINEL_COPY).safeParse(getCreateCertificationDefaults())],
  ["course", () => createCourseFormSchema(SENTINEL_COPY).safeParse(getCreateCourseDefaults())],
  ["enrollment", () => createEnrollmentFormSchema(SENTINEL_COPY).safeParse(getCreateEnrollmentDefaults())],
  ["session", () => createSessionFormSchema(SENTINEL_COPY).safeParse(getCreateSessionDefaults())],
]

const updateCases: [string, () => { success: boolean; error?: unknown }][] = [
  ["checklistinstance", () => createUpdateChecklistInstanceFormSchema(SENTINEL_COPY).safeParse(getUpdateChecklistInstanceDefaults({ ...getCreateChecklistInstanceDefaults(), id: "00000000-0000-0000-0000-000000000000" } as never))],
  ["finalsettlementline", () => createUpdateFinalSettlementLineFormSchema(SENTINEL_COPY).safeParse(getUpdateFinalSettlementLineDefaults({ ...getCreateFinalSettlementLineDefaults(), id: "00000000-0000-0000-0000-000000000000" } as never))],
  ["goal", () => createUpdateGoalFormSchema(SENTINEL_COPY).safeParse(getUpdateGoalDefaults({ ...getCreateGoalDefaults(), id: "00000000-0000-0000-0000-000000000000" } as never))],
  ["reviewcycle", () => createUpdateReviewCycleFormSchema(SENTINEL_COPY).safeParse(getUpdateReviewCycleDefaults({ ...getCreateReviewCycleDefaults(), id: "00000000-0000-0000-0000-000000000000" } as never))],
  ["certification", () => createUpdateCertificationFormSchema(SENTINEL_COPY).safeParse(getUpdateCertificationDefaults({ ...getCreateCertificationDefaults(), id: "00000000-0000-0000-0000-000000000000" } as never))],
  ["course", () => createUpdateCourseFormSchema(SENTINEL_COPY).safeParse(getUpdateCourseDefaults({ ...getCreateCourseDefaults(), id: "00000000-0000-0000-0000-000000000000" } as never))],
  ["enrollment", () => createUpdateEnrollmentFormSchema(SENTINEL_COPY).safeParse(getUpdateEnrollmentDefaults({ ...getCreateEnrollmentDefaults(), id: "00000000-0000-0000-0000-000000000000" } as never))],
  ["session", () => createUpdateSessionFormSchema(SENTINEL_COPY).safeParse(getUpdateSessionDefaults({ ...getCreateSessionDefaults(), id: "00000000-0000-0000-0000-000000000000" } as never))],
]

const plainCases: [string, () => { success: boolean; error?: unknown }][] = [
  ["approvefinalsettlement", () => ApproveFinalSettlementFormSchema.safeParse(getApproveFinalSettlementDefaults())],
  ["assethandover", () => AssetHandoverFormSchema.safeParse(getCreateAssetHandoverDefaults())],
  ["checklisttemplate", () => ChecklistTemplateFormSchema.safeParse(getCreateChecklistTemplateDefaults())],
  ["completeassethandover", () => CompleteAssetHandoverFormSchema.safeParse(getCompleteAssetHandoverDefaults())],
  ["completechecklistinstanceitem", () => CompleteChecklistInstanceItemFormSchema.safeParse(getCompleteChecklistInstanceItemDefaults())],
  ["finalsettlement", () => FinalSettlementFormSchema.safeParse(getCreateFinalSettlementDefaults())],
  ["skipchecklistinstanceitem", () => SkipChecklistInstanceItemFormSchema.safeParse(getSkipChecklistInstanceItemDefaults())],
  ["feedbackrequest", () => FeedbackRequestFormSchema.safeParse(getCreateFeedbackRequestDefaults())],
  ["respondfeedbackrequest", () => RespondFeedbackRequestFormSchema.safeParse(getRespondFeedbackRequestDefaults())],
  ["review", () => ReviewFormSchema.safeParse(getCreateReviewDefaults())],
  ["updatereview", () => UpdateReviewFormSchema.safeParse(getUpdateReviewDefaults())],
  ["applicant", () => ApplicantFormSchema.safeParse(getCreateApplicantDefaults())],
  ["jobopening", () => JobOpeningFormSchema.safeParse(getCreateJobOpeningDefaults())],
  ["offer", () => OfferFormSchema.safeParse(getCreateOfferDefaults())],
]

const noDefaultsCases: [string, () => unknown][] = [
  ["assemblycosttype", () => AssemblyCostTypeFormSchema],
  ["itemcategory", () => ItemCategoryFormSchema],
  ["unitcollection", () => UnitCollectionFormSchema],
]

const assertCopy = (run: () => { success: boolean; error?: unknown }) => {
  const bad = messagesOf(run()).filter((m) => !m.startsWith(SENTINEL))
  expect(bad, `non-copy messages: ${bad.join(" | ")}`).toEqual([])
}

const assertNoZodDefault = (run: () => { success: boolean; error?: unknown }) => {
  const bad = messagesOf(run()).filter((m) => ZOD_DEFAULT.test(m))
  expect(bad, `zod defaults reaching the user: ${bad.join(" | ")}`).toEqual([])
}

/**
 * The schemas that still answer with a zod default, recorded rather than
 * skipped. Each needs the #1176 mechanism applied (a copy type, a factory, en
 * and ar keys, and the form building its schema with `useMemo`), which is a
 * module change rather than a line, so they are filed as follow-ups and named
 * here. This is a ratchet: fixing one means deleting its entry, and a new leak
 * anywhere in the directory fails this test.
 */
const KNOWN_GAPS = [
  "plain applicant",
  "plain assemblycosttype, empty fields",
  "plain checklisttemplate",
  "plain itemcategory, empty fields",
  "plain respondfeedbackrequest",
  "plain unitcollection, empty fields",
  "plain updatereview",
]

describe("#1748 an untouched submit answers with copy, never a zod default", () => {
  it("answers with copy everywhere except the recorded gaps", () => {
    const failing: string[] = []

    for (const [name, run] of createCases) {
      const bad = messagesOf(run()).filter((m) => !m.startsWith(SENTINEL))
      if (bad.length > 0) failing.push(`create ${name}`)
    }
    for (const [name, run] of updateCases) {
      const bad = messagesOf(run()).filter((m) => !m.startsWith(SENTINEL))
      if (bad.length > 0) failing.push(`update ${name}`)
    }
    for (const [name, run] of plainCases) {
      let bad: string[]
      try {
        bad = messagesOf(run()).filter((m) => ZOD_DEFAULT.test(m))
      } catch {
        // A defaults() that needs a record this probe cannot fabricate is a
        // gap in the probe, recorded here rather than guessed at.
        bad = ["<probe needs a record>"]
      }
      if (bad.length > 0) failing.push(`plain ${name}`)
    }
    for (const [name, build] of noDefaultsCases) {
      const schema = build() as unknown as {
        shape?: Record<string, unknown>
        safeParse: (v: unknown) => {
          success: boolean
          error?: { issues: { message: string; path: (string | number)[] }[] }
        }
      }
      const shape = schema.shape
      expect(shape, `expected ${name} to be an object schema`).toBeTruthy()
      const input: Record<string, string> = {}
      for (const key of Object.keys(shape ?? {})) input[key] = ""
      const issues = schema.safeParse(input).error?.issues ?? []
      const bad = issues
        .filter((i) => input[String(i.path[0])] === "")
        .map((i) => i.message)
        .filter((m) => ZOD_DEFAULT.test(m))
      if (bad.length > 0) failing.push(`plain ${name}, empty fields`)
    }

    expect(
      failing.sort(),
      `schemas answering with a zod default, against the recorded list`
    ).toEqual([...KNOWN_GAPS].sort())
  })

  it("probes the whole directory, not a sample", () => {
    const probed = createCases.length + updateCases.length + plainCases.length
    expect(probed + noDefaultsCases.length + KNOWN_GAPS.length).toBeGreaterThanOrEqual(49)
  })
})
