import { hasPermission, type PermissionSnapshot } from "@avuny/contracts"

import type {
  AttendanceAbilities,
  AttendanceCorrectionAbilities,
  AttendanceRecordAbilities,
  ResourceAbilities,
} from "../types.js"

/**
 * Pure permission derivation for the attendance UI. Hiding is cosmetic
 * only; the server enforces every permission. One derivation per
 * resource so each screen only asks about its own resource.
 *
 * Keys are the hyphenated route form (`list:hr-attendance`), matching
 * the server's `ATTENDANCE_PERMISSIONS` constants; `hasPermission`
 * parses them back to the snake_case resource tokens. Shift
 * assignments have no registry resource of their own — the server
 * guards them with the `hr-shift` keys, so the web derives assignment
 * abilities from the shift resource too.
 */
export function deriveAttendanceRecordAbilities(
  snapshot: PermissionSnapshot,
): AttendanceRecordAbilities {
  return {
    canList: hasPermission(snapshot, "list:hr-attendance"),
    canCreate: hasPermission(snapshot, "create:hr-attendance"),
    canRead: hasPermission(snapshot, "read:hr-attendance"),
    canUpdate: hasPermission(snapshot, "update:hr-attendance"),
    canDelete: false,
    canReadSensitive: false,
    canApproveCorrection: hasPermission(
      snapshot,
      "approve_correction:hr-attendance",
    ),
    canReadAll: hasPermission(snapshot, "read_all:hr-attendance"),
  }
}

export function deriveAttendanceCorrectionAbilities(
  snapshot: PermissionSnapshot,
): AttendanceCorrectionAbilities {
  return {
    canList: hasPermission(snapshot, "list:hr-attendance-correction"),
    canCreate: hasPermission(snapshot, "create:hr-attendance-correction"),
    canRead: hasPermission(snapshot, "read:hr-attendance-correction"),
    canApproveCorrection: hasPermission(
      snapshot,
      "approve_correction:hr-attendance",
    ),
  }
}

export function deriveShiftAbilities(
  snapshot: PermissionSnapshot,
): ResourceAbilities {
  return {
    canList: hasPermission(snapshot, "list:hr-shift"),
    canCreate: hasPermission(snapshot, "create:hr-shift"),
    canRead: hasPermission(snapshot, "read:hr-shift"),
    canUpdate: hasPermission(snapshot, "update:hr-shift"),
    canDelete: hasPermission(snapshot, "delete:hr-shift"),
    canReadSensitive: false,
  }
}

/** Assignments are guarded server-side by the `hr-shift` keys. */
export function deriveShiftAssignmentAbilities(
  snapshot: PermissionSnapshot,
): ResourceAbilities {
  return deriveShiftAbilities(snapshot)
}

export function deriveHolidayCalendarAbilities(
  snapshot: PermissionSnapshot,
): ResourceAbilities {
  return {
    canList: hasPermission(snapshot, "list:hr-holiday-calendar"),
    canCreate: hasPermission(snapshot, "create:hr-holiday-calendar"),
    canRead: hasPermission(snapshot, "read:hr-holiday-calendar"),
    canUpdate: hasPermission(snapshot, "update:hr-holiday-calendar"),
    canDelete: hasPermission(snapshot, "delete:hr-holiday-calendar"),
    canReadSensitive: false,
  }
}

export function deriveHolidayAbilities(
  snapshot: PermissionSnapshot,
): ResourceAbilities {
  return {
    canList: hasPermission(snapshot, "list:hr-holiday"),
    canCreate: hasPermission(snapshot, "create:hr-holiday"),
    canRead: hasPermission(snapshot, "read:hr-holiday"),
    canUpdate: hasPermission(snapshot, "update:hr-holiday"),
    canDelete: hasPermission(snapshot, "delete:hr-holiday"),
    canReadSensitive: false,
  }
}

export function deriveOvertimeRuleAbilities(
  snapshot: PermissionSnapshot,
): ResourceAbilities {
  return {
    canList: hasPermission(snapshot, "list:hr-overtime-rule"),
    canCreate: hasPermission(snapshot, "create:hr-overtime-rule"),
    canRead: hasPermission(snapshot, "read:hr-overtime-rule"),
    canUpdate: hasPermission(snapshot, "update:hr-overtime-rule"),
    canDelete: hasPermission(snapshot, "delete:hr-overtime-rule"),
    canReadSensitive: false,
  }
}

export function deriveAttendanceAbilities(
  snapshot: PermissionSnapshot,
): AttendanceAbilities {
  return {
    attendance: deriveAttendanceRecordAbilities(snapshot),
    correction: deriveAttendanceCorrectionAbilities(snapshot),
    shift: deriveShiftAbilities(snapshot),
    shiftAssignment: deriveShiftAssignmentAbilities(snapshot),
    holidayCalendar: deriveHolidayCalendarAbilities(snapshot),
    holiday: deriveHolidayAbilities(snapshot),
    overtimeRule: deriveOvertimeRuleAbilities(snapshot),
  }
}
