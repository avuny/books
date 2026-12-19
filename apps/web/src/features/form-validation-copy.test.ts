/**
 * #1176: every form validation message a user can see comes from the module's
 * locale files, not from a literal in the schema.
 *
 * Each schema factory takes already-translated strings, so these tests hand it
 * a sentinel and assert the sentinel is what surfaces. A schema that grows a
 * new English literal of its own fails the guard in
 * `form-validation-literals.test.ts`; a schema that stops routing a message
 * through its copy fails here.
 */
import trainingEn from "../../../../packages/contracts/src/training/locales/en.json?raw"
import trainingAr from "../../../../packages/contracts/src/training/locales/ar.json?raw"
import performanceEn from "../../../../packages/contracts/src/performance/locales/en.json?raw"
import performanceAr from "../../../../packages/contracts/src/performance/locales/ar.json?raw"
import onboardingEn from "../../../../packages/contracts/src/onboarding/locales/en.json?raw"
import onboardingAr from "../../../../packages/contracts/src/onboarding/locales/ar.json?raw"
import campaignEn from "../../../../packages/contracts/src/campaign/locales/en.json?raw"
import campaignAr from "../../../../packages/contracts/src/campaign/locales/ar.json?raw"
import employeeEn from "../../../../packages/contracts/src/employee/locales/en.json?raw"
import employeeAr from "../../../../packages/contracts/src/employee/locales/ar.json?raw"
import recruitmentEn from "../../../../packages/contracts/src/recruitment/locales/en.json?raw"
import recruitmentAr from "../../../../packages/contracts/src/recruitment/locales/ar.json?raw"
import assemblyCostTypeEn from "../../../../packages/contracts/src/assembly-cost-type/locales/en.json?raw"
import assemblyCostTypeAr from "../../../../packages/contracts/src/assembly-cost-type/locales/ar.json?raw"
import itemCategoryEn from "../../../../packages/contracts/src/item-category/locales/en.json?raw"
import itemCategoryAr from "../../../../packages/contracts/src/item-category/locales/ar.json?raw"
import unitCollectionEn from "../../../../packages/contracts/src/unit-collection/locales/en.json?raw"
import unitCollectionAr from "../../../../packages/contracts/src/unit-collection/locales/ar.json?raw"

import { describe, expect, it } from "vitest"

import { createCertificationFormSchema } from "./training-module/forms/certification-form-schema.js"
import { createCourseFormSchema } from "./training-module/forms/course-form-schema.js"
import { createUpdateEnrollmentFormSchema } from "./training-module/forms/enrollment-form-schema.js"
import { createSessionFormSchema } from "./training-module/forms/session-form-schema.js"
import { createGoalFormSchema } from "./performance-module/forms/goal-form-schema.js"
import { createReviewCycleFormSchema } from "./performance-module/forms/review-cycle-form-schema.js"
import { createReviewTemplateFormSchema } from "./performance-module/forms/review-template-form-schema.js"
import { createChecklistInstanceFormSchema } from "./onboarding-module/forms/checklist-instance-form-schema.js"
import { createFinalSettlementLineFormSchema } from "./onboarding-module/forms/final-settlement-line-form-schema.js"
import { createOpportunityFormSchema } from "./opportunity-module/forms/opportunity-form-schema.js"
import { createAdjustLeaveBalanceFormSchema } from "./leave-module/forms/adjust-leave-balance-form-schema.js"
import {
  createEmployeeFormSchema,
  getCreateEmployeeDefaults,
} from "./employee-module/forms/employee-form-schema.js"
import { createApplicantFormSchema } from "./recruitment-module/forms/applicant-form-schema.js"
import {
  createChecklistTemplateFormSchema,
  getCreateChecklistTemplateDefaults,
} from "./onboarding-module/forms/checklist-template-form-schema.js"
import {
  createAssemblyCostTypeFormSchema,
  getCreateAssemblyCostTypeDefaults,
} from "./assembly-cost-type-module/forms/assembly-cost-type-form-schema.js"
import {
  createItemCategoryFormSchema,
  getCreateItemCategoryDefaults,
} from "./item-category-module/forms/item-category-form-schema.js"
import {
  createUnitCollectionFormSchema,
  getCreateUnitCollectionDefaults,
} from "./unit-collection-module/forms/unit-collection-form-schema.js"

