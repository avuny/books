import { AttendanceErrorCode } from "@avuny/contracts/attendance"
import type { ErrorMeta } from "@avuny/utils"

export { AttendanceErrorCode }

/**
 * HTTP metadata for every Attendance domain error. Statuses follow the
 * lead precedent (lead.errors.ts) and the intended statuses recorded
 * in the contracts errors file: not-found 404, module disabled and
 * scope/self-approval denials 403, conflicts 409, semantically
 * unusable input 422.
 */
export const attendanceErrorsHttpMap = {
  HR_ATTENDANCE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Attendance not found",
  },
  HR_ATTENDANCE_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this attendance action",
  },
  HR_ATTENDANCE_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Attendance is disabled for this organization",
  },
  HR_ATTENDANCE_RECORD_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Attendance record not found",
  },
  HR_ATTENDANCE_ALREADY_CHECKED_IN: {
    statusCode: 409,
    responseMessage:
      "This employee already has an open check-in for this work date",
  },
  HR_ATTENDANCE_RECORD_NOT_OPEN: {
    statusCode: 422,
    responseMessage: "This attendance record is no longer open",
  },
  HR_ATTENDANCE_RECORD_CLOSED: {
    statusCode: 409,
    responseMessage:
      "A closed record can only change through an approved correction",
  },
  HR_ATTENDANCE_CHECK_OUT_BEFORE_CHECK_IN: {
    statusCode: 422,
    responseMessage: "Check-out must be after check-in",
  },
  HR_SHIFT_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Shift not found",
  },
  HR_SHIFT_CODE_CONFLICT: {
    statusCode: 409,
    responseMessage: "A shift with this code already exists",
  },
  HR_SHIFT_REFERENCED: {
    statusCode: 409,
    responseMessage: "This shift is still assigned to employees",
  },
  HR_SHIFT_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Shifts are disabled for this organization",
  },
  HR_SHIFT_ASSIGNMENT_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Shift assignment not found",
  },
  HR_SHIFT_ASSIGNMENT_OVERLAP: {
    statusCode: 409,
    responseMessage:
      "This assignment overlaps an existing assignment for the employee",
  },
  HR_SHIFT_ASSIGNMENT_EMPLOYEE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Employee not found",
  },
  HR_SHIFT_ASSIGNMENT_SHIFT_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Shift not found",
  },
  HR_ATTENDANCE_CORRECTION_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Correction request not found",
  },
  HR_ATTENDANCE_CORRECTION_ALREADY_DECIDED: {
    statusCode: 409,
    responseMessage: "This correction request has already been decided",
  },
  HR_ATTENDANCE_CORRECTION_SELF_APPROVAL: {
    statusCode: 403,
    responseMessage: "You cannot approve your own correction request",
  },
  HR_ATTENDANCE_CORRECTION_RECORD_NOT_CLOSED: {
    statusCode: 409,
    responseMessage:
      "Corrections can only be requested for closed records",
  },
  HR_HOLIDAY_CALENDAR_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Holiday calendar not found",
  },
  HR_HOLIDAY_CALENDAR_CODE_CONFLICT: {
    statusCode: 409,
    responseMessage: "A holiday calendar with this code already exists",
  },
  HR_HOLIDAY_CALENDAR_REFERENCED: {
    statusCode: 409,
    responseMessage: "This calendar still has holidays",
  },
  HR_HOLIDAY_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Holiday not found",
  },
  HR_HOLIDAY_DATE_CONFLICT: {
    statusCode: 409,
    responseMessage:
      "A holiday already exists on this date in this calendar",
  },
  HR_HOLIDAY_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Holidays are disabled for this organization",
  },
  HR_OVERTIME_RULE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Overtime rule not found",
  },
  HR_OVERTIME_RULE_OVERLAP: {
    statusCode: 409,
    responseMessage:
      "An overtime rule already covers this day type for these dates",
  },
  HR_OVERTIME_RULE_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Overtime rules are disabled for this organization",
  },
} as const satisfies Record<AttendanceErrorCode, ErrorMeta>
