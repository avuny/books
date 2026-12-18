import { describe, expect, it } from "vitest"

import {
  selfServiceTranslationsAr,
  selfServiceTranslationsEn,
} from "@avuny/contracts/self-service"

import type { SelfServiceFormValidationStrings } from "./self-service-form-validation"
import { createSelfServiceLeaveRequestFormSchema } from "./self-service-leave-request-form-schema"

/** The locale files are the source of the messages, never literals here. */
const EN: SelfServiceFormValidationStrings =
  selfServiceTranslationsEn.validation
const AR: SelfServiceFormValidationStrings =
  selfServiceTranslationsAr.validation

/**
 * Distinct sentinels: if any message surfaces that is not one of these, it
 * is a zod default (or a leftover literal) leaking through.
 */
const SENTINEL = Object.fromEntries(
  (Object.keys(EN) as (keyof SelfServiceFormValidationStrings)[]).map((key) => [
    key,
    `SENTINEL_${key}`,
  ])
) as SelfServiceFormValidationStrings

const TYPE_ID = "11111111-1111-4111-8111-111111111111"

const base = {
  leaveTypeId: TYPE_ID,
  startDate: "2026-12-07",
  endDate: "2026-12-08",
  startHalfDay: "full",
  endHalfDay: "full",
  reason: "Family trip",
}

type Case = [
  string,
  Record<string, string>,
  keyof SelfServiceFormValidationStrings,
  string?,
]

const cases: Case[] = [
  ["missing leave type", { ...base, leaveTypeId: "" }, "invalidId"],
  ["blank start date", { ...base, startDate: "" }, "invalidDate"],
  ["blank reason", { ...base, reason: "  " }, "reasonRequired"],
  ["over-long reason", { ...base, reason: "x".repeat(501) }, "reasonTooLong"],
  [
    "end before start",
    { ...base, endDate: "2026-12-06" },
    "endDateBeforeStartDate",
    "endDate",
  ],
  [
    "half day on multi-day",
    { ...base, startHalfDay: "half" },
    "halfDaySingleDayOnly",
    "startHalfDay",
  ],
  [
    "two half days on one day",
    {
      ...base,
      endDate: "2026-12-07",
      startHalfDay: "half",
      endHalfDay: "half",
    },
    "singleDayTwoHalfDays",
    "endHalfDay",
  ],
]

describe("self-service validation messages (#1176)", () => {
  it("en and ar validation keys are identical and every Arabic value differs", () => {
    expect(Object.keys(AR).sort()).toEqual(Object.keys(EN).sort())
    for (const key of Object.keys(
      EN
    ) as (keyof SelfServiceFormValidationStrings)[]) {
      expect(AR[key]).not.toBe(EN[key])
      expect(AR[key].length).toBeGreaterThan(0)
    }
  })

  it.each(cases)(
    "%s shows the sentinel, never a zod default",
    (_label, value, key, path) => {
      const parsed =
        createSelfServiceLeaveRequestFormSchema(SENTINEL).safeParse(value)
      expect(parsed.success).toBe(false)
      const issues = parsed.error?.issues ?? []
      expect(issues.map((issue) => issue.message)).toContain(SENTINEL[key])
      if (path) {
        const issue = issues.find((i) => i.message === SENTINEL[key])
        expect(issue?.path).toEqual([path])
      }
    }
  )

  it.each(cases)("%s is translated in Arabic", (_label, value, key) => {
    const parsed = createSelfServiceLeaveRequestFormSchema(AR).safeParse(value)
    expect(parsed.success).toBe(false)
    expect(
      (parsed.error?.issues ?? []).map((issue) => issue.message)
    ).toContain(AR[key])
  })
})
