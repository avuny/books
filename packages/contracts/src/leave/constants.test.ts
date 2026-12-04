import { describe, expect, it } from "vitest"
import {
  LEAVE_CARRY_OVER_MODES,
  LEAVE_GENDERS,
  LEAVE_LEDGER_AUDIT_EVENTS,
  LEAVE_LEDGER_ENTRY_TYPES,
  LEAVE_POLICY_AUDIT_EVENTS,
  LEAVE_REQUEST_AUDIT_EVENTS,
  LEAVE_REQUEST_DECISIONS,
  LEAVE_REQUEST_STATUSES,
  LEAVE_TYPE_AUDIT_EVENTS,
  LEAVE_TYPE_STATUSES,
} from "./constants.js"
import { LeaveErrorCode } from "./errors.js"

describe("leave constants (CT-ENUM)", () => {
  it("defines the leave request lifecycle (leave SPEC §3, §4 R3–R4)", () => {
    expect(LEAVE_REQUEST_STATUSES).toEqual([
      "DRAFT",
      "PENDING",
      "APPROVED",
      "REJECTED",
      "CANCELLED",
    ])
  })

  it("defines the leave request decisions (SPEC §4 R4)", () => {
    expect(LEAVE_REQUEST_DECISIONS).toEqual(["APPROVED", "REJECTED"])
  })

  it("defines the append-only ledger entry types (SPEC §3, §4 R1)", () => {
    expect(LEAVE_LEDGER_ENTRY_TYPES).toEqual([
      "ACCRUAL",
      "USAGE",
      "ADJUSTMENT",
      "EXPIRY",
      "CARRY_OVER",
    ])
  })

  it("defines the shared DRAFT / ACTIVE / INACTIVE lifecycle for leave types", () => {
    expect(LEAVE_TYPE_STATUSES).toEqual(["DRAFT", "ACTIVE", "INACTIVE"])
  })

  it("defines the carry-over modes (SPEC §3)", () => {
    expect(LEAVE_CARRY_OVER_MODES).toEqual([
      "NONE",
      "CARRY_ALL",
      "CARRY_UP_TO_DAYS",
    ])
  })

  it("defines the gender restriction values (SPEC §3)", () => {
    expect(LEAVE_GENDERS).toEqual(["MALE", "FEMALE"])
  })

  it("defines leave error codes where keys equal values", () => {
    expect(Object.keys(LeaveErrorCode).length).toBe(24)
    for (const [key, value] of Object.entries(LeaveErrorCode)) {
      expect(key).toBe(value)
    }
    expect(LeaveErrorCode.HR_LEAVE_REQUEST_NOT_FOUND).toBe(
      "HR_LEAVE_REQUEST_NOT_FOUND",
    )
    expect(LeaveErrorCode.HR_LEAVE_REQUEST_FORBIDDEN).toBe(
      "HR_LEAVE_REQUEST_FORBIDDEN",
    )
    expect(LeaveErrorCode.HR_LEAVE_REQUEST_MODULE_DISABLED).toBe(
      "HR_LEAVE_REQUEST_MODULE_DISABLED",
    )
    expect(LeaveErrorCode.HR_LEAVE_TYPE_MODULE_DISABLED).toBe(
      "HR_LEAVE_TYPE_MODULE_DISABLED",
    )
    expect(LeaveErrorCode.HR_LEAVE_POLICY_MODULE_DISABLED).toBe(
      "HR_LEAVE_POLICY_MODULE_DISABLED",
    )
    expect(LeaveErrorCode.HR_LEAVE_LEDGER_MODULE_DISABLED).toBe(
      "HR_LEAVE_LEDGER_MODULE_DISABLED",
    )
    expect(LeaveErrorCode.HR_LEAVE_REQUEST_OVERLAP).toBe(
      "HR_LEAVE_REQUEST_OVERLAP",
    )
    expect(LeaveErrorCode.HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE).toBe(
      "HR_LEAVE_REQUEST_INSUFFICIENT_BALANCE",
    )
    expect(LeaveErrorCode.HR_LEAVE_REQUEST_SELF_APPROVAL).toBe(
      "HR_LEAVE_REQUEST_SELF_APPROVAL",
    )
    expect(LeaveErrorCode.HR_LEAVE_REQUEST_ALREADY_DECIDED).toBe(
      "HR_LEAVE_REQUEST_ALREADY_DECIDED",
    )
    expect(LeaveErrorCode.HR_LEAVE_REQUEST_INVALID_DATE_RANGE).toBe(
      "HR_LEAVE_REQUEST_INVALID_DATE_RANGE",
    )
    expect(LeaveErrorCode.HR_LEAVE_LEDGER_ACCRUAL_DUPLICATE).toBe(
      "HR_LEAVE_LEDGER_ACCRUAL_DUPLICATE",
    )
    expect(LeaveErrorCode.HR_LEAVE_LEDGER_INVALID_ADJUSTMENT).toBe(
      "HR_LEAVE_LEDGER_INVALID_ADJUSTMENT",
    )
    expect(LeaveErrorCode.HR_LEAVE_ACCRUAL_INVALID_PERIOD).toBe(
      "HR_LEAVE_ACCRUAL_INVALID_PERIOD",
    )
  })

  it("defines one audit event per lifecycle action (SPEC §6, H13)", () => {
    expect(LEAVE_REQUEST_AUDIT_EVENTS).toEqual({
      CREATED: "hr_leave_request.created",
      UPDATED: "hr_leave_request.updated",
      APPROVED: "hr_leave_request.approved",
    })
    expect(LEAVE_TYPE_AUDIT_EVENTS).toEqual({
      CREATED: "hr_leave_type.created",
      UPDATED: "hr_leave_type.updated",
      DELETED: "hr_leave_type.deleted",
    })
    expect(LEAVE_POLICY_AUDIT_EVENTS).toEqual({
      CREATED: "hr_leave_policy.created",
      UPDATED: "hr_leave_policy.updated",
      DELETED: "hr_leave_policy.deleted",
    })
    expect(LEAVE_LEDGER_AUDIT_EVENTS).toEqual({
      ADJUSTED: "hr_leave_ledger.adjusted",
    })
  })
})
