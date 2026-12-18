import { describe, expect, it } from "vitest"

import {
  opportunityTranslationsAr,
  opportunityTranslationsEn,
} from "@avuny/contracts/opportunity"

import { createAdvanceOpportunityFormSchema } from "./advance-opportunity-form-schema"
import { createLoseOpportunityFormSchema } from "./lose-opportunity-form-schema"
import { createOpportunityFormSchema } from "./opportunity-form-schema"
import type { OpportunityFormValidationStrings } from "./opportunity-form-validation"

/** The locale files are the source of the messages, never literals here. */
const EN: OpportunityFormValidationStrings =
  opportunityTranslationsEn.validation
const AR: OpportunityFormValidationStrings =
  opportunityTranslationsAr.validation

/**
 * Distinct sentinels: if any message surfaces that is not one of these, it
 * is a zod default (or a leftover literal) leaking through.
 */
const SENTINEL = Object.fromEntries(
  (Object.keys(EN) as (keyof OpportunityFormValidationStrings)[]).map((key) => [
    key,
    `SENTINEL_${key}`,
  ])
) as OpportunityFormValidationStrings

const LEAD_ID = "11111111-1111-4111-8111-111111111111"
const OWNER_ID = "22222222-2222-4222-8222-222222222222"

type Case = [
  string,
  (validation: OpportunityFormValidationStrings) => {
    safeParse: (value: unknown) => {
      success: boolean
      error?: { issues: { message: string; path: PropertyKey[] }[] }
    }
  },
  Record<string, string>,
  keyof OpportunityFormValidationStrings,
  string?,
]

const dealBase = {
  leadId: LEAD_ID,
  ownerId: OWNER_ID,
  title: "Acme Corp — annual plan",
  amount: "125.50",
  currencyCode: "EGP",
  expectedCloseDate: "2026-12-31",
}

const cases: Case[] = [
  [
    "deal: missing lead",
    createOpportunityFormSchema,
    { ...dealBase, leadId: "" },
    "invalidId",
    "leadId",
  ],
  [
    "deal: missing owner",
    createOpportunityFormSchema,
    { ...dealBase, ownerId: "" },
    "invalidId",
    "ownerId",
  ],
  [
    "deal: blank title",
    createOpportunityFormSchema,
    { ...dealBase, title: "  " },
    "titleRequired",
  ],
  [
    "deal: over-long title",
    createOpportunityFormSchema,
    { ...dealBase, title: "x".repeat(151) },
    "titleTooLong",
  ],
  [
    "deal: non-numeric amount",
    createOpportunityFormSchema,
    { ...dealBase, amount: "abc" },
    "amountInvalid",
    "amount",
  ],
  [
    "deal: short currency code",
    createOpportunityFormSchema,
    { ...dealBase, currencyCode: "EG" },
    "currencyCodeTooShort",
  ],
  [
    "deal: long currency code",
    createOpportunityFormSchema,
    { ...dealBase, currencyCode: "EGP1" },
    "currencyCodeTooLong",
  ],
  [
    "deal: currency code with a digit",
    createOpportunityFormSchema,
    { ...dealBase, currencyCode: "EG1" },
    "currencyCodeFormat",
  ],
  [
    "deal: malformed expected close date",
    createOpportunityFormSchema,
    { ...dealBase, expectedCloseDate: "31-12-2026" },
    "expectedCloseDateFormat",
    "expectedCloseDate",
  ],
  [
    "deal: non-existent calendar date",
    createOpportunityFormSchema,
    { ...dealBase, expectedCloseDate: "2026-02-30" },
    "invalidDate",
    "expectedCloseDate",
  ],
  [
    "lose: blank reason",
    createLoseOpportunityFormSchema,
    { reason: "  " },
    "lostReasonRequired",
    "reason",
  ],
  [
    "lose: over-long reason",
    createLoseOpportunityFormSchema,
    { reason: "x".repeat(501) },
    "lostReasonTooLong",
  ],
  [
    "advance: terminal stage",
    createAdvanceOpportunityFormSchema,
    { stage: "WON" },
    "stageInvalid",
    "stage",
  ],
]

describe("opportunity validation messages (#1176)", () => {
  it("en and ar validation keys are identical and every Arabic value differs", () => {
    expect(Object.keys(AR).sort()).toEqual(Object.keys(EN).sort())
    for (const key of Object.keys(
      EN
    ) as (keyof OpportunityFormValidationStrings)[]) {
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
      // Every issue is a sentinel: no default or literal leaks alongside.
      for (const issue of issues) {
        expect(Object.values(SENTINEL)).toContain(issue.message)
      }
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
