import type {
  AttendanceCorrectionDecision,
  AttendanceCorrectionDto,
  AttendanceCorrectionOffsetListResponse,
  AttendanceCorrectionStatus,
  AttendanceDayType,
  AttendanceRecordDto,
  AttendanceRecordOffsetListResponse,
  AttendanceRecordStatus,
  AttendanceSource,
  AttendanceStatus,
  ClockInInput,
  ClockOutInput,
  CreateAttendanceCorrectionInput,
  CreateHolidayCalendarInput,
  CreateHolidayInput,
  CreateOvertimeRuleInput,
  CreateShiftAssignmentInput,
  CreateShiftInput,
  DecideAttendanceCorrectionInput,
  DecideAttendanceCorrectionResponse,
  DeleteHolidayCalendarResponse,
  DeleteHolidayResponse,
  DeleteOvertimeRuleResponse,
  DeleteShiftAssignmentResponse,
  DeleteShiftResponse,
  HolidayCalendarDto,
  HolidayCalendarOffsetListResponse,
  HolidayCalendarOptionDto,
  HolidayDto,
  HolidayOffsetListResponse,
  OvertimeRuleDto,
  OvertimeRuleOffsetListResponse,
  ShiftAssignmentDto,
  ShiftAssignmentOffsetListResponse,
  ShiftDto,
  ShiftOffsetListResponse,
  ShiftOptionDto,
  UpdateHolidayCalendarInput,
  UpdateHolidayInput,
  UpdateOvertimeRuleInput,
  UpdateShiftAssignmentInput,
  UpdateShiftInput,
} from "@avuny/contracts/attendance"
import {
  ATTENDANCE_CORRECTION_STATUSES,
  ATTENDANCE_DAY_TYPES,
  ATTENDANCE_RECORD_STATUSES,
  ATTENDANCE_SOURCES,
  ATTENDANCE_STATUSES,
} from "@avuny/contracts/attendance"

export type {
  AttendanceCorrectionDecision,
  AttendanceCorrectionDto,
  AttendanceCorrectionOffsetListResponse,
  AttendanceCorrectionStatus,
  AttendanceDayType,
  AttendanceRecordDto,
  AttendanceRecordOffsetListResponse,
  AttendanceRecordStatus,
  AttendanceSource,
  AttendanceStatus,
  ClockInInput,
  ClockOutInput,
  CreateAttendanceCorrectionInput,
  CreateHolidayCalendarInput,
  CreateHolidayInput,
  CreateOvertimeRuleInput,
  CreateShiftAssignmentInput,
  CreateShiftInput,
  DecideAttendanceCorrectionInput,
  DecideAttendanceCorrectionResponse,
  DeleteHolidayCalendarResponse,
  DeleteHolidayResponse,
  DeleteOvertimeRuleResponse,
  DeleteShiftAssignmentResponse,
  DeleteShiftResponse,
  HolidayCalendarDto,
  HolidayCalendarOffsetListResponse,
  HolidayCalendarOptionDto,
  HolidayDto,
  HolidayOffsetListResponse,
  OvertimeRuleDto,
  OvertimeRuleOffsetListResponse,
  ShiftAssignmentDto,
  ShiftAssignmentOffsetListResponse,
  ShiftDto,
  ShiftOffsetListResponse,
  ShiftOptionDto,
  UpdateHolidayCalendarInput,
  UpdateHolidayInput,
  UpdateOvertimeRuleInput,
  UpdateShiftAssignmentInput,
  UpdateShiftInput,
}
export {
  ATTENDANCE_CORRECTION_STATUSES,
  ATTENDANCE_DAY_TYPES,
  ATTENDANCE_RECORD_STATUSES,
  ATTENDANCE_SOURCES,
  ATTENDANCE_STATUSES,
}

