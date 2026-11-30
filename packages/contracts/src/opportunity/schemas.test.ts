import { describe, expect, it } from "vitest"
import {
  CreateOpportunitySchema,
  LoseOpportunitySchema,
  MoveStageSchema,
  OpportunityDtoSchema,
  OpportunityOffsetListQuerySchema,
  OpportunityOptionsSchema,
  PipelineReportQuerySchema,
  PipelineReportResponseSchema,
  UpdateOpportunitySchema,
} from "./schemas.js"

const ownerId = "11111111-1111-4111-8111-111111111111"
const leadId = "22222222-2222-4222-8222-222222222222"
const opportunityId = "33333333-3333-4333-8333-333333333333"

describe("opportunity schemas", () => {
  it("create requires a lead, an owner, a title and a currency (DEAL-R2, DEAL-R3, DEAL-R4)", () => {
    const parsed = CreateOpportunitySchema.parse({
      leadId,
      ownerId,
      title: "Acme Corp — annual plan",
      currencyCode: "egp",
    })
    expect(parsed.currencyCode).toBe("EGP")
    expect(parsed.amountMinor).toBe("0")
    expect(parsed.expectedCloseDate).toBeUndefined()
    expect(
      CreateOpportunitySchema.safeParse({
        ownerId,
        title: "x",
        currencyCode: "EGP",
      }).success
    ).toBe(false)
    expect(
      CreateOpportunitySchema.safeParse({
        leadId,
        title: "x",
        currencyCode: "EGP",
      }).success
    ).toBe(false)
    expect(
      CreateOpportunitySchema.safeParse({
        leadId,
        ownerId,
        currencyCode: "EGP",
      }).success
    ).toBe(false)
    expect(
      CreateOpportunitySchema.safeParse({ leadId, ownerId, title: "x" }).success
    ).toBe(false)
  })

  it("create rejects a negative or fractional amount and a bad currency code", () => {
    const base = { leadId, ownerId, title: "x", currencyCode: "EGP" }
    expect(
      CreateOpportunitySchema.safeParse({ ...base, amountMinor: "-5" }).success
    ).toBe(false)
    expect(
      CreateOpportunitySchema.safeParse({ ...base, amountMinor: "12.5" })
        .success
    ).toBe(false)
    expect(
      CreateOpportunitySchema.safeParse({
        ...base,
        amountMinor: "1".repeat(16),
      }).success
    ).toBe(false)
    expect(
      CreateOpportunitySchema.safeParse({ ...base, currencyCode: "EG" }).success
    ).toBe(false)
    expect(
      CreateOpportunitySchema.safeParse({ ...base, currencyCode: "EGP1" })
        .success
    ).toBe(false)
  })

  it("create accepts a 15-digit amount and a valid close date", () => {
    const parsed = CreateOpportunitySchema.parse({
      leadId,
      ownerId,
      title: "x",
      amountMinor: "999999999999999",
      currencyCode: "USD",
      expectedCloseDate: "2026-12-31",
    })
    expect(parsed.amountMinor).toBe("999999999999999")
    expect(parsed.expectedCloseDate).toBe("2026-12-31")
    expect(
      CreateOpportunitySchema.safeParse({
        leadId,
        ownerId,
        title: "x",
        currencyCode: "USD",
        expectedCloseDate: "31-12-2026",
      }).success
    ).toBe(false)
  })

  it("update accepts a partial patch and rejects an empty one (DEAL-R6)", () => {
    expect(UpdateOpportunitySchema.parse({ title: "New title" }).title).toBe(
      "New title"
    )
    expect(UpdateOpportunitySchema.safeParse({}).success).toBe(false)
    expect(
      UpdateOpportunitySchema.parse({ expectedCloseDate: null })
        .expectedCloseDate
    ).toBeNull()
  })

  it("update has no stage or leadId field: both keys are stripped, never applied (DEAL-R6, DEAL-R2)", () => {
    // DEAL-R6 / DEAL-R2 rejection (CRM_INVALID_TRANSITION, 409) is enforced
    // by the service, which sees the raw body; the schema must not carry
    // either field.
    const parsed = UpdateOpportunitySchema.parse({
      title: "New title",
      stage: "WON",
      leadId,
    } as unknown as Record<string, unknown>)
    expect("stage" in parsed).toBe(false)
    expect("leadId" in parsed).toBe(false)
  })

  it("move-stage accepts only open stages (DEAL-R5)", () => {
    expect(MoveStageSchema.parse({ stage: "PROPOSAL" }).stage).toBe("PROPOSAL")
    expect(MoveStageSchema.safeParse({ stage: "WON" }).success).toBe(false)
    expect(MoveStageSchema.safeParse({ stage: "LOST" }).success).toBe(false)
    expect(MoveStageSchema.safeParse({}).success).toBe(false)
  })

  it("lose requires a non-empty reason (DEAL-R5)", () => {
    expect(LoseOpportunitySchema.parse({ reason: "No budget" }).reason).toBe(
      "No budget"
    )
    expect(LoseOpportunitySchema.safeParse({ reason: "   " }).success).toBe(
      false
    )
    expect(LoseOpportunitySchema.safeParse({}).success).toBe(false)
  })

  it("list query defaults to page 1 / 20 and accepts stage, owner, lead and close-date filters", () => {
    const parsed = OpportunityOffsetListQuerySchema.parse({})
    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(20)
    const filtered = OpportunityOffsetListQuerySchema.parse({
      stage: "NEGOTIATION",
      ownerId,
      leadId,
      closeFrom: "2026-01-01",
      closeTo: "2026-12-31",
      search: "acme",
    })
    expect(filtered.stage).toBe("NEGOTIATION")
    expect(filtered.ownerId).toBe(ownerId)
    expect(
      OpportunityOffsetListQuerySchema.safeParse({ stage: "DONE" }).success
    ).toBe(false)
    expect(
      OpportunityOffsetListQuerySchema.safeParse({ pageSize: 101 }).success
    ).toBe(false)
  })

  it("options query defaults the limit to 20 and caps it at 50", () => {
    expect(OpportunityOptionsSchema.parse({}).limit).toBe(20)
    expect(OpportunityOptionsSchema.safeParse({ limit: 51 }).success).toBe(
      false
    )
  })

  it("DTO round-trips a full opportunity and rejects a bad stage", () => {
    const dto = {
      id: opportunityId,
      orgId: "44444444-4444-4444-8444-444444444444",
      leadId,
      partyId: null,
      ownerId,
      title: "Acme Corp — annual plan",
      amountMinor: "12500",
      currencyCode: "EGP",
      stage: "PROSPECTING",
      expectedCloseDate: "2026-12-31",
      lostReason: null,
      wonAt: null,
      lostAt: null,
      createdAt: "2026-11-30T10:00:00.000Z",
      updatedAt: "2026-11-30T10:00:00.000Z",
      deletedAt: null,
    }
    expect(OpportunityDtoSchema.parse(dto)).toEqual(dto)
    expect(
      OpportunityDtoSchema.safeParse({ ...dto, stage: "ARCHIVED" }).success
    ).toBe(false)
    expect(
      OpportunityDtoSchema.safeParse({ ...dto, amountMinor: -5 }).success
    ).toBe(false)
  })

  it("report query accepts an empty or bounded range and rejects from after to (DEAL-P4-01)", () => {
    expect(PipelineReportQuerySchema.parse({})).toEqual({})
    expect(
      PipelineReportQuerySchema.parse({ from: "2026-01-01", to: "2026-12-31" })
    ).toEqual({ from: "2026-01-01", to: "2026-12-31" })
    expect(
      PipelineReportQuerySchema.safeParse({
        from: "2026-12-31",
        to: "2026-01-01",
      }).success
    ).toBe(false)
    expect(
      PipelineReportQuerySchema.safeParse({ from: "31-12-2026" }).success
    ).toBe(false)
    expect(
      PipelineReportQuerySchema.safeParse({ ownerId: "not-a-uuid" }).success
    ).toBe(false)
  })

  it("report response parses win rate, average size and aging buckets (DEAL-P4-01)", () => {
    const report = {
      winRate: {
        won: 2,
        lost: 1,
        rate: 0.6667,
        byOwner: [{ ownerId, won: 2, lost: 1, rate: 0.6667 }],
      },
      averageDealSize: [
        { currencyCode: "USD", averageAmountMinor: "2000", count: 2 },
      ],
      aging: {
        byAge: [
          { bucket: "0-7", count: 1 },
          { bucket: "8-30", count: 0 },
          { bucket: "31-90", count: 0 },
          { bucket: "90+", count: 0 },
        ],
        byStageAge: [
          { bucket: "0-7", count: 1 },
          { bucket: "8-30", count: 0 },
          { bucket: "31-90", count: 0 },
          { bucket: "90+", count: 0 },
        ],
      },
    }
    expect(PipelineReportResponseSchema.parse(report)).toEqual(report)
    expect(
      PipelineReportResponseSchema.safeParse({
        ...report,
        winRate: { ...report.winRate, rate: 1.5 },
      }).success
    ).toBe(false)
    expect(
      PipelineReportResponseSchema.safeParse({
        ...report,
        aging: { ...report.aging, byAge: [{ bucket: "0-3", count: 1 }] },
      }).success
    ).toBe(false)
  })
})