const EMPLOYEE = "11111111-1111-4111-8111-111111111111"
const COURSE = "22222222-2222-4222-8222-222222222222"
const TEMPLATE = "33333333-3333-4333-8333-333333333333"

const messagesOf = (result: {
  success: boolean
  error?: unknown
}): string[] => {
  if (result.success) return []
  const issues = (result.error as { issues: { message: string }[] }).issues
  return issues.map((i) => i.message)
}

describe("training form validation comes from the copy (#1176)", () => {
  const validation = {
    dateFormat: "SENTINEL_DATE",
    courseOrName: "SENTINEL_COURSE",
    expiryBeforeIssue: "SENTINEL_EXPIRY",
    employeeRequired: "SENTINEL_EMPLOYEE",
  }
  const schema = createCertificationFormSchema(validation)

  it("pins the date format message", () => {
    const out = schema.safeParse({
      employeeId: EMPLOYEE,
      courseId: COURSE,
      issuedOn: "not-a-date",
      expiresOn: "",
    })
    expect(messagesOf(out)).toContain("SENTINEL_DATE")
  })

  it("pins the course-or-name message", () => {
    const out = schema.safeParse({
      employeeId: EMPLOYEE,
      courseId: "",
      nameEn: null,
      nameAr: null,
      issuedOn: "2026-01-01",
      expiresOn: "",
    })
    expect(messagesOf(out)).toContain("SENTINEL_COURSE")
  })

  it("pins the expiry message", () => {
    const out = schema.safeParse({
      employeeId: EMPLOYEE,
      courseId: COURSE,
      issuedOn: "2026-02-01",
      expiresOn: "2026-01-01",
    })
    expect(messagesOf(out)).toContain("SENTINEL_EXPIRY")
  })

  it("pins the course month messages", () => {
    const course = createCourseFormSchema({
      codeRequired: "SENTINEL_CODE",
      nameRequired: "SENTINEL_NAME",
      monthsWholeNumber: "SENTINEL_MONTHS_INT",
      monthsOutOfRange: "SENTINEL_MONTHS_RANGE",
    })
    const base = {
      code: "C-1",
      nameEn: "Course",
      nameAr: "دورة",
      durationMinutes: 60,
    }
    expect(
      messagesOf(course.safeParse({ ...base, validityMonths: "abc" }))
    ).toContain("SENTINEL_MONTHS_INT")
    expect(
      messagesOf(course.safeParse({ ...base, validityMonths: "9999" }))
    ).toContain("SENTINEL_MONTHS_RANGE")
  })

  it("pins the enrollment result message", () => {
    const enrollment = createUpdateEnrollmentFormSchema({
      employeeRequired: "SENTINEL_EMPLOYEE",
      sessionRequired: "SENTINEL_SESSION",
      resultOnlyWhenAttended: "SENTINEL_RESULT",
    })
    const out = enrollment.safeParse({ status: "ENROLLED", result: "PASSED" })
    expect(messagesOf(out)).toContain("SENTINEL_RESULT")
  })

  it("pins the session messages", () => {
    const session = createSessionFormSchema({
      courseRequired: "SENTINEL_COURSE_ID",
      dateTimeRequired: "SENTINEL_DATETIME",
      endAfterStart: "SENTINEL_END",
    })
    const base = {
      courseId: COURSE,
      capacity: 10,
      startsAt: "2026-01-01T09:00",
      endsAt: "2026-01-01T10:00",
    }
    expect(messagesOf(session.safeParse({ ...base, startsAt: "" }))).toContain(
      "SENTINEL_DATETIME"
    )
    expect(
      messagesOf(session.safeParse({ ...base, endsAt: "2026-01-01T08:00" }))
    ).toContain("SENTINEL_END")
  })
})

