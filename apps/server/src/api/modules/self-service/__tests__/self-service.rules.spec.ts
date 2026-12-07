import { describe, expect, it } from "vitest"
import { SELF_SERVICE_PROFILE_CHANGE_FIELDS } from "@avuny/contracts/self-service"
import {
  canDecideProfileChangeRequest,
  isAllowedProfileChangeField,
  isUnresolvedProfileChangeRequest,
  validateProfileChangeRequest,
} from "../self-service.rules.js"
import { makeProfileChangeRequestRow } from "../testing.js"

describe("self-service rules", () => {
  describe("validateProfileChangeRequest", () => {
    it("accepts every allow-listed field and trims the proposed value", () => {
      // TRIPWIRE: the loop runs over the contracts constant itself, so
      // this test fails if the contracts field list ever changes.
      for (const field of SELF_SERVICE_PROFILE_CHANGE_FIELDS) {
        const result = validateProfileChangeRequest({
          field,
          proposedValue: "  Ada  ",
        })
        expect(result).toEqual({
          ok: true,
          value: { field, proposedValue: "Ada" },
        })
      }
    })

    it("refuses a null proposed value: contracts requires a non-empty string (no clear-a-field flow in v1)", () => {
      const result = validateProfileChangeRequest({
        field: "birthDate",
        proposedValue: null,
      })
      expect(result.ok).toBe(false)
    })

    it("refuses HR-managed fields (code, status, manager, pay) with HR_SELF_FORBIDDEN (service backstop; the route zod enum is the 422 HTTP path)", () => {
      for (const field of [
        "code",
        "status",
        "managerId",
        "departmentId",
        "hireDate",
        "userId",
      ]) {
        const result = validateProfileChangeRequest({
          field,
          proposedValue: "x",
        })
        expect(result.ok).toBe(false)
        if (!result.ok) {
          expect(result.error).toBe("HR_SELF_FORBIDDEN")
        }
      }
    })

    it("refuses an empty or over-long proposed value", () => {
      const empty = validateProfileChangeRequest({
        field: "firstNameEn",
        proposedValue: "   ",
      })
      expect(empty.ok).toBe(false)
      const long = validateProfileChangeRequest({
        field: "firstNameEn",
        proposedValue: "x".repeat(501),
      })
      expect(long.ok).toBe(false)
    })
  })

  describe("isAllowedProfileChangeField (allow-list tripwire)", () => {
    it("matches the contracts field list exactly (D-SS-6)", () => {
      expect([...SELF_SERVICE_PROFILE_CHANGE_FIELDS]).toEqual([
        "firstNameEn",
        "lastNameEn",
        "firstNameAr",
        "lastNameAr",
        "nationalId",
        "birthDate",
      ])
      for (const field of SELF_SERVICE_PROFILE_CHANGE_FIELDS) {
        expect(isAllowedProfileChangeField(field)).toBe(true)
      }
      for (const field of [
        "code",
        "status",
        "managerId",
        "departmentId",
        "hireDate",
        "userId",
        "phone",
        "email",
        "address",
        "emergencyContact",
      ]) {
        expect(isAllowedProfileChangeField(field)).toBe(false)
      }
    })
  })

  describe("canDecideProfileChangeRequest", () => {
    it("allows an HR approver to decide a pending request", () => {
      const row = makeProfileChangeRequestRow()
      expect(
        canDecideProfileChangeRequest(row, "actor-2", "APPROVED")
      ).toEqual({ ok: true, value: { decision: "APPROVED" } })
    })

    it("refuses self-decision (H12)", () => {
      const row = makeProfileChangeRequestRow()
      const result = canDecideProfileChangeRequest(row, "actor-1", "APPROVED")
      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.error).toBe("HR_SELF_SELF_DECISION")
      }
    })

    it("refuses a second decision with ALREADY_DECIDED", () => {
      const row = makeProfileChangeRequestRow({ status: "APPROVED" })
      const result = canDecideProfileChangeRequest(row, "actor-2", "REJECTED")
      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.error).toBe(
          "HR_SELF_PROFILE_CHANGE_REQUEST_ALREADY_DECIDED"
        )
      }
    })

    it("refuses deciding a DRAFT row with INVALID_STATE", () => {
      const row = makeProfileChangeRequestRow({ status: "DRAFT" })
      const result = canDecideProfileChangeRequest(row, "actor-2", "APPROVED")
      expect(result.ok).toBe(false)
      if (!result.ok) {
        expect(result.error).toBe(
          "HR_SELF_PROFILE_CHANGE_REQUEST_INVALID_STATE"
        )
      }
    })
  })

  describe("isUnresolvedProfileChangeRequest", () => {
    it("treats DRAFT and PENDING as unresolved, decided as resolved", () => {
      expect(isUnresolvedProfileChangeRequest("DRAFT")).toBe(true)
      expect(isUnresolvedProfileChangeRequest("PENDING")).toBe(true)
      expect(isUnresolvedProfileChangeRequest("APPROVED")).toBe(false)
      expect(isUnresolvedProfileChangeRequest("REJECTED")).toBe(false)
    })
  })
})
