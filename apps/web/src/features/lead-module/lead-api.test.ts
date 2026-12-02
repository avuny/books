import { describe, expect, it } from "vitest"

import { normalizeLead, normalizeLeadListItem } from "./lead-api"

const raw = {
  id: "lead-1",
  orgId: "org-1",
  ownerId: "user-1",
  contactName: "Jane Smith",
  status: "NEW",
  createdAt: "2026-11-29T00:00:00.000Z",
  updatedAt: "2026-11-29T00:00:00.000Z",
} as const

describe("lead-api normalization", () => {
  it("turns missing nullable fields into null", () => {
    expect(normalizeLead(raw)).toEqual({
      id: "lead-1",
      orgId: "org-1",
      ownerId: "user-1",
      companyName: null,
      contactName: "Jane Smith",
      email: null,
      phone: null,
      source: null,
      status: "NEW",
      disqualifiedReason: null,
      convertedPartyId: null,
      campaignId: null,
      createdAt: "2026-11-29T00:00:00.000Z",
      updatedAt: "2026-11-29T00:00:00.000Z",
      deletedAt: null,
    })
  })

  it("keeps present values untouched", () => {
    const lead = normalizeLead({
      ...raw,
      companyName: "Acme Corp",
      email: "jane@acme.test",
      phone: "+1 234 567 8900",
      source: "WEBSITE",
      disqualifiedReason: "No budget",
      convertedPartyId: "party-1",
      deletedAt: "2026-11-29T01:00:00.000Z",
    })
    expect(lead.companyName).toBe("Acme Corp")
    expect(lead.email).toBe("jane@acme.test")
    expect(lead.source).toBe("WEBSITE")
    expect(lead.disqualifiedReason).toBe("No budget")
    expect(lead.convertedPartyId).toBe("party-1")
    expect(lead.deletedAt).toBe("2026-11-29T01:00:00.000Z")
  })

  it("normalizes a list item without a disqualified reason", () => {
    const item = normalizeLeadListItem({
      ...raw,
      companyName: "Acme Corp",
      source: "REFERRAL",
    })
    expect(item).not.toHaveProperty("disqualifiedReason")
    expect(item.companyName).toBe("Acme Corp")
    expect(item.source).toBe("REFERRAL")
  })
})