describe("performance form validation comes from the copy (#1176)", () => {
  it("pins the goal date message", () => {
    const goal = createGoalFormSchema({
      dateFormat: "SENTINEL_DATE",
      employeeRequired: "SENTINEL_EMPLOYEE",
      titleRequired: "SENTINEL_TITLE",
    })
    const out = goal.safeParse({
      cycleId: "",
      employeeId: EMPLOYEE,
      title: "Ship it",
      weightBps: 100,
      progress: 0,
      dueDate: "nope",
    })
    expect(messagesOf(out)).toContain("SENTINEL_DATE")
  })

  it("pins the review-cycle date message", () => {
    const cycle = createReviewCycleFormSchema({
      dateFormat: "SENTINEL_DATE",
      nameRequired: "SENTINEL_NAME",
    })
    const out = cycle.safeParse({
      name: "2026 H1",
      periodStart: "nope",
      periodEnd: "2026-06-30",
    })
    expect(messagesOf(out)).toContain("SENTINEL_DATE")
  })

  it("pins the rating-scale message", () => {
    const template = createReviewTemplateFormSchema({
      nameRequired: "SENTINEL_NAME",
      ratingLabelRequired: "SENTINEL_RATING_LABEL",
      ratingScaleMaxAboveMin: "SENTINEL_RATING",
      sectionKeyRequired: "SENTINEL_SECTION_KEY",
      sectionTitleRequired: "SENTINEL_SECTION_TITLE",
    })
    const out = template.safeParse({
      name: "Default",
      sections: [{ key: "goals", title: "Goals", sortOrder: 0 }],
      ratingScale: { min: 5, max: 1, labels: [{ value: 1, label: "Low" }] },
    })
    expect(messagesOf(out)).toContain("SENTINEL_RATING")
  })
})

describe("onboarding form validation comes from the copy (#1176)", () => {
  it("pins the checklist-instance date message", () => {
    const instance = createChecklistInstanceFormSchema({
      dateFormat: "SENTINEL_DATE",
      employeeRequired: "SENTINEL_EMPLOYEE",
      templateRequired: "SENTINEL_TEMPLATE",
    })
    const out = instance.safeParse({
      templateId: TEMPLATE,
      employeeId: EMPLOYEE,
      startDate: "nope",
    })
    expect(messagesOf(out)).toContain("SENTINEL_DATE")
  })

  it("pins the final-settlement amount message", () => {
    const line = createFinalSettlementLineFormSchema({
      amountIntegerMinorUnits: "SENTINEL_AMOUNT",
      labelRequired: "SENTINEL_LABEL",
    })
    const out = line.safeParse({
      kind: "OTHER_EARNING",
      label: "Bonus",
      amountMinor: "12.5",
    })
    expect(messagesOf(out)).toContain("SENTINEL_AMOUNT")
  })
})

describe("the locale files carry the copy both forms use (#1176)", () => {
  const RAW: Record<string, { en: string; ar: string }> = {
    training: { en: trainingEn, ar: trainingAr },
    performance: { en: performanceEn, ar: performanceAr },
    onboarding: { en: onboardingEn, ar: onboardingAr },
    employee: { en: employeeEn, ar: employeeAr },
    recruitment: { en: recruitmentEn, ar: recruitmentAr },
    "assembly-cost-type": { en: assemblyCostTypeEn, ar: assemblyCostTypeAr },
    "item-category": { en: itemCategoryEn, ar: itemCategoryAr },
    "unit-collection": { en: unitCollectionEn, ar: unitCollectionAr },
  }
  const locale = (module: string, language: "en" | "ar") =>
    JSON.parse(RAW[module][language]) as { validation?: Record<string, string> }

  const expected: Record<string, string[]> = {
    training: [
      "codeRequired",
      "courseOrName",
      "courseRequired",
      "dateFormat",
      "dateTimeRequired",
      "employeeRequired",
      "endAfterStart",
      "expiryBeforeIssue",
      "monthsOutOfRange",
      "monthsWholeNumber",
      "nameRequired",
      "resultOnlyWhenAttended",
      "sessionRequired",
    ],
    performance: [
      "dateFormat",
      "employeeRequired",
      "nameRequired",
      "ratingLabelRequired",
      "ratingScaleMaxAboveMin",
      "sectionKeyRequired",
      "sectionTitleRequired",
      "titleRequired",
    ],
    onboarding: [
      "amountIntegerMinorUnits",
      "dateFormat",
      "employeeRequired",
      "labelRequired",
      "nameRequired",
      "templateRequired",
    ],
    employee: [
      "dateFormat",
      "firstNameRequired",
      "idFormat",
      "lastNameRequired",
    ],
    recruitment: ["emailInvalid", "fullNameRequired"],
    "assembly-cost-type": ["nameRequired"],
    "item-category": ["nameRequired"],
    "unit-collection": ["baseUnitRequired", "tooManyUnits"],
  }

  for (const [module, keys] of Object.entries(expected)) {
    it(`${module}: every validation key exists in en and ar, and ar is Arabic`, () => {
      const en = locale(module, "en").validation ?? {}
      const ar = locale(module, "ar").validation ?? {}
      for (const key of keys) {
        expect(en[key], `${module}.en.${key}`).toBeTruthy()
        expect(ar[key], `${module}.ar.${key}`).toBeTruthy()
        expect(ar[key], `${module}.ar.${key} is Arabic`).toMatch(
          /[\u0600-\u06FF]/
        )
      }
    })
  }
})

