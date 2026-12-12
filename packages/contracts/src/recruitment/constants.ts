import type { ActivityLogAction } from "../activity-log/index.js"

export const JOB_OPENING_STATUSES = [
  "DRAFT",
  "OPEN",
  "ON_HOLD",
  "FILLED",
  "CLOSED",
] as const
export type JobOpeningStatus = (typeof JOB_OPENING_STATUSES)[number]

export const APPLICANT_STATUSES = ["ACTIVE", "WITHDRAWN"] as const
export type ApplicantStatus = (typeof APPLICANT_STATUSES)[number]

export const APPLICANT_SOURCES = [
  "REFERRAL",
  "WEBSITE",
  "JOB_BOARD",
  "AGENCY",
  "WALK_IN",
  "OTHER",
] as const
export type ApplicantSource = (typeof APPLICANT_SOURCES)[number]

export const APPLICATION_STAGES = [
  "APPLIED",
  "SCREENING",
  "INTERVIEW",
  "OFFER",
  "HIRED",
  "REJECTED",
] as const
export type ApplicationStage = (typeof APPLICATION_STAGES)[number]

export const OFFER_STATUSES = [
  "DRAFT",
  "SENT",
  "ACCEPTED",
  "DECLINED",
  "EXPIRED",
] as const
export type OfferStatus = (typeof OFFER_STATUSES)[number]

export const OFFER_OUTCOMES = ["ACCEPTED", "DECLINED", "EXPIRED"] as const
export type OfferOutcome = (typeof OFFER_OUTCOMES)[number]

/** Stage moves allowed by moveApplication (D-REC-7). REJECTED is terminal. */
export const APPLICATION_STAGE_TRANSITIONS: Record<
  ApplicationStage,
  readonly ApplicationStage[]
> = {
  APPLIED: ["SCREENING", "INTERVIEW", "OFFER", "REJECTED"],
  SCREENING: ["INTERVIEW", "OFFER", "REJECTED"],
  INTERVIEW: ["OFFER", "REJECTED"],
  OFFER: ["HIRED", "REJECTED"],
  HIRED: [],
  REJECTED: [],
} as const

// Audit events (SPEC §8, H13). The action strings are derived from the
// registry (modules/registry.ts). `OFFER_SENSITIVE_READ` is logged once
// per unmasked disclosure of offer terms (D-SEC-1/2, #464).
export const RECRUITMENT_AUDIT_EVENTS = {
  JOB_OPENING_CREATED: "hr_job_opening.created",
  JOB_OPENING_UPDATED: "hr_job_opening.updated",
  JOB_OPENING_OPENED: "hr_job_opening.opened",
  JOB_OPENING_HELD: "hr_job_opening.held",
  JOB_OPENING_FILLED: "hr_job_opening.filled",
  JOB_OPENING_CLOSED: "hr_job_opening.closed",
  JOB_OPENING_DELETED: "hr_job_opening.deleted",
  APPLICANT_CREATED: "hr_applicant.created",
  APPLICANT_UPDATED: "hr_applicant.updated",
  APPLICANT_DELETED: "hr_applicant.deleted",
  APPLICANT_CONSENT_WITHDRAWN: "hr_applicant.consent_withdrawn",
  APPLICATION_CREATED: "hr_application.created",
  APPLICATION_UPDATED: "hr_application.updated",
  APPLICATION_DELETED: "hr_application.deleted",
  APPLICATION_HIRED: "hr_application.hired",
  INTERVIEW_CREATED: "hr_interview.created",
  INTERVIEW_UPDATED: "hr_interview.updated",
  INTERVIEW_DELETED: "hr_interview.deleted",
  INTERVIEW_FEEDBACK_CREATED: "hr_interview_feedback.created",
  OFFER_CREATED: "hr_offer.created",
  OFFER_UPDATED: "hr_offer.updated",
  OFFER_DELETED: "hr_offer.deleted",
  OFFER_APPROVED: "hr_offer.approved",
  OFFER_OUTCOME_RECORDED: "hr_offer.outcome_recorded",
  OFFER_SENSITIVE_READ: "hr_offer.sensitive_read",
} as const satisfies Record<string, ActivityLogAction>

// Limits that back database check constraints
export const JOB_OPENING_DESCRIPTION_MAX_LENGTH = 2000 // ck_hr_job_opening_description_en_len / _ar_len
export const APPLICANT_FULL_NAME_MIN_LENGTH = 1
export const APPLICANT_FULL_NAME_MAX_LENGTH = 150 // ck_hr_applicant_full_name_len
export const APPLICANT_EMAIL_MAX_LENGTH = 254 // ck_hr_applicant_email_len
export const APPLICANT_PHONE_MIN_DIGITS = 3
export const APPLICANT_PHONE_MAX_LENGTH = 32 // ck_hr_applicant_phone_len
export const APPLICATION_REJECTION_REASON_MAX_LENGTH = 500 // ck_hr_application_rejection_reason_len
export const INTERVIEW_FEEDBACK_NOTES_MAX_LENGTH = 2000 // ck_hr_interview_feedback_notes_len
export const INTERVIEW_FEEDBACK_SCORE_MIN = 1
export const INTERVIEW_FEEDBACK_SCORE_MAX = 5
export const OFFER_TERMS_NOTE_MAX_LENGTH = 2000 // ck_hr_offer_terms_note_len

// Query & pagination constants
export const RECRUITMENT_DEFAULT_PAGE = 1
export const RECRUITMENT_DEFAULT_PAGE_SIZE = 20
export const RECRUITMENT_MAX_PAGE_SIZE = 100
export const RECRUITMENT_SEARCH_MAX_LENGTH = 100
export const RECRUITMENT_OPTION_DEFAULT_LIMIT = 20
export const RECRUITMENT_OPTION_MAX_LIMIT = 50

/** Retention batch (D-REC-6, D-REC-27): max rows anonymised per run. */
export const RECRUITMENT_RETENTION_BATCH_LIMIT = 100
