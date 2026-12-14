import { describe, expect, it } from "vitest"
import { EmployeeErrorCode } from "@avuny/contracts/employee"
import {
  canTerminateFrom,
  canTransition,
  hasTerminateReason,
  isDraftDeletable,
  mapPartyNotActiveReason,
} from "../employee.rules.js"

describe("employee rules", () => {
  it("allows only the D-EMP-6 update transitions", () => {
    expect(canTransition("DRAFT", "ACTIVE")).toBe(true)
    expect(canTransition("ACTIVE", "SUSPENDED")).toBe(true)
    expect(canTransition("SUSPENDED", "ACTIVE")).toBe(true)
    // Never back to DRAFT.
    expect(canTransition("ACTIVE", "DRAFT")).toBe(false)
    expect(canTransition("SUSPENDED", "DRAFT")).toBe(false)
    // TERMINATED is never a target of update (terminate endpoint only).
    expect(canTransition("ACTIVE", "TERMINATED")).toBe(false)
    expect(canTransition("SUSPENDED", "TERMINATED")).toBe(false)
    expect(canTransition("DRAFT", "TERMINATED")).toBe(false)
    // ON_LEAVE is never a target of update (leave module owns it).
    expect(canTransition("ACTIVE", "ON_LEAVE")).toBe(false)
    expect(canTransition("DRAFT", "ON_LEAVE")).toBe(false)
    // Nothing leaves TERMINATED or ON_LEAVE via update.
    expect(canTransition("TERMINATED", "ACTIVE")).toBe(false)
    expect(canTransition("ON_LEAVE", "ACTIVE")).toBe(false)
    expect(canTransition("ON_LEAVE", "SUSPENDED")).toBe(false)
    // DRAFT cannot jump straight to SUSPENDED.
    expect(canTransition("DRAFT", "SUSPENDED")).toBe(false)
  })

  it("D-EMP-6: only ACTIVE or SUSPENDED can be terminated", () => {
    expect(canTerminateFrom("ACTIVE")).toBe(true)
    expect(canTerminateFrom("SUSPENDED")).toBe(true)
    expect(canTerminateFrom("DRAFT")).toBe(false)
    expect(canTerminateFrom("ON_LEAVE")).toBe(false)
    expect(canTerminateFrom("TERMINATED")).toBe(false)
  })

  it("D-EMP-4: requires a non-blank terminate reason", () => {
    expect(hasTerminateReason("Role eliminated")).toBe(true)
    expect(hasTerminateReason("")).toBe(false)
    expect(hasTerminateReason("   ")).toBe(false)
    expect(hasTerminateReason(undefined)).toBe(false)
    expect(hasTerminateReason(null)).toBe(false)
  })

  it("SPEC §5: only a DRAFT employee with no job history can be deleted", () => {
    expect(isDraftDeletable("DRAFT", 0)).toBe(true)
    expect(isDraftDeletable("DRAFT", 1)).toBe(false)
    expect(isDraftDeletable("ACTIVE", 0)).toBe(false)
    expect(isDraftDeletable("TERMINATED", 0)).toBe(false)
    expect(isDraftDeletable("SUSPENDED", 0)).toBe(false)
  })

  it("maps Party role failures to Employee error codes", () => {
    expect(mapPartyNotActiveReason("party_not_found")).toBe(
      EmployeeErrorCode.HR_EMPLOYEE_PARTY_NOT_FOUND
    )
    expect(mapPartyNotActiveReason("party_not_vendor")).toBe(
      EmployeeErrorCode.HR_EMPLOYEE_PARTY_NOT_FOUND
    )
    expect(mapPartyNotActiveReason("party_inactive")).toBe(
      EmployeeErrorCode.HR_EMPLOYEE_PARTY_ROLE_NOT_ACTIVE
    )
  })
})