describe("the #1788 conversions take their messages from the copy", () => {
  // Same shape as the blocks above: a sentinel per key, and the schema has to
  // hand it back. Each of these six answered an untouched submit with zod's
  // own English before the conversion.
  const employee = createEmployeeFormSchema({
    dateFormat: "S_EMP_DATE",
    firstNameRequired: "S_EMP_FIRST",
    idFormat: "S_EMP_ID",
    lastNameRequired: "S_EMP_LAST",
  })
  const applicant = createApplicantFormSchema({
    emailInvalid: "S_APP_EMAIL",
    fullNameRequired: "S_APP_NAME",
  })
  const template = createChecklistTemplateFormSchema({
    nameRequired: "S_TPL_NAME",
  })
  const assembly = createAssemblyCostTypeFormSchema({
    nameRequired: "S_ASM_NAME",
  })
  const category = createItemCategoryFormSchema({
    nameRequired: "S_CAT_NAME",
  })
  const collection = createUnitCollectionFormSchema({
    baseUnitRequired: "S_UNIT_BASE",
    tooManyUnits: "S_UNIT_MANY",
  })

  it("employee: four name bounds, the date and the id", () => {
    expect(
      messagesOf(employee.safeParse(getCreateEmployeeDefaults())).sort()
    ).toEqual([
      "S_EMP_DATE",
      "S_EMP_FIRST",
      "S_EMP_FIRST",
      "S_EMP_LAST",
      "S_EMP_LAST",
    ])
  })

  it("applicant: the full name and the email shape", () => {
    expect(
      messagesOf(applicant.safeParse({ fullName: "", email: "nope" })).sort()
    ).toEqual(["S_APP_EMAIL", "S_APP_NAME"])
  })

  it("checklist template: both names", () => {
    expect(
      messagesOf(
        template.safeParse(getCreateChecklistTemplateDefaults())
      ).sort()
    ).toEqual(["S_TPL_NAME", "S_TPL_NAME"])
  })

  it("assembly cost type: the name", () => {
    expect(
      messagesOf(assembly.safeParse(getCreateAssemblyCostTypeDefaults()))
    ).toEqual(["S_ASM_NAME"])
  })

  it("item category: the name", () => {
    expect(
      messagesOf(category.safeParse(getCreateItemCategoryDefaults()))
    ).toEqual(["S_CAT_NAME"])
  })

  it("unit collection: the base unit", () => {
    expect(
      messagesOf(collection.safeParse(getCreateUnitCollectionDefaults()))
    ).toEqual(["S_UNIT_BASE"])
  })
})

