import { describe, expect, it } from "vitest"

import {
  normalizeCampaign,
  normalizeCampaignRecipient,
  normalizeCampaignReport,
} from "./campaign-api"

const raw = {
  id: "campaign-1",
  orgId: "org-1",
  name: "Spring launch",
  channel: "EMAIL",
  status: "DRAFT",
  ownerId: "user-1",
  recipientCount: 2,
  attributedLeadCount: 1,
  createdAt: "2026-12-01T00:00:00.000Z",
  updatedAt: "2026-12-01T00:00:00.000Z",
} as const

describe("campaign-api normalization", () => {
  it("turns missing nullable fields into null", () => {
    expect(normalizeCampaign(raw)).toEqual({
      id: "campaign-1",
      orgId: "org-1",
      name: "Spring launch",
      channel: "EMAIL",
      status: "DRAFT",
      startDate: null,
      endDate: null,
      costMinor: null,
      currencyCode: null,
      ownerId: "user-1",
      recipientCount: 2,
      attributedLeadCount: 1,
      createdAt: "2026-12-01T00:00:00.000Z",
      updatedAt: "2026-12-01T00:00:00.000Z",
      deletedAt: null,
    })
  })

  it("keeps present values untouched", () => {
    const campaign = normalizeCampaign({
      ...raw,
      startDate: "2026-12-01",
      endDate: "2026-12-31",
      costMinor: "500000",
      currencyCode: "USD",
      deletedAt: "2026-12-02T00:00:00.000Z",
    })
    expect(campaign.startDate).toBe("2026-12-01")
    expect(campaign.endDate).toBe("2026-12-31")
    expect(campaign.costMinor).toBe("500000")
    expect(campaign.currencyCode).toBe("USD")
    expect(campaign.deletedAt).toBe("2026-12-02T00:00:00.000Z")
  })

  it("normalizes a recipient, keeping a null addressee name", () => {
    expect(
      normalizeCampaignRecipient({
        id: "recipient-1",
        orgId: "org-1",
        campaignId: "campaign-1",
        leadId: "lead-1",
        addresseeKind: "lead",
        createdAt: "2026-12-01T00:00:00.000Z",
      })
    ).toEqual({
      id: "recipient-1",
      orgId: "org-1",
      campaignId: "campaign-1",
      leadId: "lead-1",
      partyId: null,
      addresseeKind: "lead",
      addresseeName: null,
      createdAt: "2026-12-01T00:00:00.000Z",
    })
  })

  it("normalizes a report, keeping revenue rows per currency", () => {
    expect(
      normalizeCampaignReport({
        campaignId: "campaign-1",
        leadsSourced: 3,
        convertedLeads: 1,
        opportunitiesWon: 1,
        revenueByCurrency: [
          { currencyCode: "USD", amountMinor: "12500" },
          { currencyCode: "EGP", amountMinor: "50000" },
        ],
        costMinor: "500000",
        currencyCode: "USD",
      })
    ).toEqual({
      campaignId: "campaign-1",
      leadsSourced: 3,
      convertedLeads: 1,
      opportunitiesWon: 1,
      revenueByCurrency: [
        { currencyCode: "USD", amountMinor: "12500" },
        { currencyCode: "EGP", amountMinor: "50000" },
      ],
      costMinor: "500000",
      currencyCode: "USD",
    })
  })

  it("normalizes a report with unknown cost", () => {
    const report = normalizeCampaignReport({
      campaignId: "campaign-1",
      leadsSourced: 0,
      convertedLeads: 0,
      opportunitiesWon: 0,
      revenueByCurrency: [],
    })
    expect(report.costMinor).toBeNull()
    expect(report.currencyCode).toBeNull()
    expect(report.revenueByCurrency).toEqual([])
  })
})
