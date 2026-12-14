import { TrainingErrorCode } from "@avuny/contracts/training"
import type { ErrorMeta } from "@avuny/utils"

export { TrainingErrorCode }

/**
 * HTTP metadata for every training domain error. Statuses follow the
 * contracts error table (performance precedent): not-found is 404,
 * module disabled / scope denial is 403, bad transition / duplicate /
 * referenced / inactive employee / session full is 409.
 *
 * HR_TRAINING_HAS_FUTURE_SESSIONS / HR_TRAINING_HAS_ACTIVE_ENROLLMENTS
 * / HR_TRAINING_HAS_PENDING_REMINDERS are canDisable blocker codes
 * (D-TRN-12), not HTTP errors: they carry no status and have no entry
 * here. Every other contracts code has exactly one entry across the
 * maps below (34 of 37; the server-intl locale files carry all 37,
 * blockers included, performance precedent).
 *
 * The per-resource *_MODULE_DISABLED codes are mapped here (one per
 * registry resource, org-structure precedent); the service gate itself
 * returns the module-level HR_TRAINING_MODULE_DISABLED for every write
 * in the module (performance precedent). Reminder rows are nested
 * (no registry resource, D-TRN-11) but carry their own family.
 */
export const courseErrorsHttpMap = {
  HR_COURSE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Course not found",
  },
  HR_COURSE_FORBIDDEN: {
    statusCode: 403,
    responseMessage: "You do not have permission to perform this course action",
  },
  HR_COURSE_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Courses are disabled for this organization",
  },
  HR_COURSE_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This course cannot change in its current state",
  },
  HR_COURSE_CODE_TAKEN: {
    statusCode: 409,
    responseMessage: "A course with this code already exists",
  },
  HR_COURSE_REFERENCED: {
    statusCode: 409,
    responseMessage:
      "This course still has sessions or certifications and cannot be deleted; archive it instead",
  },
} as const satisfies Record<
  | "HR_COURSE_NOT_FOUND"
  | "HR_COURSE_FORBIDDEN"
  | "HR_COURSE_MODULE_DISABLED"
  | "HR_COURSE_INVALID_STATE"
  | "HR_COURSE_CODE_TAKEN"
  | "HR_COURSE_REFERENCED",
  ErrorMeta
>

export const trainingSessionErrorsHttpMap = {
  HR_TRAINING_SESSION_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Session not found",
  },
  HR_TRAINING_SESSION_FORBIDDEN: {
    statusCode: 403,
    responseMessage: "You do not have permission to perform this session action",
  },
  HR_TRAINING_SESSION_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Training sessions are disabled for this organization",
  },
  HR_TRAINING_SESSION_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This session cannot change in its current state",
  },
  HR_TRAINING_SESSION_COURSE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Course not found",
  },
  HR_TRAINING_SESSION_TRAINER_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Trainer not found",
  },
  HR_TRAINING_SESSION_REFERENCED: {
    statusCode: 409,
    responseMessage:
      "This session has enrollments and cannot be deleted; cancel it instead",
  },
} as const satisfies Record<
  | "HR_TRAINING_SESSION_NOT_FOUND"
  | "HR_TRAINING_SESSION_FORBIDDEN"
  | "HR_TRAINING_SESSION_MODULE_DISABLED"
  | "HR_TRAINING_SESSION_INVALID_STATE"
  | "HR_TRAINING_SESSION_COURSE_NOT_FOUND"
  | "HR_TRAINING_SESSION_TRAINER_NOT_FOUND"
  | "HR_TRAINING_SESSION_REFERENCED",
  ErrorMeta
>

