import { describe, expect, it } from "vitest"
import { OpportunityErrorCode } from "@avuny/contracts/opportunity"
import {
  canAdvance,
  canLose,
  canReopen,
  canWin,
  agingBucket,
  daysBetween,
  hasLostReason,
  mapPartyNotActiveReason,
  parseAmountMinor,
  patchHasForbiddenField,
  winRateValue,
} from "../opportunity.rules.js"

describe("opportunity rules", () => {
  it("advances between open stages in either direction, never into or out of WON (DEAL-R5)", () => {
    expect(canAdvance("PROSPECTING", "QUALIFICATION")).toBe(true)
    expect(canAdvance("PROPOSAL", "QUALIFICATION")).toBe(true)
    expect(canAdvance("NEGOTIATION", "PROSPECTING")).toBe(true)
    expect(canAdvance("NEGOTIATION", "WON")).toBe(true)
    expect(canAdvance("NEGOTIATION", "LOST")).toBe(true)
    expect(canAdvance("PROSPECTING", "WON")).toBe(false)
    expect(canAdvance("PROSPECTING", "LOST")).toBe(false)
    expect(canAdvance("PROSPECTING", "PROSPECTING")).toBe(false)
    expect(canAdvance("WON", "NEGOTIATION")).toBe(false)
    expect(canAdvance("LOST", "NEGOTIATION")).toBe(true)
    expect(canAdvance("LOST", "PROPOSAL")).toBe(false)
  })

  it("wins and loses only from NEGOTIATION; reopens only from LOST (DEAL-R5)", () => {
    expect(canWin("NEGOTIATION")).toBe(true)
    expect(canWin("PROPOSAL")).toBe(false)
    expect(canWin("WON")).toBe(false)
    expect(canLose("NEGOTIATION")).toBe(true)
    expect(canLose("LOST")).toBe(false)
    expect(canReopen("LOST")).toBe(true)
    expect(canReopen("WON")).toBe(false)
    expect(canReopen("NEGOTIATION")).toBe(false)
  })

  it("rejects unknown stages instead of throwing (PIP-P2, resolver)", () => {
    const unknown = "DISCOVERY" as never
    expect(canAdvance(unknown, "QUALIFICATION")).toBe(false)
    expect(canAdvance("PROSPECTING", unknown)).toBe(false)
    expect(canWin(unknown)).toBe(false)
    expect(canLose(unknown)).toBe(false)
    expect(canReopen(unknown)).toBe(false)
  })

  it("requires a non-empty lost reason (DEAL-R5)", () => {
    expect(hasLostReason("No budget")).toBe(true)
    expect(hasLostReason("   ")).toBe(false)
    expect(hasLostReason("")).toBe(false)
    expect(hasLostReason(undefined)).toBe(false)
    expect(hasLostReason(null)).toBe(false)
  })

  it("detects a stage or leadId field in a raw patch (DEAL-R6, DEAL-R2)", () => {
    expect(patchHasForbiddenField({ title: "x" })).toBe(false)
    expect(patchHasForbiddenField({ stage: "WON" })).toBe(true)
    expect(patchHasForbiddenField({ leadId: "lead-2" })).toBe(true)
    expect(patchHasForbiddenField({ stage: undefined })).toBe(false)
    expect(patchHasForbiddenField(null)).toBe(false)
    expect(patchHasForbiddenField("nope")).toBe(false)
  })

  it("parses wire amounts as minor units, rejects anything else (DEAL-R3)", () => {
    expect(parseAmountMinor("0")).toBe(0)
    expect(parseAmountMinor("12500")).toBe(12500)
    expect(parseAmountMinor("999999999999999")).toBe(999999999999999)
    expect(parseAmountMinor("-5")).toBeNull()
    expect(parseAmountMinor("12.5")).toBeNull()
    expect(parseAmountMinor("1".repeat(16))).toBeNull()
    expect(parseAmountMinor("")).toBeNull()
    expect(parseAmountMinor(undefined)).toBeNull()
    expect(parseAmountMinor(null)).toBeNull()
  })

  it("maps party-not-active reasons to opportunity error codes", () => {
    expect(mapPartyNotActiveReason("party_not_found")).toBe(
      OpportunityErrorCode.CRM_PARTY_NOT_FOUND
    )
    expect(mapPartyNotActiveReason("party_not_customer")).toBe(
      OpportunityErrorCode.CRM_PARTY_NOT_FOUND
    )
    expect(mapPartyNotActiveReason("party_inactive")).toBe(
      OpportunityErrorCode.CRM_PARTY_ROLE_NOT_ACTIVE
    )
  })

  it("win rate is won over closed, null with no closed deals (DEAL-P4-01)", () => {
    expect(winRateValue(0, 0)).toBeNull()
    expect(winRateValue(1, 0)).toBe(1)
    expect(winRateValue(0, 3)).toBe(0)
    expect(winRateValue(2, 1)).toBe(0.6667)
    expect(winRateValue(1, 3)).toBe(0.25)
  })

  it("aging buckets split at 7, 30 and 90 days (DEAL-P4-01)", () => {
    expect(agingBucket(0)).toBe("0-7")
    expect(agingBucket(7)).toBe("0-7")
    expect(agingBucket(8)).toBe("8-30")
    expect(agingBucket(30)).toBe("8-30")
    expect(agingBucket(31)).toBe("31-90")
    expect(agingBucket(90)).toBe("31-90")
    expect(agingBucket(91)).toBe("90+")
    expect(agingBucket(400)).toBe("90+")
  })

  it("daysBetween counts whole days and never goes negative (DEAL-P4-01)", () => {
    const now = new Date("2026-06-01T12:00:00Z")
    expect(daysBetween(new Date("2026-06-01T12:00:00Z"), now)).toBe(0)
    expect(daysBetween(new Date("2026-05-31T13:00:00Z"), now)).toBe(0)
    expect(daysBetween(new Date("2026-05-31T11:00:00Z"), now)).toBe(1)
    expect(daysBetween(new Date("2026-06-02T12:00:00Z"), now)).toBe(0)
  })
})
