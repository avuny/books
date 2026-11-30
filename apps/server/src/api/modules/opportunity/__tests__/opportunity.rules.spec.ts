import { describe, expect, it } from "vitest"
import { OpportunityErrorCode } from "@avuny/contracts/opportunity"
import {
  canAdvance,
  canLose,
  canReopen,
  canWin,
  hasLostReason,
  mapPartyNotActiveReason,
  parseAmountMinor,
  patchHasForbiddenField,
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
})
