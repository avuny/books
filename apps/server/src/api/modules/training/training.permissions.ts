import type { PermissionKey } from "@avuny/contracts"

/**
 * Training permission keys (HR 11, #475, D-TRN-1). Resource parts are
 * kebab-case, like performance ("list:hr-goal") and recruitment
 * ("list:hr-job-opening"); the registry resources are hr_course /
 * hr_training_session / hr_enrollment / hr_certification (REGISTRY.md,
 * NAV.md). NAV.md and REGISTRY.md originally wrote the keys with
 * underscores (`list:hr_course`); the code precedent wins (D-REC-3)
 * and the docs rows were corrected in R1.
 *
 * Keys: each of the four resources is list + CRUD. There is no
 * `read_sensitive` for training (D-TRN-14): certificates are not H7
 * sensitive and the certificate number is detail-only by DTO shape,
 * not by masking. The registry `cancel` (session/enrollment),
 * `revoke` and `reminder_created` (certification) actions are
 * event-only audit names (D-TRN-13), not grantable, so they have no
 * keys here: lifecycle moves ride PATCH under the update key.
 * Reminder rows are nested (no registry resource, D-TRN-11): listing
 * them checks `list:hr-certification` and the manual reminder run
 * checks `update:hr-certification`. Mandatory gaps check both
 * `list:hr-course` and `list:hr-certification` (D-TRN-9).
 * My-certificates checks `read:hr-certification` (performance
 * my-goals precedent) and is inherently own-scoped (D-TRN-8).
 */
export const TRAINING_PERMISSIONS = {
  COURSE_LIST: "list:hr-course",
  COURSE_CREATE: "create:hr-course",
  COURSE_READ: "read:hr-course",
  COURSE_UPDATE: "update:hr-course",
  COURSE_DELETE: "delete:hr-course",
  SESSION_LIST: "list:hr-training-session",
  SESSION_CREATE: "create:hr-training-session",
  SESSION_READ: "read:hr-training-session",
  SESSION_UPDATE: "update:hr-training-session",
  SESSION_DELETE: "delete:hr-training-session",
  ENROLLMENT_LIST: "list:hr-enrollment",
  ENROLLMENT_CREATE: "create:hr-enrollment",
  ENROLLMENT_READ: "read:hr-enrollment",
  ENROLLMENT_UPDATE: "update:hr-enrollment",
  ENROLLMENT_DELETE: "delete:hr-enrollment",
  CERTIFICATION_LIST: "list:hr-certification",
  CERTIFICATION_CREATE: "create:hr-certification",
  CERTIFICATION_READ: "read:hr-certification",
  CERTIFICATION_UPDATE: "update:hr-certification",
  CERTIFICATION_DELETE: "delete:hr-certification",
} as const satisfies Record<string, PermissionKey>
