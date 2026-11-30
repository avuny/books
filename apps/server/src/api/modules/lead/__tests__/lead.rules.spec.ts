import { describe, expect, it } from "vitest"
import { LeadErrorCode } from "@avuny/contracts/lead"
import {
  canQualify,
  canTransition,
  hasDisqualifyReason,
  mapPartyNotActiveReason,
  patchHasStatus,
} from "../lead.rules.js"

describe("lead rules", () => {
  it("LEAD-R4: qualifies with a name and an email or a phone", () => {
    expect(
      canQualify({ contactName: "Ada", email: "a@x.com", phone: null })
    ).toBe(true)
    expect(canQualify({ contactName: "Ada", email: null, phone: "+201" })).toBe(
      true
    )
    expect(canQualify({ contactName: "Ada", email: null, phone: null })).toBe(
      false
    )
    expect(
      canQualify({ contactName: "   ", email: "a@x.com", phone: null })
    ).toBe(false)
    expect(
      canQualify({ contactName: null, email: "a@x.com", phone: null })
    ).toBe(false)
  })

  it("allows only the SPEC §3.1 transitions (qualify from NEW or CONTACTED)", () => {
    expect(canTransition("NEW", "QUALIFIED")).toBe(true)
    expect(canTransition("CONTACTED", "QUALIFIED")).toBe(true)
    expect(canTransition("NEW", "DISQUALIFIED")).toBe(true)
    expect(canTransition("CONTACTED", "DISQUALIFIED")).toBe(true)
    expect(canTransition("QUALIFIED", "DISQUALIFIED")).toBe(true)
    expect(canTransition("QUALIFIED", "CONVERTED")).toBe(true)
    expect(canTransition("DISQUALIFIED", "NEW")).toBe(true)
    expect(canTransition("CONVERTED", "NEW")).toBe(false)
    expect(canTransition("NEW", "CONVERTED")).toBe(false)
    expect(canTransition("DISQUALIFIED", "QUALIFIED")).toBe(false)
    expect(canTransition("QUALIFIED", "NEW")).toBe(false)
    expect(canTransition("NEW", "CONTACTED")).toBe(false)
  })

  it("LEAD-R6: requires a non-blank disqualify reason", () => {
    expect(hasDisqualifyReason("No fit")).toBe(true)
    expect(hasDisqualifyReason("")).toBe(false)
    expect(hasDisqualifyReason("   ")).toBe(false)
    expect(hasDisqualifyReason(undefined)).toBe(false)
    expect(hasDisqualifyReason(null)).toBe(false)
  })

  it("LEAD-R7: detects a status field in the raw patch", () => {
    expect(patchHasStatus({ status: "QUALIFIED" })).toBe(true)
    expect(patchHasStatus({ contactName: "Ada" })).toBe(false)
    expect(patchHasStatus({ status: undefined })).toBe(false)
    expect(patchHasStatus(null)).toBe(false)
    expect(patchHasStatus("x")).toBe(false)
  })

  it("maps Party role failures to Lead error codes", () => {
    expect(mapPartyNotActiveReason("party_not_found")).toBe(
      LeadErrorCode.CRM_PARTY_NOT_FOUND
    )
    expect(mapPartyNotActiveReason("party_not_customer")).toBe(
      LeadErrorCode.CRM_PARTY_NOT_FOUND
    )
    expect(mapPartyNotActiveReason("party_inactive")).toBe(
      LeadErrorCode.CRM_PARTY_ROLE_NOT_ACTIVE
    )
  })
})
