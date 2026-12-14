import type { PermissionKey } from "@avuny/contracts"

/**
 * Recruitment permission keys (HR 08, #472). Resource parts are kebab-case,
 * like leave ("list:hr-leave-request"); the registry resources are
 * hr_job_opening / hr_applicant / hr_application / hr_interview /
 * hr_interview_feedback / hr_offer (SPEC §5, NAV.md §2 items 16-17).
 * NAV.md and REGISTRY.md write the keys with underscores
 * (`list:hr_job_opening`); the code precedent wins (D-REC-3).
 *
 * Openings change status only through the lifecycle endpoints (open /
 * hold / fill / close), which are event-only actions in the registry
 * (lead disqualify/reopen precedent): their endpoints check
 * `update:hr-job-opening`. Applications move only through `move` and
 * hire only through `hire` (D-REC-7, D-REC-8): `move` is event-only
 * under `update:hr-application`; `hire` is grantable. Feedback has no
 * update or delete key of its own: one row per interviewer per interview,
 * history (D-REC-22). Offer terms are sensitive (D-REC-4):
 * `read_sensitive:hr-offer` gates the terms; every unmasked
 * disclosure is logged as `hr_offer.sensitive_read` (#464).
 */
export const RECRUITMENT_PERMISSIONS = {
  JOB_OPENING_LIST: "list:hr-job-opening",
  JOB_OPENING_CREATE: "create:hr-job-opening",
  JOB_OPENING_READ: "read:hr-job-opening",
  JOB_OPENING_UPDATE: "update:hr-job-opening",
  JOB_OPENING_DELETE: "delete:hr-job-opening",
  JOB_OPENING_READ_ALL: "read_all:hr-job-opening",
  APPLICANT_LIST: "list:hr-applicant",
  APPLICANT_CREATE: "create:hr-applicant",
  APPLICANT_READ: "read:hr-applicant",
  APPLICANT_UPDATE: "update:hr-applicant",
  APPLICANT_DELETE: "delete:hr-applicant",
  APPLICANT_EXPORT: "export:hr-applicant",
  APPLICANT_READ_ALL: "read_all:hr-applicant",
  APPLICATION_LIST: "list:hr-application",
  APPLICATION_CREATE: "create:hr-application",
  APPLICATION_READ: "read:hr-application",
  APPLICATION_UPDATE: "update:hr-application",
  APPLICATION_DELETE: "delete:hr-application",
  APPLICATION_HIRE: "hire:hr-application",
  APPLICATION_READ_ALL: "read_all:hr-application",
  INTERVIEW_LIST: "list:hr-interview",
  INTERVIEW_CREATE: "create:hr-interview",
  INTERVIEW_READ: "read:hr-interview",
  INTERVIEW_UPDATE: "update:hr-interview",
  INTERVIEW_DELETE: "delete:hr-interview",
  INTERVIEW_READ_ALL: "read_all:hr-interview",
  INTERVIEW_FEEDBACK_LIST: "list:hr-interview-feedback",
  INTERVIEW_FEEDBACK_CREATE: "create:hr-interview-feedback",
  INTERVIEW_FEEDBACK_READ: "read:hr-interview-feedback",
  INTERVIEW_FEEDBACK_READ_ALL: "read_all:hr-interview-feedback",
  OFFER_LIST: "list:hr-offer",
  OFFER_CREATE: "create:hr-offer",
  OFFER_READ: "read:hr-offer",
  OFFER_UPDATE: "update:hr-offer",
  OFFER_DELETE: "delete:hr-offer",
  OFFER_APPROVE: "approve:hr-offer",
  OFFER_READ_SENSITIVE: "read_sensitive:hr-offer",
  OFFER_READ_ALL: "read_all:hr-offer",
} as const satisfies Record<string, PermissionKey>
