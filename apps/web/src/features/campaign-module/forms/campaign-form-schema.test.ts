import { describe, expect, it } from "vitest"

import {
  campaignTranslationsAr,
  campaignTranslationsEn,
} from "@avuny/contracts/campaign"

import {
  createCampaignFormSchema,
  getCreateCampaignDefaults,
  getUpdateCampaignDefaults,
  toCreateCampaignInput,
  type CampaignFormValidationStrings,
} from "./campaign-form-schema.js"

/** The locale files are the source of the messages, never literals here. */
const EN: CampaignFormValidationStrings = campaignTranslationsEn.validation
const AR: CampaignFormValidationStrings = campaignTranslationsAr.validation

/**
 * Distinct sentinels: if any message surfaces that is not one of these, it
 * is a zod default (or a leftover literal) leaking through.
 */
const SENTINEL: CampaignFormValidationStrings = {
  invalidId: "SENTINEL_INVALID_ID",
  nameRequired: "SENTINEL_NAME_REQUIRED",
  nameTooLong: "SENTINEL_NAME_TOO_LONG",
  dateFormat: "SENTINEL_DATE_FORMAT",
  costDigits: "SENTINEL_COST_DIGITS",
  currencyCode: "SENTINEL_CURRENCY_CODE",
  endBeforeStart: "SENTINEL_END_BEFORE_START",
  costCurrencyTogether: "SENTINEL_COST_CURRENCY_TOGETHER",
}

const CreateCampaignFormSchema = createCampaignFormSchema(EN)

const OWNER = "11111111-1111-4111-8111-111111111111"

describe("CreateCampaignFormSchema", () => {
  it("accepts a full campaign and keeps every value", () => {
    const parsed = CreateCampaignFormSchema.safeParse({
      ownerId: OWNER,
      name: "Spring launch",
      channel: "EMAIL",
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      costMinor: "500000",
      currencyCode: "usd",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data).toEqual({
        ownerId: OWNER,
        name: "Spring launch",
        channel: "EMAIL",
        startDate: "2026-12-01",
        endDate: "2026-12-31",
        costMinor: "500000",
        currencyCode: "USD",
      })
      expect(toCreateCampaignInput(parsed.data).currencyCode).toBe("USD")
    }
  })

  it("turns blank optional fields into null", () => {
    const parsed = CreateCampaignFormSchema.safeParse({
      ownerId: OWNER,
      name: "Spring launch",
      channel: "OTHER",
      startDate: "",
      endDate: "",
      costMinor: "",
      currencyCode: "",
    })
    expect(parsed.success).toBe(true)
    if (parsed.success) {
      expect(parsed.data.startDate).toBeNull()
      expect(parsed.data.endDate).toBeNull()
      expect(parsed.data.costMinor).toBeNull()
      expect(parsed.data.currencyCode).toBeNull()
    }
  })

  it("rejects cost without currency and currency without cost", () => {
    expect(
      CreateCampaignFormSchema.safeParse({
        ownerId: OWNER,
        name: "Spring launch",
        channel: "EMAIL",
        startDate: "",
        endDate: "",
        costMinor: "500000",
        currencyCode: "",
      }).success
    ).toBe(false)
    expect(
      CreateCampaignFormSchema.safeParse({
        ownerId: OWNER,
        name: "Spring launch",
        channel: "EMAIL",
        startDate: "",
        endDate: "",
        costMinor: "",
        currencyCode: "USD",
      }).success
    ).toBe(false)
  })

  it("rejects an end date before the start date", () => {
    expect(
      CreateCampaignFormSchema.safeParse({
        ownerId: OWNER,
        name: "Spring launch",
        channel: "EMAIL",
        startDate: "2026-12-31",
        endDate: "2026-12-01",
        costMinor: "",
        currencyCode: "",
      }).success
    ).toBe(false)
  })

  it("rejects a negative cost, a bad currency code and a missing owner", () => {
    const base = {
      ownerId: OWNER,
      name: "Spring launch",
      channel: "EMAIL",
      startDate: "",
      endDate: "",
      costMinor: "",
      currencyCode: "",
    }
    expect(
      CreateCampaignFormSchema.safeParse({ ...base, costMinor: "-5" }).success
    ).toBe(false)
    expect(
      CreateCampaignFormSchema.safeParse({
        ...base,
        costMinor: "100",
        currencyCode: "US",
      }).success
    ).toBe(false)
    expect(
      CreateCampaignFormSchema.safeParse({ ...base, ownerId: "" }).success
    ).toBe(false)
  })
})

