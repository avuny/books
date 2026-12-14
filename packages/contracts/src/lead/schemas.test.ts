import { describe, expect, it } from "vitest"
import {
  CreateLeadSchema,
  DisqualifyLeadSchema,
  LeadConversionReportQuerySchema,
  LeadConversionReportSchema,
  LeadDtoSchema,
  LeadOffsetListQuerySchema,
  LeadOptionsSchema,
  UpdateLeadSchema,
} from "./schemas.js"

const ownerId = "11111111-1111-4111-8111-111111111111"
const leadId = "22222222-2222-4222-8222-222222222222"

describe("lead schemas", () => {
  it("create requires an owner and a contact name, nothing else (LEAD-R2, LEAD-R3)", () => {
    const parsed = CreateLeadSchema.parse({
      ownerId,
      contactName: "Jane Smith",
    })
    expect(parsed.email).toBeUndefined()
    expect(parsed.phone).toBeUndefined()
    expect(parsed.source).toBeUndefined()
    expect(parsed.companyName).toBeUndefined()
    expect(CreateLeadSchema.safeParse({ contactName: "Jane Smith" }).success).toBe(false)
    expect(CreateLeadSchema.safeParse({ ownerId }).success).toBe(false)
  })

  it("create rejects a bad email and an unknown source", () => {
    expect(
      CreateLeadSchema.safeParse({
        ownerId,
        contactName: "Jane Smith",
        email: "not-an-email",
      }).success
    ).toBe(false)
    expect(
      CreateLeadSchema.safeParse({
        ownerId,
        contactName: "Jane Smith",
        source: "SMOKE_SIGNAL",
      }).success
    ).toBe(false)
  })

  it("create trims and lowercases the email, and accepts every source", () => {
    const parsed = CreateLeadSchema.parse({
      ownerId,
      contactName: "Jane Smith",
      email: "  Jane@Example.COM ",
      source: "WALK_IN",
    })
    expect(parsed.email).toBe("jane@example.com")
    expect(parsed.source).toBe("WALK_IN")
  })

  it("update accepts a partial patch and rejects an empty one (LEAD-R7)", () => {
    expect(
      UpdateLeadSchema.parse({ companyName: "Acme Corp" }).companyName
    ).toBe("Acme Corp")
    expect(UpdateLeadSchema.safeParse({}).success).toBe(false)
    expect(
      UpdateLeadSchema.parse({ email: null }).email
    ).toBeNull()
  })

  it("update has no status field: a status key is stripped, never applied (LEAD-R7)", () => {
    // LEAD-R7 rejection (CRM_INVALID_TRANSITION, 409) is enforced by the
    // service, which sees the raw body; the schema must not carry status.
    const parsed = UpdateLeadSchema.parse({
      companyName: "Acme Corp",
      status: "QUALIFIED",
    } as unknown as Record<string, unknown>)
    expect("status" in parsed).toBe(false)
  })

  it("disqualify requires a non-empty reason (LEAD-R6)", () => {
    expect(DisqualifyLeadSchema.parse({ reason: "No budget" }).reason).toBe(
      "No budget"
    )
    expect(DisqualifyLeadSchema.safeParse({ reason: "   " }).success).toBe(
      false
    )
    expect(DisqualifyLeadSchema.safeParse({}).success).toBe(false)
  })

  it("list query defaults to page 1 / 20 and accepts status, owner and source filters", () => {
    const parsed = LeadOffsetListQuerySchema.parse({})
    expect(parsed.page).toBe(1)
    expect(parsed.pageSize).toBe(20)
    const filtered = LeadOffsetListQuerySchema.parse({
      status: "QUALIFIED",
      ownerId,
      source: "REFERRAL",
      search: "acme",
    })
    expect(filtered.status).toBe("QUALIFIED")
    expect(filtered.ownerId).toBe(ownerId)
    expect(LeadOffsetListQuerySchema.safeParse({ status: "DONE" }).success).toBe(
      false
    )
    expect(LeadOffsetListQuerySchema.safeParse({ pageSize: 101 }).success).toBe(
      false
    )
  })

  it("options query defaults the limit to 20 and caps it at 50", () => {
    expect(LeadOptionsSchema.parse({}).limit).toBe(20)
    expect(LeadOptionsSchema.safeParse({ limit: 51 }).success).toBe(false)
  })

  it("DTO round-trips a full lead and rejects a bad status", () => {
    const dto = {
      id: leadId,
      orgId: "33333333-3333-4333-8333-333333333333",
      ownerId,
      companyName: "Acme Corp",
      contactName: "Jane Smith",
      email: "jane@example.com",
      phone: null,
      source: "WEBSITE",
      status: "NEW",
      disqualifiedReason: null,
      convertedPartyId: null,
      campaignId: null,
      createdAt: "2026-11-29T10:00:00.000Z",
      updatedAt: "2026-11-29T10:00:00.000Z",
      deletedAt: null,
    }
    expect(LeadDtoSchema.parse(dto)).toEqual(dto)
    expect(
      LeadDtoSchema.safeParse({ ...dto, status: "ARCHIVED" }).success
    ).toBe(false)
  })

  it("conversion report query accepts an optional period and source (LP4-01)", () => {
    expect(LeadConversionReportQuerySchema.parse({})).toEqual({})
    expect(
      LeadConversionReportQuerySchema.parse({
        from: "2026-01-01",
        to: "2026-01-31",
        source: "WEBSITE",
      })
    ).toEqual({ from: "2026-01-01", to: "2026-01-31", source: "WEBSITE" })
    expect(
      LeadConversionReportQuerySchema.safeParse({ from: "2026-02-01", to: "2026-01-01" })
        .success
    ).toBe(false)
    expect(
      LeadConversionReportQuerySchema.safeParse({ from: "2026-13-01" }).success
    ).toBe(false)
    expect(
      LeadConversionReportQuerySchema.safeParse({ from: "01/01/2026" }).success
    ).toBe(false)
    expect(
      LeadConversionReportQuerySchema.safeParse({ source: "COLD_CALL" }).success
    ).toBe(false)
  })

  it("conversion report accepts a null rate when nothing reached an outcome (LP4-01)", () => {
    expect(
      LeadConversionReportSchema.parse({
        from: null,
        to: null,
        total: { converted: 0, disqualified: 0, rate: null },
        bySource: [],
      })
    ).toEqual({
      from: null,
      to: null,
      total: { converted: 0, disqualified: 0, rate: null },
      bySource: [],
    })
    expect(
      LeadConversionReportSchema.parse({
        from: "2026-01-01",
        to: "2026-01-31",
        total: { converted: 1, disqualified: 3, rate: 0.25 },
        bySource: [
          { source: "WEBSITE", converted: 1, disqualified: 1, rate: 0.5 },
          { source: null, converted: 0, disqualified: 2, rate: 0 },
        ],
      }).total.rate
    ).toBe(0.25)
  })
})
