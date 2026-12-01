import { describe, expect, it } from "vitest"
import {
  canTransitionCampaign,
  hasExactlyOneAddressee,
  hasValidCostPair,
  isAttributableStatus,
  patchHasStatus,
} from "../campaign.rules.js"

describe("campaign rules", () => {
  it("allows only DRAFT → ACTIVE, ACTIVE → COMPLETED, and → CANCELLED (CAM-R5)", () => {
    const allowed: Array<[string, string]> = [
      ["DRAFT", "ACTIVE"],
      ["DRAFT", "CANCELLED"],
      ["ACTIVE", "COMPLETED"],
      ["ACTIVE", "CANCELLED"],
    ]
    const statuses = ["DRAFT", "ACTIVE", "COMPLETED", "CANCELLED"] as const
    for (const from of statuses) {
      for (const to of statuses) {
        const expected = allowed.some(([f, t]) => f === from && t === to)
        expect(canTransitionCampaign(from, to)).toBe(expected)
      }
    }
  })

  it("treats only DRAFT and ACTIVE as attributable (CAM-R2)", () => {
    expect(isAttributableStatus("DRAFT")).toBe(true)
    expect(isAttributableStatus("ACTIVE")).toBe(true)
    expect(isAttributableStatus("COMPLETED")).toBe(false)
    expect(isAttributableStatus("CANCELLED")).toBe(false)
  })

  it("detects a status field in a raw patch (CAM-R5)", () => {
    expect(patchHasStatus({ status: "ACTIVE" })).toBe(true)
    expect(patchHasStatus({ name: "New" })).toBe(false)
    expect(patchHasStatus({ status: undefined })).toBe(false)
    expect(patchHasStatus(null)).toBe(false)
    expect(patchHasStatus("status")).toBe(false)
  })

  it("requires cost and currency together (CAM-R8)", () => {
    expect(hasValidCostPair(null, null)).toBe(true)
    expect(hasValidCostPair(undefined, undefined)).toBe(true)
    expect(hasValidCostPair("5000", "USD")).toBe(true)
    expect(hasValidCostPair(5000, "USD")).toBe(true)
    expect(hasValidCostPair("5000", null)).toBe(false)
    expect(hasValidCostPair(null, "USD")).toBe(false)
    expect(hasValidCostPair("5000", "")).toBe(false)
  })

  it("requires exactly one addressee (CAM-R3)", () => {
    expect(hasExactlyOneAddressee({ leadId: "lead-1" })).toBe(true)
    expect(hasExactlyOneAddressee({ partyId: "party-1" })).toBe(true)
    expect(hasExactlyOneAddressee({})).toBe(false)
    expect(hasExactlyOneAddressee({ leadId: "lead-1", partyId: "party-1" })).toBe(false)
    expect(hasExactlyOneAddressee({ leadId: null, partyId: null })).toBe(false)
    expect(hasExactlyOneAddressee({ leadId: undefined })).toBe(false)
  })
})
