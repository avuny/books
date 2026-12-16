import { describe, expect, it } from "vitest"

import type { OpportunityDto } from "../types.js"
import { opportunityTranslationsEn } from "@avuny/contracts/opportunity"

import {
  createOpportunityFormSchema,
  getCreateOpportunityDefaults,
  getUpdateOpportunityDefaults,
  toCreateOpportunityInput,
  toUpdateOpportunityInput,
  type OpportunityFormInput,
} from "./opportunity-form-schema.js"

const LEAD_ID = "11111111-1111-4111-8111-111111111111"
const OWNER_ID = "22222222-2222-4222-8222-222222222222"

const VALID_INPUT: OpportunityFormInput = {
  leadId: LEAD_ID,
  ownerId: OWNER_ID,
  title: "Acme Corp — annual plan",
  amount: "125.50",
  currencyCode: "EGP",
  expectedCloseDate: "2026-12-31",
}

function opportunityFixture(): OpportunityDto {
  return {
    id: "33333333-3333-4333-8333-333333333333",
    orgId: "44444444-4444-4444-8444-444444444444",
    leadId: LEAD_ID,
    partyId: null,
    ownerId: OWNER_ID,
    title: "Acme Corp — annual plan",
    amountMinor: "12550",
    currencyCode: "EGP",
    stage: "PROSPECTING",
    expectedCloseDate: "2026-12-31",
    lostReason: null,
    wonAt: null,
    lostAt: null,
    createdAt: "2026-11-30T00:00:00.000Z",
    updatedAt: "2026-11-30T00:00:00.000Z",
    deletedAt: null,
  }
}

const OpportunityFormSchema = createOpportunityFormSchema(
  opportunityTranslationsEn.validation
)

describe("createOpportunityFormSchema", () => {
  it("accepts a valid input and uppercases the currency", () => {
    const parsed = OpportunityFormSchema.parse({
      ...VALID_INPUT,
      currencyCode: "egp",
    })
    expect(parsed.currencyCode).toBe("EGP")
    expect(parsed.expectedCloseDate).toBe("2026-12-31")
  })

  it("maps a decimal amount to minor units on create", () => {
    const parsed = OpportunityFormSchema.parse(VALID_INPUT)
    expect(toCreateOpportunityInput(parsed)).toEqual({
      leadId: LEAD_ID,
      ownerId: OWNER_ID,
      title: "Acme Corp — annual plan",
      amountMinor: "12550",
      currencyCode: "EGP",
      expectedCloseDate: "2026-12-31",
    })
  })

  it("accepts a blank expected close date as null", () => {
    const parsed = OpportunityFormSchema.parse({
      ...VALID_INPUT,
      expectedCloseDate: "",
    })
    expect(parsed.expectedCloseDate).toBeNull()
    expect(toCreateOpportunityInput(parsed).expectedCloseDate).toBeNull()
  })

  it("rejects an amount with too many decimal places for the currency", () => {
    expect(
      OpportunityFormSchema.safeParse({ ...VALID_INPUT, amount: "12.345" })
        .success
    ).toBe(false)
  })

  it("rejects a non-numeric amount", () => {
    expect(
      OpportunityFormSchema.safeParse({ ...VALID_INPUT, amount: "abc" }).success
    ).toBe(false)
  })

  it("rejects a negative amount", () => {
    expect(
      OpportunityFormSchema.safeParse({ ...VALID_INPUT, amount: "-5" }).success
    ).toBe(false)
  })

  it("rejects a blank amount", () => {
    expect(
      OpportunityFormSchema.safeParse({ ...VALID_INPUT, amount: "" }).success
    ).toBe(false)
  })

  it("rejects a currency code that is not three letters", () => {
    expect(
      OpportunityFormSchema.safeParse({ ...VALID_INPUT, currencyCode: "EG" })
        .success
    ).toBe(false)
    expect(
      OpportunityFormSchema.safeParse({ ...VALID_INPUT, currencyCode: "EGP1" })
        .success
    ).toBe(false)
  })

  it("rejects a malformed expected close date", () => {
    expect(
      OpportunityFormSchema.safeParse({
        ...VALID_INPUT,
        expectedCloseDate: "31-12-2026",
      }).success
    ).toBe(false)
  })

  it("rejects a non-existent calendar date", () => {
    expect(
      OpportunityFormSchema.safeParse({
        ...VALID_INPUT,
        expectedCloseDate: "2026-02-30",
      }).success
    ).toBe(false)
  })

  it("rejects a title over the max length", () => {
    expect(
      OpportunityFormSchema.safeParse({
        ...VALID_INPUT,
        title: "x".repeat(151),
      }).success
    ).toBe(false)
  })
})

describe("toUpdateOpportunityInput", () => {
  it("never sends the lead id", () => {
    const parsed = OpportunityFormSchema.parse(VALID_INPUT)
    const input = toUpdateOpportunityInput(parsed)
    expect("leadId" in input).toBe(false)
    expect(input.amountMinor).toBe("12550")
  })
})

describe("defaults", () => {
  it("create defaults start blank with the given owner", () => {
    expect(getCreateOpportunityDefaults(OWNER_ID)).toEqual({
      leadId: "",
      ownerId: OWNER_ID,
      title: "",
      amount: "",
      currencyCode: "",
      expectedCloseDate: "",
    })
    expect(getCreateOpportunityDefaults()).toEqual({
      leadId: "",
      ownerId: "",
      title: "",
      amount: "",
      currencyCode: "",
      expectedCloseDate: "",
    })
  })

  it("update defaults round-trip back to the stored values", () => {
    const opportunity = opportunityFixture()
    const defaults = getUpdateOpportunityDefaults(opportunity)
    expect(defaults.amount).toBe("125.50")
    expect(defaults.expectedCloseDate).toBe("2026-12-31")
    const parsed = OpportunityFormSchema.parse(defaults)
    expect(toUpdateOpportunityInput(parsed)).toEqual({
      ownerId: OWNER_ID,
      title: "Acme Corp — annual plan",
      amountMinor: "12550",
      currencyCode: "EGP",
      expectedCloseDate: "2026-12-31",
    })
  })

  it("update defaults turn a null close date into a blank field", () => {
    const defaults = getUpdateOpportunityDefaults({
      ...opportunityFixture(),
      expectedCloseDate: null,
    })
    expect(defaults.expectedCloseDate).toBe("")
    const parsed = OpportunityFormSchema.parse(defaults)
    expect(toUpdateOpportunityInput(parsed).expectedCloseDate).toBeNull()
  })
})
