import { describe, expect, it } from "vitest"

import {
  CreateCampaignFormSchema,
  getCreateCampaignDefaults,
  getUpdateCampaignDefaults,
  toCreateCampaignInput,
} from "./campaign-form-schema"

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