describe("the mapper guards stay unreachable after validation (#1176)", () => {
  // Both mappers throw a machine code if their parse fails. Validation rejects
  // the same inputs first, so the code cannot surface as text; these tests pin
  // that ordering, so loosening either schema fails here rather than in the UI.
  it("opportunity rejects an unparseable amount before the mapper runs", () => {
    const schema = createOpportunityFormSchema({
      invalidId: "SENTINEL_ID",
      titleRequired: "SENTINEL_TITLE",
      titleTooLong: "SENTINEL_TITLE_LONG",
      currencyCodeTooShort: "SENTINEL_CC_SHORT",
      currencyCodeTooLong: "SENTINEL_CC_LONG",
      currencyCodeFormat: "SENTINEL_CC_FORMAT",
      expectedCloseDateFormat: "SENTINEL_DATE",
      invalidDate: "SENTINEL_INVALID_DATE",
      amountInvalid: "SENTINEL_AMOUNT",
      lostReasonRequired: "SENTINEL_LOST_REASON",
      lostReasonTooLong: "SENTINEL_LOST_REASON_LONG",
      stageInvalid: "SENTINEL_STAGE",
    })
    const out = schema.safeParse({
      leadId: "11111111-1111-4111-8111-111111111111",
      ownerId: "11111111-1111-4111-8111-111111111111",
      title: "Deal",
      amount: "not-money",
      currencyCode: "USD",
      expectedCloseDate: "",
    })
    expect(messagesOf(out)).toContain("SENTINEL_AMOUNT")
  })

  it("leave rejects unparseable adjustment days before the mapper runs", () => {
    const schema = createAdjustLeaveBalanceFormSchema({
      adjustmentDaysInvalid: "SENTINEL_DAYS",
      adjustmentZero: "SENTINEL_ZERO",
      codeFormat: "SENTINEL_CODE_FORMAT",
      codeRequired: "SENTINEL_CODE",
      codeTooLong: "SENTINEL_CODE_LONG",
      endDateBeforeStartDate: "SENTINEL_END_BEFORE_START",
      halfDaySingleDayOnly: "SENTINEL_HALF_DAY",
      invalidDate: "SENTINEL_DATE",
      invalidId: "SENTINEL_ID",
      maxConsecutiveDaysWholeNumber: "SENTINEL_CONSECUTIVE",
      nameRequired: "SENTINEL_NAME",
      nameTooLong: "SENTINEL_NAME_LONG",
      reasonRequired: "SENTINEL_REASON",
      reasonTooLong: "SENTINEL_REASON_LONG",
      rejectReasonRequired: "SENTINEL_REJECT_REASON",
      singleDayTwoHalfDays: "SENTINEL_TWO_HALVES",
    })
    const out = schema.safeParse({
      halfUnitsText: "not-days",
      reason: "correction",
      effectiveDate: "2026-01-01",
    })
    expect(messagesOf(out)).toContain("SENTINEL_DAYS")
  })
})

/**
 * #1782: these fields are native `<input type="date">`, so the browser draws the
 * placeholder in its own locale (`mm/dd/yyyy` under en-US) and the element's
 * value is always ISO - a message telling the user to type `YYYY-MM-DD` names
 * something the widget neither shows nor lets them type. The message now names
 * no format at all; the wire value is still ISO, which the second test pins.
 */
describe("date fields name no format the widget cannot show (#1782)", () => {
  const locales: Record<string, { en: string; ar: string }> = {
    campaign: { en: campaignEn, ar: campaignAr },
    onboarding: { en: onboardingEn, ar: onboardingAr },
    performance: { en: performanceEn, ar: performanceAr },
    training: { en: trainingEn, ar: trainingAr },
  }

  const dateMessage = (raw: string): string =>
    (JSON.parse(raw) as { validation: { dateFormat: string } }).validation
      .dateFormat

  for (const [module, copy] of Object.entries(locales)) {
    it(`${module}: neither locale names a date format`, () => {
      for (const locale of ["en", "ar"] as const) {
        const message = dateMessage(copy[locale])
        expect(
          message.length,
          `${module}.${locale} is not empty`
        ).toBeGreaterThan(0)
        // A format token here is the defect: the field cannot show or accept it.
        expect(message, `${module}.${locale} names no format`).not.toMatch(
          /YYYY|MM\/DD|mm\/dd|dd\/mm/
        )
      }
    })
  }

  it("the certification form still takes ISO and still refuses a slash date", () => {
    const dateFormat = dateMessage(trainingEn)
    const schema = createCertificationFormSchema({
      dateFormat,
      courseOrName: "SENTINEL_COURSE",
      expiryBeforeIssue: "SENTINEL_EXPIRY",
      employeeRequired: "SENTINEL_EMPLOYEE",
    })
    const refused = schema.safeParse({
      employeeId: EMPLOYEE,
      courseId: COURSE,
      issuedOn: "01/12/2026",
      expiresOn: "",
    })
    expect(messagesOf(refused)).toEqual([dateFormat])
    const accepted = schema.safeParse({
      employeeId: EMPLOYEE,
      courseId: COURSE,
      issuedOn: "2026-12-01",
      expiresOn: "",
    })
    expect(accepted.success).toBe(true)
  })
})
