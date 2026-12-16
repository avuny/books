import { describe, expect, it } from "vitest"

import {
  leaveTranslationsAr,
  leaveTranslationsEn,
} from "@avuny/contracts/leave"

import { createAdjustLeaveBalanceFormSchema } from "./adjust-leave-balance-form-schema"
import type { LeaveFormValidationStrings } from "./leave-form-validation"
import { createLeaveRequestFormSchema } from "./leave-request-form-schema"
import { createLeaveTypeFormSchema } from "./leave-type-form-schema"
import { createRejectLeaveRequestFormSchema } from "./reject-leave-request-form-schema"

/** The locale files are the source of the messages, never literals here. */
const EN: LeaveFormValidationStrings = leaveTranslationsEn.validation
const AR: LeaveFormValidationStrings = leaveTranslationsAr.validation

/**
 * Distinct sentinels: if any message surfaces that is not one of these, it
 * is a zod default (or a leftover literal) leaking through.
 */
const SENTINEL = Object.fromEntries(
  (Object.keys(EN) as (keyof LeaveFormValidationStrings)[]).map((key) => [
    key,
    `SENTINEL_${key}`,
  ])
) as LeaveFormValidationStrings

const TYPE_ID = "11111111-1111-4111-8111-111111111111"
const EMPLOYEE_ID = "22222222-2222-4222-8222-222222222222"

type Case = [
  string,
  (validation: LeaveFormValidationStrings) => {
    safeParse: (value: unknown) => {
      success: boolean
      error?: { issues: { message: string; path: PropertyKey[] }[] }
    }
  },
  Record<string, string>,
  keyof LeaveFormValidationStrings,
  string?,
]

const requestBase = {
  leaveTypeId: TYPE_ID,
  employeeId: EMPLOYEE_ID,
  startDate: "2026-12-07",
  endDate: "2026-12-08",
  startHalfDay: "full",
  endHalfDay: "full",
  reason: "Family trip",
}
const typeBase = {
  code: "ANNUAL",
  nameEn: "Annual leave",
  nameAr: "Annual leave",
  paid: "paid",
  requiresAttachment: "not-required",
  carryOverMode: "NONE",
  maxConsecutiveDays: "",
}
const adjustBase = {
  halfUnitsText: "2",
  reason: "Correction",
  effectiveDate: "2026-12-07",
}

const cases: Case[] = [
  [
    "request: missing employee",
    createLeaveRequestFormSchema,
    { ...requestBase, employeeId: "" },
    "invalidId",
  ],
  [
    "request: blank start date",
    createLeaveRequestFormSchema,
    { ...requestBase, startDate: "" },
    "invalidDate",
  ],
  [
    "request: blank reason",
    createLeaveRequestFormSchema,
    { ...requestBase, reason: "  " },
    "reasonRequired",
  ],
  [
    "request: over-long reason",
    createLeaveRequestFormSchema,
    { ...requestBase, reason: "x".repeat(501) },
    "reasonTooLong",
  ],
  [
    "request: end before start",
    createLeaveRequestFormSchema,
    { ...requestBase, endDate: "2026-12-06" },
    "endDateBeforeStartDate",
    "endDate",
  ],
  [
    "request: half day on multi-day",
    createLeaveRequestFormSchema,
    { ...requestBase, startHalfDay: "half" },
    "halfDaySingleDayOnly",
    "startHalfDay",
  ],
  [
    "request: two half days on one day",
    createLeaveRequestFormSchema,
    {
      ...requestBase,
      endDate: "2026-12-07",
      startHalfDay: "half",
      endHalfDay: "half",
    },
    "singleDayTwoHalfDays",
    "endHalfDay",
  ],
  [
    "type: blank code",
    createLeaveTypeFormSchema,
    { ...typeBase, code: "" },
    "codeRequired",
  ],
  [
    "type: over-long code",
    createLeaveTypeFormSchema,
    { ...typeBase, code: "A".repeat(33) },
    "codeTooLong",
  ],
  [
    "type: lowercase code",
    createLeaveTypeFormSchema,
    { ...typeBase, code: "annual" },
    "codeFormat",
  ],
  [
    "type: blank name",
    createLeaveTypeFormSchema,
    { ...typeBase, nameEn: "  " },
    "nameRequired",
  ],
  [
    "type: over-long name",
    createLeaveTypeFormSchema,
    { ...typeBase, nameAr: "x".repeat(151) },
    "nameTooLong",
  ],
  [
    "type: fractional max days",
    createLeaveTypeFormSchema,
    { ...typeBase, maxConsecutiveDays: "1.5" },
    "maxConsecutiveDaysWholeNumber",
  ],
  [
    "adjust: quarter days",
    createAdjustLeaveBalanceFormSchema,
    { ...adjustBase, halfUnitsText: "1.25" },
    "adjustmentDaysInvalid",
  ],
  [
    "adjust: zero days",
    createAdjustLeaveBalanceFormSchema,
    { ...adjustBase, halfUnitsText: "0" },
    "adjustmentZero",
  ],
  [
    "adjust: blank reason",
    createAdjustLeaveBalanceFormSchema,
    { ...adjustBase, reason: "" },
    "reasonRequired",
  ],
  [
    "adjust: over-long reason",
    createAdjustLeaveBalanceFormSchema,
    { ...adjustBase, reason: "x".repeat(501) },
    "reasonTooLong",
  ],
  [
    "adjust: blank effective date",
    createAdjustLeaveBalanceFormSchema,
    { ...adjustBase, effectiveDate: "" },
    "invalidDate",
  ],
  [
    "reject: blank reason",
    createRejectLeaveRequestFormSchema,
    { reason: "  " },
    "rejectReasonRequired",
  ],
]

describe("leave validation messages (#1176)", () => {
  it("en and ar validation keys are identical and every Arabic value differs", () => {
    expect(Object.keys(AR).sort()).toEqual(Object.keys(EN).sort())
    for (const key of Object.keys(EN) as (keyof LeaveFormValidationStrings)[]) {
      expect(AR[key]).not.toBe(EN[key])
      expect(AR[key].length).toBeGreaterThan(0)
    }
  })

  it.each(cases)(
    "%s shows the sentinel, never a zod default",
    (_label, factory, value, key, path) => {
      const parsed = factory(SENTINEL).safeParse(value)
      expect(parsed.success).toBe(false)
      const issues = parsed.error?.issues ?? []
      expect(issues.map((issue) => issue.message)).toContain(SENTINEL[key])
      if (path) {
        const issue = issues.find((i) => i.message === SENTINEL[key])
        expect(issue?.path).toEqual([path])
      }
    }
  )

  it.each(cases)(
    "%s is translated in Arabic",
    (_label, factory, value, key) => {
      const parsed = factory(AR).safeParse(value)
      expect(parsed.success).toBe(false)
      expect(
        (parsed.error?.issues ?? []).map((issue) => issue.message)
      ).toContain(AR[key])
    }
  )
})