describe("campaign validation messages (#1176)", () => {
  const base = {
    ownerId: OWNER,
    name: "Spring launch",
    channel: "EMAIL",
    startDate: "",
    endDate: "",
    costMinor: "",
    currencyCode: "",
  }
  const cases: [
    string,
    Record<string, string>,
    keyof CampaignFormValidationStrings,
  ][] = [
    ["missing owner", { ownerId: "" }, "invalidId"],
    ["blank name", { name: "  " }, "nameRequired"],
    ["over-long name", { name: "x".repeat(201) }, "nameTooLong"],
    ["bad start date", { startDate: "01/12/2026" }, "dateFormat"],
    ["bad cost", { costMinor: "-5", currencyCode: "USD" }, "costDigits"],
    ["bad currency", { costMinor: "100", currencyCode: "US" }, "currencyCode"],
    [
      "end before start",
      { startDate: "2026-12-31", endDate: "2026-12-01" },
      "endBeforeStart",
    ],
    ["cost without currency", { costMinor: "100" }, "costCurrencyTogether"],
  ]

  it.each(cases)(
    "%s shows the sentinel, never a zod default",
    (_label, patch, key) => {
      const parsed = createCampaignFormSchema(SENTINEL).safeParse({
        ...base,
        ...patch,
      })
      expect(parsed.success).toBe(false)
      if (!parsed.success) {
        expect(parsed.error.issues.map((issue) => issue.message)).toContain(
          SENTINEL[key]
        )
      }
    }
  )

  it.each(cases)("%s is translated in Arabic", (_label, patch, key) => {
    const parsed = createCampaignFormSchema(AR).safeParse({
      ...base,
      ...patch,
    })
    expect(parsed.success).toBe(false)
    if (!parsed.success) {
      expect(parsed.error.issues.map((issue) => issue.message)).toContain(
        AR[key]
      )
      expect(AR[key]).not.toBe(EN[key])
    }
  })

  // Cross-field refines must name a field: a root error renders nowhere
  // in the form, so its message would never reach the user.
  it.each([
    [
      "end before start",
      { startDate: "2026-12-31", endDate: "2026-12-01" },
      "endBeforeStart",
      "endDate",
    ],
    [
      "cost without currency",
      { costMinor: "100" },
      "costCurrencyTogether",
      "currencyCode",
    ],
  ] as const)(
    "%s attaches to a field, not the root",
    (_label, patch, key, field) => {
      const parsed = createCampaignFormSchema(SENTINEL).safeParse({
        ...base,
        ...patch,
      })
      expect(parsed.success).toBe(false)
      if (!parsed.success) {
        const issue = parsed.error.issues.find(
          (i) => i.message === SENTINEL[key]
        )
        expect(issue?.path).toEqual([field])
      }
    }
  )
})

describe("campaign form defaults", () => {
  it("create defaults to an empty form with the current user as owner", () => {
    expect(getCreateCampaignDefaults(OWNER)).toEqual({
      ownerId: OWNER,
      name: "",
      channel: "EMAIL",
      startDate: "",
      endDate: "",
      costMinor: "",
      currencyCode: "",
    })
  })

  it("update defaults come from the campaign, nulls as blanks", () => {
    expect(
      getUpdateCampaignDefaults({
        id: "campaign-1",
        orgId: "org-1",
        name: "Spring launch",
        channel: "EVENT",
        status: "DRAFT",
        startDate: "2026-12-01",
        endDate: null,
        costMinor: "500000",
        currencyCode: "USD",
        ownerId: OWNER,
        recipientCount: 0,
        attributedLeadCount: 0,
        createdAt: "2026-12-01T00:00:00.000Z",
        updatedAt: "2026-12-01T00:00:00.000Z",
        deletedAt: null,
      })
    ).toEqual({
      ownerId: OWNER,
      name: "Spring launch",
      channel: "EVENT",
      startDate: "2026-12-01",
      endDate: "",
      costMinor: "500000",
      currencyCode: "USD",
    })
  })
})
