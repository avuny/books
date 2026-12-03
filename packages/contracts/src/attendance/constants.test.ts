import { describe, expect, it } from "vitest"
import {
  ATTENDANCE_CORRECTION_STATUSES,
  ATTENDANCE_DAY_TYPES,
  ATTENDANCE_RECORD_AUDIT_EVENTS,
  ATTENDANCE_RECORD_STATUSES,
  ATTENDANCE_SOURCES,
  ATTENDANCE_STATUSES,
  HOLIDAY_AUDIT_EVENTS,
  SHIFT_AUDIT_EVENTS,
} from "./constants.js"
import { AttendanceErrorCode } from "./errors.js"

describe("attendance constants (CT-ENUM)", () => {
  it("defines the attendance record lifecycle (SPEC §4 R2, R3)", () => {
    expect(ATTENDANCE_RECORD_STATUSES).toEqual(["OPEN", "CLOSED", "CORRECTED"])
  })

  it("defines the v1 clock-in sources (D-HR-5)", () => {
    expect(ATTENDANCE_SOURCES).toEqual(["WEB", "MOBILE", "MANUAL", "IMPORT"])
  })

  it("defines the correction lifecycle (SPEC §4 R3)", () => {
    expect(ATTENDANCE_CORRECTION_STATUSES).toEqual([
      "PENDING",
      "APPROVED",
      "REJECTED",
    ])
  })

  it("defines the shared ACTIVE / INACTIVE lifecycle", () => {
    expect(ATTENDANCE_STATUSES).toEqual(["ACTIVE", "INACTIVE"])
  })

  it("defines the overtime day types (SPEC §3, R4)", () => {
    expect(ATTENDANCE_DAY_TYPES).toEqual(["WORKDAY", "WEEKLY_OFF", "HOLIDAY"])
  })

  it("defines attendance error codes where keys equal values", () => {
    expect(Object.keys(AttendanceErrorCode).length).toBe(29)
    for (const [key, value] of Object.entries(AttendanceErrorCode)) {
      expect(key).toBe(value)
    }
    expect(AttendanceErrorCode.HR_ATTENDANCE_NOT_FOUND).toBe(
      "HR_ATTENDANCE_NOT_FOUND",
    )
    expect(AttendanceErrorCode.HR_ATTENDANCE_FORBIDDEN).toBe(
      "HR_ATTENDANCE_FORBIDDEN",
    )
    expect(AttendanceErrorCode.HR_ATTENDANCE_MODULE_DISABLED).toBe(
      "HR_ATTENDANCE_MODULE_DISABLED",
    )
    expect(AttendanceErrorCode.HR_ATTENDANCE_ALREADY_CHECKED_IN).toBe(
      "HR_ATTENDANCE_ALREADY_CHECKED_IN",
    )
    expect(AttendanceErrorCode.HR_SHIFT_CODE_CONFLICT).toBe(
      "HR_SHIFT_CODE_CONFLICT",
    )
    expect(AttendanceErrorCode.HR_SHIFT_ASSIGNMENT_OVERLAP).toBe(
      "HR_SHIFT_ASSIGNMENT_OVERLAP",
    )
    expect(AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_ALREADY_DECIDED).toBe(
      "HR_ATTENDANCE_CORRECTION_ALREADY_DECIDED",
    )
    expect(AttendanceErrorCode.HR_ATTENDANCE_CORRECTION_SELF_APPROVAL).toBe(
      "HR_ATTENDANCE_CORRECTION_SELF_APPROVAL",
    )
    expect(AttendanceErrorCode.HR_HOLIDAY_DATE_CONFLICT).toBe(
      "HR_HOLIDAY_DATE_CONFLICT",
    )
    expect(AttendanceErrorCode.HR_OVERTIME_RULE_OVERLAP).toBe(
      "HR_OVERTIME_RULE_OVERLAP",
    )
    expect(AttendanceErrorCode.HR_OVERTIME_RULE_MODULE_DISABLED).toBe(
      "HR_OVERTIME_RULE_MODULE_DISABLED",
    )
  })

  it("defines one audit event per lifecycle action (SPEC §6, H13)", () => {
    expect(ATTENDANCE_RECORD_AUDIT_EVENTS).toEqual({
      CREATED: "hr_attendance.created",
      UPDATED: "hr_attendance.updated",
      CORRECTED: "hr_attendance.corrected",
    })
    expect(SHIFT_AUDIT_EVENTS).toEqual({
      CREATED: "hr_shift.created",
      UPDATED: "hr_shift.updated",
      DELETED: "hr_shift.deleted",
    })
    expect(HOLIDAY_AUDIT_EVENTS).toEqual({
      CREATED: "hr_holiday.created",
      UPDATED: "hr_holiday.updated",
      DELETED: "hr_holiday.deleted",
    })
  })
})