export const enrollmentErrorsHttpMap = {
  HR_ENROLLMENT_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Enrollment not found",
  },
  HR_ENROLLMENT_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this enrollment action",
  },
  HR_ENROLLMENT_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Enrollments are disabled for this organization",
  },
  HR_ENROLLMENT_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This enrollment cannot change in its current state",
  },
  HR_ENROLLMENT_SESSION_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Session not found",
  },
  HR_ENROLLMENT_EMPLOYEE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Employee not found",
  },
  HR_ENROLLMENT_EMPLOYEE_INACTIVE: {
    statusCode: 409,
    responseMessage: "Only an active employee can be enrolled",
  },
  HR_ENROLLMENT_DUPLICATE: {
    statusCode: 409,
    responseMessage: "This employee is already enrolled in this session",
  },
} as const satisfies Record<
  | "HR_ENROLLMENT_NOT_FOUND"
  | "HR_ENROLLMENT_FORBIDDEN"
  | "HR_ENROLLMENT_MODULE_DISABLED"
  | "HR_ENROLLMENT_INVALID_STATE"
  | "HR_ENROLLMENT_SESSION_NOT_FOUND"
  | "HR_ENROLLMENT_EMPLOYEE_NOT_FOUND"
  | "HR_ENROLLMENT_EMPLOYEE_INACTIVE"
  | "HR_ENROLLMENT_DUPLICATE",
  ErrorMeta
>

export const certificationErrorsHttpMap = {
  HR_CERTIFICATION_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Certification not found",
  },
  HR_CERTIFICATION_FORBIDDEN: {
    statusCode: 403,
    responseMessage:
      "You do not have permission to perform this certification action",
  },
  HR_CERTIFICATION_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Certifications are disabled for this organization",
  },
  HR_CERTIFICATION_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This certification cannot change in its current state",
  },
  HR_CERTIFICATION_EMPLOYEE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Employee not found",
  },
  HR_CERTIFICATION_COURSE_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Course not found",
  },
  HR_CERTIFICATION_REFERENCED: {
    statusCode: 409,
    responseMessage:
      "This certification has reminders or attachments and cannot be deleted; revoke it instead",
  },
} as const satisfies Record<
  | "HR_CERTIFICATION_NOT_FOUND"
  | "HR_CERTIFICATION_FORBIDDEN"
  | "HR_CERTIFICATION_MODULE_DISABLED"
  | "HR_CERTIFICATION_INVALID_STATE"
  | "HR_CERTIFICATION_EMPLOYEE_NOT_FOUND"
  | "HR_CERTIFICATION_COURSE_NOT_FOUND"
  | "HR_CERTIFICATION_REFERENCED",
  ErrorMeta
>

export const certificationReminderErrorsHttpMap = {
  HR_CERTIFICATION_REMINDER_NOT_FOUND: {
    statusCode: 404,
    responseMessage: "Reminder not found",
  },
  HR_CERTIFICATION_REMINDER_FORBIDDEN: {
    statusCode: 403,
    responseMessage: "You do not have permission to perform this reminder action",
  },
  HR_CERTIFICATION_REMINDER_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Certification reminders are disabled for this organization",
  },
  HR_CERTIFICATION_REMINDER_INVALID_STATE: {
    statusCode: 409,
    responseMessage: "This reminder cannot change in its current state",
  },
} as const satisfies Record<
  | "HR_CERTIFICATION_REMINDER_NOT_FOUND"
  | "HR_CERTIFICATION_REMINDER_FORBIDDEN"
  | "HR_CERTIFICATION_REMINDER_MODULE_DISABLED"
  | "HR_CERTIFICATION_REMINDER_INVALID_STATE",
  ErrorMeta
>

export const trainingErrorsHttpMap = {
  HR_TRAINING_MODULE_DISABLED: {
    statusCode: 403,
    responseMessage: "Training is disabled for this organization",
  },
  HR_TRAINING_SESSION_FULL: {
    statusCode: 409,
    responseMessage: "This session is full",
  },
} as const satisfies Record<
  "HR_TRAINING_MODULE_DISABLED" | "HR_TRAINING_SESSION_FULL",
  ErrorMeta
>