// Contract surface, aligned to the backend (`@avuny/contracts/
// attendance` schemas.ts, 2026-12-02 — the backend is the authority;
// if a name or field differs there, this file is the single place to
// align — the web never redefines a shape):
// - ShiftDto: id, orgId, code, nameEn, nameAr, startTime / endTime
//   (HH:mm), breakMinutes, graceMinutes, crossesMidnight,
//   weeklyOffDays (number[], 0 = Sunday), status ACTIVE | INACTIVE,
//   createdAt, updatedAt, deletedAt (string | null). Codes are
//   client-supplied, unique per org.
// - ShiftAssignmentDto: id, orgId, employeeId, shiftId, effectiveFrom
//   (YYYY-MM-DD), effectiveTo (YYYY-MM-DD | null, open-ended),
//   createdAt, updatedAt, deletedAt.
// - AttendanceRecordDto: id, orgId, employeeId, workDate (YYYY-MM-DD,
//   organization time zone, H3), checkInAt (datetime),
//   checkOutAt (datetime | null), source WEB | MOBILE | MANUAL | IMPORT,
//   status OPEN | CLOSED | CORRECTED, shiftId (string | null, the shift
//   in force on the work date, snapshotted at close), lateMinutes /
//   earlyMinutes / workedMinutes / overtimeMinutes (number | null —
//   null while OPEN, stored at close, R2), createdAt, updatedAt,
//   deletedAt. Records are never deleted: a closed record changes only
//   through an approved correction (R3).
// - AttendanceCorrectionDto: id, orgId, recordId, requestedBy,
//   reason, proposedCheckInAt / proposedCheckOutAt (datetime | null),
//   proposedWorkDate (YYYY-MM-DD | null), status PENDING | APPROVED |
//   REJECTED, decidedBy / decidedAt / decisionNote (nullable),
//   createdAt, updatedAt, deletedAt.
// - HolidayCalendarDto: id, orgId, code, nameEn, nameAr, branchId
//   (string | null — null = whole organization), status,
//   createdAt, updatedAt, deletedAt.
// - HolidayDto: id, orgId, calendarId, date (YYYY-MM-DD), nameEn,
//   nameAr, paid, createdAt, updatedAt, deletedAt.
// - OvertimeRuleDto: id, orgId, dayType WORKDAY | WEEKLY_OFF | HOLIDAY,
//   multiplier (number, rule data — never a constant, R4 / H9),
//   dailyCapMinutes / monthlyCapMinutes (number | null, null = no cap),
//   effectiveFrom, effectiveTo (string | null), createdAt, updatedAt,
//   deletedAt.
// - Lists are offset-paginated `{ items, page, pageSize, total }`;
//   options are cursor-paginated `{ items, nextCursor }`.

// UI-only types live here, never in the contracts.

/** List tab scope: every record, or one status. */
export type AttendanceRecordScope = "all" | AttendanceRecordStatus

/** List tab scope for shifts / calendars: every record, or one status. */
export type AttendanceStatusScope = "all" | AttendanceStatus

/** List tab scope for overtime rules: every rule, or one day type. */
export type OvertimeRuleScope = "all" | AttendanceDayType

/** List tab scope for corrections: every request, or one status. */
export type AttendanceCorrectionScope = "all" | AttendanceCorrectionStatus

/**
 * What the signed-in user may do with one attendance resource; used
 * ONLY to show/hide UI. The server enforces every permission.
 */
export interface ResourceAbilities {
  canList: boolean
  canCreate: boolean
  canRead: boolean
  canUpdate: boolean
  canDelete: boolean
  canReadSensitive: boolean
}

/** Attendance-record abilities: the base set plus the two extra verbs. */
export interface AttendanceRecordAbilities extends ResourceAbilities {
  /** `approve_correction:hr-attendance` — decide a correction. */
  canApproveCorrection: boolean
  /** `read_all:hr-attendance` — see every employee's records. */
  canReadAll: boolean
}

/** Correction abilities: corrections are requested, read and decided — never edited or deleted. */
export interface AttendanceCorrectionAbilities {
  canList: boolean
  canCreate: boolean
  canRead: boolean
  canApproveCorrection: boolean
}

/** Abilities for every attendance resource, keyed by resource. */
export interface AttendanceAbilities {
  attendance: AttendanceRecordAbilities
  correction: AttendanceCorrectionAbilities
  shift: ResourceAbilities
  shiftAssignment: ResourceAbilities
  holidayCalendar: ResourceAbilities
  holiday: ResourceAbilities
  overtimeRule: ResourceAbilities
}

/** One month of the timesheet, keyed `YYYY-MM`. */
export interface TimesheetMonth {
  year: number
  /** 1-based month (1 = January). */
  month: number
}
