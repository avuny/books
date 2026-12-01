import { describe, expect, it } from "vitest"
import {
  AddRecipientSchema,
  CampaignDtoSchema,
  CampaignOffsetListQuerySchema,
  CampaignReportSchema,
  CreateCampaignSchema,
  UpdateCampaignSchema,
} from "./schemas.js"

const ownerId = "11111111-1111-4111-8111-111111111111"
const campaignId = "22222222-2222-4222-8222-222222222222"
const leadId = "33333333-3333-4333-8333-333333333333"

describe("campaign schemas", () => {
  it("create requires a name, a channel and an owner, nothing else (CAM-R8)", () => {
    const parsed = CreateCampaignSchema.parse({
      name: "Spring launch",
      channel: "EMAIL",
      ownerId,
    })
    expect(parsed.startDate).toBeUndefined()
    expect(parsed.costMinor).toBeUndefined()
    expect(parsed.currencyCode).toBeUndefined()
    expect(
      CreateCampaignSchema.safeParse({ channel: "EMAIL", ownerId }).success
    ).toBe(false)
    expect(
      CreateCampaignSchema.safeParse({ name: "Spring launch", ownerId })
        .success
    ).toBe(false)
  })

  it("create rejects a bad channel, a bad date and a negative cost", () => {
    expect(
      CreateCampaignSchema.safeParse({
        name: "Spring launch",
        channel: "SMOKE_SIGNAL",
        ownerId,
      }).success
    ).toBe(false)
    expect(
      CreateCampaignSchema.safeParse({
        name: "Spring launch",
        channel: "EMAIL",
        startDate: "2026-1-1",
        ownerId,
      }).success
    ).toBe(false)
    expect(
      CreateCampaignSchema.safeParse({
        name: "Spring launch",
        channel: "EMAIL",
        costMinor: "-5",
        ownerId,
      }).success
    ).toBe(false)
  })

  it("create rejects an end date before the start date", () => {
    expect(
      CreateCampaignSchema.safeParse({
        name: "Spring launch",
        channel: "EMAIL",
        startDate: "2026-03-01",
        endDate: "2026-02-01",
        ownerId,
      }).success
    ).toBe(false)
    expect(
      CreateCampaignSchema.parse({
        name: "Spring launch",
        channel: "EMAIL",
        startDate: "2026-02-01",
        endDate: "2026-03-01",
        ownerId,
      }).endDate
    ).toBe("2026-03-01")
  })

  it("create uppercases the currency code", () => {
    const parsed = CreateCampaignSchema.parse({
      name: "Spring launch",
      channel: "EMAIL",
      costMinor: "5000",
      currencyCode: "usd",
      ownerId,
    })
    expect(parsed.currencyCode).toBe("USD")
  })

  it("update accepts a partial patch and rejects an empty one (CAM-R5)", () => {
    expect(UpdateCampaignSchema.parse({ name: "Autumn launch" }).name).toBe(
      "Autumn launch"
    )
    expect(UpdateCampaignSchema.safeParse({}).success).toBe(false)
  })

  it("update clears dates and cost with explicit nulls", () => {
    const parsed = UpdateCampaignSchema.parse({
      startDate: null,
      costMinor: null,
      currencyCode: null,
    })
    expect(parsed.startDate).toBeNull()
    expect(parsed.costMinor).toBeNull()
    expect(parsed.currencyCode).toBeNull()
  })

  it("add recipient accepts a lead or a party id (XOR enforced by the service, CAM-R3)", () => {
    expect(AddRecipientSchema.parse({ leadId }).leadId).toBe(leadId)
    expect(
      AddRecipientSchema.parse({
        partyId: "44444444-4444-4444-8444-444444444444",
      }).partyId
    ).toBe("44444444-4444-4444-8444-444444444444")
  })

  it("list query defaults the page and drops an empty search", () => {
    const parsed = CampaignOffsetListQuerySchema.parse({})
    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(20)
    expect(parsed.search).toBeUndefined()
    expect(
      CampaignOffsetListQuerySchema.parse({ search: "  " }).search
    ).toBeUndefined()
  })

  it("report schema groups revenue by currency (CAM-R8)", () => {
    const parsed = CampaignReportSchema.parse({
      campaignId,
      leadsSourced: 3,
      convertedLeads: 1,
      opportunitiesWon: 1,
      revenueByCurrency: [{ currencyCode: "USD", amountMinor: "12500" }],
      costMinor: "5000",
      currencyCode: "USD",
    })
    expect(parsed.revenueByCurrency).toHaveLength(1)
    expect(parsed.revenueByCurrency[0]?.amountMinor).toBe("12500")
  })

  it("dto requires counts and a status", () => {
    const parsed = CampaignDtoSchema.parse({
      id: campaignId,
      orgId: ownerId,
      name: "Spring launch",
      channel: "EMAIL",
      status: "DRAFT",
      startDate: null,
      endDate: null,
      costMinor: null,
      currencyCode: null,
      ownerId,
      recipientCount: 0,
      attributedLeadCount: 0,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
      deletedAt: null,
    })
    expect(parsed.status).toBe("DRAFT")
  })
})
