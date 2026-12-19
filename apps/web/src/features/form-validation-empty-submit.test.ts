/**
 * #1176: an untouched form must show copy, never a zod default.
 *
 * zod's own defaults are English ("Invalid UUID", "Too small: expected string
 * to have >=1 characters"). The literals this issue was filed about were only
 * half the problem: a field whose message is not set still puts English in
 * front of an Arabic reader the first time someone submits an empty form. These
 * tests hand each schema a sentinel copy and assert every message that comes
 * back is one of the sentinels.
 */
import { describe, expect, it } from "vitest"

import {
  createCertificationFormSchema,
  getCreateCertificationDefaults,
} from "./training-module/forms/certification-form-schema.js"
import {
  createCourseFormSchema,
  getCreateCourseDefaults,
} from "./training-module/forms/course-form-schema.js"
import {
  createEnrollmentFormSchema,
  getCreateEnrollmentDefaults,
} from "./training-module/forms/enrollment-form-schema.js"
import {
  createSessionFormSchema,
  getCreateSessionDefaults,
} from "./training-module/forms/session-form-schema.js"
import {
  createGoalFormSchema,
  getCreateGoalDefaults,
} from "./performance-module/forms/goal-form-schema.js"
import {
  createReviewCycleFormSchema,
  getCreateReviewCycleDefaults,
} from "./performance-module/forms/review-cycle-form-schema.js"
import {
  createReviewTemplateFormSchema,
  getCreateReviewTemplateDefaults,
} from "./performance-module/forms/review-template-form-schema.js"
import {
  createChecklistInstanceFormSchema,
  getCreateChecklistInstanceDefaults,
} from "./onboarding-module/forms/checklist-instance-form-schema.js"
import {
  createFinalSettlementLineFormSchema,
  getCreateFinalSettlementLineDefaults,
} from "./onboarding-module/forms/final-settlement-line-form-schema.js"

const S = "SENTINEL"

const messagesOf = (result: {
  success: boolean
  error?: unknown
}): string[] => {
  if (result.success) return []
  const issues = (result.error as { issues: { message: string }[] }).issues
  return issues.map((i) => i.message)
}

const cases: [string, () => { success: boolean; error?: unknown }][] = [
  [
    "training certification",
    () =>
      createCertificationFormSchema({
        dateFormat: `${S}_DATE`,
        courseOrName: `${S}_COURSE`,
        expiryBeforeIssue: `${S}_EXPIRY`,
        employeeRequired: `${S}_EMPLOYEE`,
      }).safeParse(getCreateCertificationDefaults()),
  ],
  [
    "training course",
    () =>
      createCourseFormSchema({
        codeRequired: `${S}_CODE`,
        nameRequired: `${S}_NAME`,
        monthsWholeNumber: `${S}_MONTHS`,
        monthsOutOfRange: `${S}_RANGE`,
      }).safeParse(getCreateCourseDefaults()),
  ],
  [
    "training enrollment",
    () =>
      createEnrollmentFormSchema({
        employeeRequired: `${S}_EMPLOYEE`,
        sessionRequired: `${S}_SESSION`,
        resultOnlyWhenAttended: `${S}_RESULT`,
      }).safeParse(getCreateEnrollmentDefaults()),
  ],
  [
    "training session",
    () =>
      createSessionFormSchema({
        courseRequired: `${S}_COURSE`,
        dateTimeRequired: `${S}_DATETIME`,
        endAfterStart: `${S}_END`,
      }).safeParse(getCreateSessionDefaults()),
  ],
  [
    "performance goal",
    () =>
      createGoalFormSchema({
        dateFormat: `${S}_DATE`,
        employeeRequired: `${S}_EMPLOYEE`,
        titleRequired: `${S}_TITLE`,
      }).safeParse(getCreateGoalDefaults()),
  ],
  [
    "performance review cycle",
    () =>
      createReviewCycleFormSchema({
        dateFormat: `${S}_DATE`,
        nameRequired: `${S}_NAME`,
      }).safeParse(getCreateReviewCycleDefaults()),
  ],
  [
    "performance review template",
    () =>
      createReviewTemplateFormSchema({
        nameRequired: `${S}_NAME`,
        ratingLabelRequired: `${S}_RATING_LABEL`,
        ratingScaleMaxAboveMin: `${S}_RATING`,
        sectionKeyRequired: `${S}_SECTION_KEY`,
        sectionTitleRequired: `${S}_SECTION_TITLE`,
      }).safeParse(getCreateReviewTemplateDefaults()),
  ],
  [
    "onboarding checklist instance",
    () =>
      createChecklistInstanceFormSchema({
        dateFormat: `${S}_DATE`,
        employeeRequired: `${S}_EMPLOYEE`,
        templateRequired: `${S}_TEMPLATE`,
      }).safeParse(getCreateChecklistInstanceDefaults()),
  ],
  [
    "onboarding final settlement line",
    () =>
      createFinalSettlementLineFormSchema({
        amountIntegerMinorUnits: `${S}_AMOUNT`,
        labelRequired: `${S}_LABEL`,
      }).safeParse(getCreateFinalSettlementLineDefaults()),
  ],
]

describe("an empty submit shows copy only, never a zod default (#1176)", () => {
  for (const [name, run] of cases) {
    it(`${name}: every message on an untouched form comes from the copy`, () => {
      const result = run()
      const messages = messagesOf(result)
      expect(messages.length).toBeGreaterThan(0)
      expect(messages.filter((m) => !m.startsWith(S))).toEqual([])
    })
  }
})
