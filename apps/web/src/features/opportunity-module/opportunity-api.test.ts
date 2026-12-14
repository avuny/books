import { describe, expect, it } from "vitest"

import {
  normalizeOpportunity,
  normalizeOpportunityListItem,
  type RawOpportunity,
} from "./opportunity-api.js"

const RAW: RawOpportunity = {
  id: "opp-1",
  orgId: "org-1",
  leadId: "lead-1",
  partyId: null,
  ownerId: "user-1",
  title: "Acme Corp — annual plan",
  amountMinor: "12500",
  currencyCode: "EGP",
  stage: "PROSPECTING",
  expectedCloseDate: "2026-12-31",
  lostReason: null,
  wonAt: null,
  lostAt: null,
  createdAt: "2026-11-30T08:00:00Z",
  updatedAt: "2026-11-30T08:00:00Z",
  deletedAt: null,
}

describe("normalizeOpportunity", () => {
  it("passes the DTO through unchanged", () => {
    expect(normalizeOpportunity(RAW)).toEqual(RAW)
  })

  it("turns missing nullable fields into null", () => {
    const {
      partyId,
      expectedCloseDate,
      lostReason,
      wonAt,
      lostAt,
      deletedAt,
      ...rest
    } = RAW
    void partyId
    void expectedCloseDate
    void lostReason
    void wonAt
    void lostAt
    void deletedAt
    expect(normalizeOpportunity(rest)).toEqual({
      ...RAW,
      partyId: null,
      expectedCloseDate: null,
      lostReason: null,
      wonAt: null,
      lostAt: null,
      deletedAt: null,
    })
  })
})

describe("normalizeOpportunityListItem", () => {
  it("normalizes a row without a lost reason", () => {
    const { lostReason, ...item } = RAW
    void lostReason
    // The normalizer fills the absent lost reason with null; the remaining
    // fields pass through unchanged.
    expect(normalizeOpportunityListItem(item)).toEqual(RAW)
  })
})
