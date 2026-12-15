import type { ActivityLogAction } from "../activity-log/index.js"

// Training and certifications (HR 11, #475). Statuses and limits are
// proposals D-TRN-1..16 (design package, #475 comment 7617366189),
// implemented as defaults pending rotation review. Nothing here is a
// statutory figure: `mandatory` and reminder lead times are org data.

export const COURSE_STATUSES = ["ACTIVE", "ARCHIVED"] as const
export type CourseStatus = (typeof COURSE_STATUSES)[number]

export const TRAINING_SESSION_STATUSES = [
  "DRAFT",
  "SCHEDULED",
  "COMPLETED",
  "CANCELLED",
] as const
export type TrainingSessionStatus =
  (typeof TRAINING_SESSION_STATUSES)[number]

export const ENROLLMENT_STATUSES = [
  "ENROLLED",
  "ATTENDED",
  "ABSENT",
  "CANCELLED",
] as const
export type EnrollmentStatus = (typeof ENROLLMENT_STATUSES)[number]

export const ENROLLMENT_RESULTS = ["PASSED", "FAILED"] as const
export type EnrollmentResult = (typeof ENROLLMENT_RESULTS)[number]

/**
 * Derived certification validity (D-TRN-6): computed in the
 * organization time zone from expires_on / revoked_at, never stored.
 * EXPIRING = expires within the largest reminder lead time.
 */
export const CERTIFICATION_VALIDITIES = [
  "REVOKED",
  "EXPIRED",
  "EXPIRING",
  "VALID",
  "NO_EXPIRY",
] as const
export type CertificationValidity =
  (typeof CERTIFICATION_VALIDITIES)[number]

export const CERTIFICATION_REMINDER_STATUSES = [
  "PENDING",
  "SENT",
  "CANCELLED",
] as const
export type CertificationReminderStatus =
  (typeof CERTIFICATION_REMINDER_STATUSES)[number]

/** Enrollment statuses that consume a seat (D-TRN-4, AC1). */
export const ENROLLMENT_SEAT_CONSUMING_STATUSES = [
  "ENROLLED",
  "ATTENDED",
] as const

/** Non-cancelled enrollment statuses: the duplicate guard (D-TRN-4). */
export const ENROLLMENT_ACTIVE_STATUSES = [
  "ENROLLED",
  "ATTENDED",
  "ABSENT",
] as const

/** Session statuses that can block disabling when in the future (D-TRN-12). */
export const TRAINING_SESSION_BLOCKING_STATUSES = [
  "DRAFT",
  "SCHEDULED",
] as const

/**
 * Unset default reminder lead times in days (D-TRN-11, question 1 for
 * rotation): the settings port returns null until an org setting
 * exists, and the service falls back to this list. Org-editable data,
 * never a statutory figure.
 */
export const TRAINING_REMINDER_DEFAULT_LEAD_DAYS = [30, 7] as const

// Audit events (D-TRN-13, H13). The action strings are derived from
// the registry (modules/registry.ts) once the training resources land;
// shipped names are permanent. No sensitive values in metadata.
export const TRAINING_AUDIT_EVENTS = {
  COURSE_CREATED: "hr_course.created",
  COURSE_UPDATED: "hr_course.updated",
  COURSE_DELETED: "hr_course.deleted",
  SESSION_CREATED: "hr_training_session.created",
  SESSION_UPDATED: "hr_training_session.updated",
  SESSION_DELETED: "hr_training_session.deleted",
  SESSION_CANCELLED: "hr_training_session.cancelled",
  ENROLLMENT_CREATED: "hr_enrollment.created",
  ENROLLMENT_UPDATED: "hr_enrollment.updated",
  ENROLLMENT_DELETED: "hr_enrollment.deleted",
  ENROLLMENT_CANCELLED: "hr_enrollment.cancelled",
  CERTIFICATION_CREATED: "hr_certification.created",
  CERTIFICATION_UPDATED: "hr_certification.updated",
  CERTIFICATION_DELETED: "hr_certification.deleted",
  CERTIFICATION_REVOKED: "hr_certification.revoked",
  CERTIFICATION_REMINDER_CREATED: "hr_certification.reminder_created",
} as const satisfies Record<string, ActivityLogAction>

// Limits that back database check constraints (single source: the DB
// schema and the Zod schemas both import these).
export const COURSE_CODE_MIN_LENGTH = 1
export const COURSE_CODE_MAX_LENGTH = 50 // ck_hr_course_code_len
export const COURSE_NAME_MIN_LENGTH = 1
export const COURSE_NAME_MAX_LENGTH = 200 // ck_hr_course_name_en_len, ck_hr_course_name_ar_len
export const COURSE_DESCRIPTION_MAX_LENGTH = 2000 // ck_hr_course_description_en_len, ck_hr_course_description_ar_len
export const COURSE_DURATION_MINUTES_MIN = 1
export const COURSE_DURATION_MINUTES_MAX = 100000 // ck_hr_course_duration_minutes
export const COURSE_PROVIDER_NAME_MAX_LENGTH = 200 // ck_hr_course_provider_name_len
export const COURSE_VALIDITY_MONTHS_MIN = 1
export const COURSE_VALIDITY_MONTHS_MAX = 600 // ck_hr_course_validity_months
export const TRAINING_SESSION_TITLE_MAX_LENGTH = 200 // ck_hr_training_session_title_en_len, ck_hr_training_session_title_ar_len
export const TRAINING_SESSION_LOCATION_MAX_LENGTH = 200 // ck_hr_training_session_location_len
export const TRAINING_SESSION_TRAINER_NAME_MAX_LENGTH = 200 // ck_hr_training_session_trainer_name_len
export const TRAINING_SESSION_CAPACITY_MIN = 1
export const TRAINING_SESSION_CAPACITY_MAX = 100000 // ck_hr_training_session_capacity
export const ENROLLMENT_NOTES_MAX_LENGTH = 2000 // ck_hr_enrollment_notes_len
export const CERTIFICATION_NAME_MAX_LENGTH = 200 // ck_hr_certification_name_en_len, ck_hr_certification_name_ar_len
export const CERTIFICATION_NUMBER_MAX_LENGTH = 100 // ck_hr_certification_number_len
export const CERTIFICATION_REVOKED_REASON_MAX_LENGTH = 2000 // ck_hr_certification_revoked_reason_len
export const CERTIFICATION_REMINDER_LEAD_DAYS_MIN = 0
export const CERTIFICATION_REMINDER_LEAD_DAYS_MAX = 365 // ck_hr_certification_reminder_lead_days

// Query & pagination constants
export const TRAINING_DEFAULT_PAGE = 1
export const TRAINING_DEFAULT_PAGE_SIZE = 20
export const TRAINING_MAX_PAGE_SIZE = 100
export const TRAINING_SEARCH_MAX_LENGTH = 100
export const TRAINING_OPTION_DEFAULT_LIMIT = 20
export const TRAINING_OPTION_MAX_LIMIT = 50
