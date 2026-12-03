import type { ActivityLogAction } from "../activity-log/index.js"

/**
 * Attendance record lifecycle (SPEC §4 R2, R3). A record starts OPEN at
 * check-in, becomes CLOSED at check-out (computed fields stored, never
 * recomputed from the live shift), and becomes CORRECTED only through an
 * approved correction (the original values are kept, H8).
 */
export const ATTENDANCE_RECORD_STATUSES = [
  "OPEN",
  "CLOSED",
  "CORRECTED",
] as const
export type AttendanceRecordStatus =
  (typeof ATTENDANCE_RECORD_STATUSES)[number]

/**
 * Clock-in source (attendance SPEC §3). D-HR-5 approves only web + mobile
 * manual clocking in v1: WEB / MOBILE are the clock-in channels. MANUAL
 * rows come from manager-entered corrections and IMPORT rows from the
 * import-export platform — the values exist as data, but no biometric
 * device or GPS ingestion is built in this module.
 */
export const ATTENDANCE_SOURCES = [
  "WEB",
  "MOBILE",
  "MANUAL",
  "IMPORT",
] as const
export type AttendanceSource = (typeof ATTENDANCE_SOURCES)[number]

/**
 * Correction lifecycle (SPEC §4 R3, H12). A correction is decided once;
 * nobody approves their own request. PENDING corrections block disabling
 * the module (SPEC §8 AC5).
 */
export const ATTENDANCE_CORRECTION_STATUSES = [
  "PENDING",
  "APPROVED",
  "REJECTED",
] as const
export type AttendanceCorrectionStatus =
  (typeof ATTENDANCE_CORRECTION_STATUSES)[number]

/** The decision an approver records on a correction. */
export const ATTENDANCE_CORRECTION_DECISIONS = [
  "APPROVED",
  "REJECTED",
] as const
export type AttendanceCorrectionDecision =
  (typeof ATTENDANCE_CORRECTION_DECISIONS)[number]

/**
 * Shared ACTIVE / INACTIVE lifecycle for shifts, holiday calendars,
 * holidays and overtime rules (org-structure precedent: statuses are
 * ACTIVE / INACTIVE only, no DRAFT). INACTIVE is how a referenced item
 * is retired instead of deleted.
 */
export const ATTENDANCE_STATUSES = ["ACTIVE", "INACTIVE"] as const
export type AttendanceStatus = (typeof ATTENDANCE_STATUSES)[number]

/**
 * Day type an overtime rule applies to (SPEC §3: "multiplier by day
 * type"). The multiplier and caps live in the rule row as data (R4 / H9),
 * never as constants — this enum only names the day types.
 */
export const ATTENDANCE_DAY_TYPES = [
  "WORKDAY",
  "WEEKLY_OFF",
  "HOLIDAY",
] as const
export type AttendanceDayType = (typeof ATTENDANCE_DAY_TYPES)[number]

/**
 * Weekday numbers for `weekly_off_days` (0 = Sunday … 6 = Saturday,
 * matching `Date.getDay()`).
 */
export const ATTENDANCE_WEEKDAYS = [0, 1, 2, 3, 4, 5, 6] as const
export type AttendanceWeekday = (typeof ATTENDANCE_WEEKDAYS)[number]

// Audit events (SPEC §6, H13). The action strings are derived from the
// registry (modules/registry.ts), so only registry events may appear
// here — `as const satisfies Record<string, ActivityLogAction>` would
// fail typecheck otherwise. Approving a correction logs
// `hr_attendance.corrected` (REGISTRY.md §4 event note); `read_all` has
// no event, like `read` and `read_sensitive` (D-HR-21 log not built,
// D-EMP-3). Holiday calendars, overtime rules and corrections have
// their own no-sidebar MODULES entries (hr_branch / hr_grade
// precedent, server phase of #466), so their events typecheck here.
// A correction request logs `hr_attendance_correction.created`; a
// rejection logs `hr_attendance_correction.updated`; an approval logs
// `hr_attendance.corrected` on the record (see above), not on the
// correction — the record is what changed.
export const ATTENDANCE_RECORD_AUDIT_EVENTS = {
  CREATED: "hr_attendance.created",
  UPDATED: "hr_attendance.updated",
  CORRECTED: "hr_attendance.corrected",
} as const satisfies Record<string, ActivityLogAction>

export const SHIFT_AUDIT_EVENTS = {
  CREATED: "hr_shift.created",
  UPDATED: "hr_shift.updated",
  DELETED: "hr_shift.deleted",
} as const satisfies Record<string, ActivityLogAction>

export const HOLIDAY_AUDIT_EVENTS = {
  CREATED: "hr_holiday.created",
  UPDATED: "hr_holiday.updated",
  DELETED: "hr_holiday.deleted",
} as const satisfies Record<string, ActivityLogAction>

export const HOLIDAY_CALENDAR_AUDIT_EVENTS = {
  CREATED: "hr_holiday_calendar.created",
  UPDATED: "hr_holiday_calendar.updated",
  DELETED: "hr_holiday_calendar.deleted",
} as const satisfies Record<string, ActivityLogAction>

export const OVERTIME_RULE_AUDIT_EVENTS = {
  CREATED: "hr_overtime_rule.created",
  UPDATED: "hr_overtime_rule.updated",
  DELETED: "hr_overtime_rule.deleted",
} as const satisfies Record<string, ActivityLogAction>

export const ATTENDANCE_CORRECTION_AUDIT_EVENTS = {
  CREATED: "hr_attendance_correction.created",
  UPDATED: "hr_attendance_correction.updated",
} as const satisfies Record<string, ActivityLogAction>

// Limits that back database check constraints
export const ATTENDANCE_SHIFT_CODE_MIN_LENGTH = 1
export const ATTENDANCE_SHIFT_CODE_MAX_LENGTH = 32 // ck_hr_shift_code_len
export const ATTENDANCE_NAME_MIN_LENGTH = 1
export const ATTENDANCE_NAME_MAX_LENGTH = 150 // ck_hr_shift_name_len, ck_hr_holiday_name_len
export const ATTENDANCE_HOLIDAY_CALENDAR_CODE_MIN_LENGTH = 1
export const ATTENDANCE_HOLIDAY_CALENDAR_CODE_MAX_LENGTH = 32 // ck_hr_holiday_calendar_code_len
export const ATTENDANCE_CORRECTION_REASON_MIN_LENGTH = 1
export const ATTENDANCE_CORRECTION_REASON_MAX_LENGTH = 500 // ck_hr_attendance_correction_reason_len
export const ATTENDANCE_DECISION_NOTE_MAX_LENGTH = 500 // ck_hr_attendance_correction_decision_note_len
export const ATTENDANCE_MINUTES_MIN = 0
/** Minutes in a day: the upper bound for break / grace minutes. */
export const ATTENDANCE_MINUTES_PER_DAY = 1440
/** Overtime multipliers must be above this (a 0 multiplier pays nothing). */
export const ATTENDANCE_OVERTIME_MULTIPLIER_MIN = 0

// Query & pagination constants
export const ATTENDANCE_DEFAULT_PAGE = 1
export const ATTENDANCE_DEFAULT_PAGE_SIZE = 20
export const ATTENDANCE_MAX_PAGE_SIZE = 100
export const ATTENDANCE_SEARCH_MAX_LENGTH = 100
export const ATTENDANCE_OPTION_DEFAULT_LIMIT = 20
export const ATTENDANCE_OPTION_MAX_LIMIT = 50
