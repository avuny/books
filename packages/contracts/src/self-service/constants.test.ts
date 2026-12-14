import { describe, expect, it } from "vitest"
import {
  SELF_SERVICE_AUDIT_EVENTS,
  SELF_SERVICE_ME_SECTIONS,
  SELF_SERVICE_PROFILE_CHANGE_DECISIONS,
  SELF_SERVICE_PROFILE_CHANGE_FIELDS,
  SELF_SERVICE_PROFILE_CHANGE_STATUSES,
} from "./constants.js"
import { SelfServiceErrorCode } from "./errors.js"

describe("self-service constants (CT-ENUM)", () => {
  it("defines the profile-change-request lifecycle (self-service SPEC §3, §4 AC4)", () => {
    expect(SELF_SERVICE_PROFILE_CHANGE_STATUSES).toEqual([
      "DRAFT",
      "PENDING",
      "APPROVED",
      "REJECTED",
    ])
  })

  it("defines the profile-change-request decisions (SPEC §4 AC4)", () => {
    expect(SELF_SERVICE_PROFILE_CHANGE_DECISIONS).toEqual([
      "APPROVED",
      "REJECTED",
    ])
  })

  it("defines the fields an employee may request a change to (SPEC §3)", () => {
    expect(SELF_SERVICE_PROFILE_CHANGE_FIELDS).toEqual([
      "firstNameEn",
      "lastNameEn",
      "firstNameAr",
      "lastNameAr",
      "nationalId",
      "birthDate",
    ])
  })

  it("defines the /me home sections (SPEC §4 R2)", () => {
    expect(SELF_SERVICE_ME_SECTIONS).toEqual([
      "leave",
      "attendance",
      "expenses",
      "profile",
    ])
  })

  it("defines self-service error codes where keys equal values", () => {
    expect(Object.keys(SelfServiceErrorCode).length).toBe(7)
    for (const [key, value] of Object.entries(SelfServiceErrorCode)) {
      expect(key).toBe(value)
    }
  })

  it("defines the audit events for profile-change requests (H13, D-SS-1)", () => {
    expect(SELF_SERVICE_AUDIT_EVENTS).toEqual({
      REQUEST_CHANGE: "hr_self.change_requested",
      DECIDE: "hr_self.change_decided",
    })
  })
})
