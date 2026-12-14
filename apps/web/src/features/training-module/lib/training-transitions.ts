
import type {
  CertificationValidity,
  CourseStatus,
  EnrollmentStatus,
  TrainingSessionStatus,
} from "../types.js"

/**
 * Pure UI transition rules for training. These mirror the server
 * rules (D-TRN-2..6) so the UI only offers moves the server accepts;
 * the server is the authority and refuses anything else. Status moves
 * through PATCH; cancelling a session/enrollment and revoking a
 * certification are dedicated dialogs, so no status select ever
 * offers CANCELLED or a revoked state.
 */

/** Courses archive and un-archive through PATCH status (D-TRN-2). */
export function canEditCourse(_status: CourseStatus): boolean {
  return true
}

/**
 * Course delete is refused while sessions or certifications reference
 * it (HR_COURSE_REFERENCED); archive instead (D-TRN-2). The DTO
 * carries both counts, so the UI hides delete when either is set.
 */
export function canDeleteCourse(course: {
  sessionCount: number
  certificationCount: number
}): boolean {
  return course.sessionCount === 0 && course.certificationCount === 0
}

export function allowedCourseStatusTargets(
  status: CourseStatus,
): readonly CourseStatus[] {
  return status === "ACTIVE" ? ["ARCHIVED"] : ["ACTIVE"]
}

/** Sessions: DRAFT -> SCHEDULED -> COMPLETED / CANCELLED (D-TRN-3). */
export function canEditSession(status: TrainingSessionStatus): boolean {
  return status === "DRAFT" || status === "SCHEDULED"
}

/** Session delete: DRAFT with no enrollments only (D-TRN-3). */
export function canDeleteSession(session: {
  status: TrainingSessionStatus
  enrolledCount: number
}): boolean {
  return session.status === "DRAFT" && session.enrolledCount === 0
}

/** Cancelling is offered while the session has not happened. */
export function canCancelSession(status: TrainingSessionStatus): boolean {
  return status === "DRAFT" || status === "SCHEDULED"
}

/**
 * Enrolling is offered on a SCHEDULED session. Whether a DRAFT
 * session also accepts enrollments is a server-stage question; the
 * UI stays conservative and the server refuses anything else
 * (capacity, duplicate and inactive-employee refusals included).
 */
export function canEnrollInSession(
  status: TrainingSessionStatus,
): boolean {
  return status === "SCHEDULED"
}

export function allowedSessionStatusTargets(
  status: TrainingSessionStatus,
): readonly TrainingSessionStatus[] {
  switch (status) {
    case "DRAFT":
      return ["SCHEDULED"]
    case "SCHEDULED":
      return ["COMPLETED"]
    default:
      return []
  }
}

/** Enrollments: ENROLLED -> ATTENDED / ABSENT / CANCELLED (D-TRN-4). */
export function canEditEnrollment(status: EnrollmentStatus): boolean {
  return status !== "CANCELLED"
}

/** Enrollment delete is a soft delete; the server refuses by state. */
export function canDeleteEnrollment(_status: EnrollmentStatus): boolean {
  return true
}

/** Cancelling frees the seat; only an ENROLLED row can cancel. */
export function canCancelEnrollment(status: EnrollmentStatus): boolean {
  return status === "ENROLLED"
}

/** A result is recorded only for an ATTENDED enrollment (D-TRN-4). */
export function canRecordEnrollmentResult(
  status: EnrollmentStatus,
): boolean {
  return status === "ATTENDED"
}

export function allowedEnrollmentStatusTargets(
  status: EnrollmentStatus,
): readonly EnrollmentStatus[] {
  switch (status) {
    case "ENROLLED":
      return ["ATTENDED", "ABSENT"]
    case "ATTENDED":
      return ["ABSENT"]
    case "ABSENT":
      return ["ATTENDED"]
    default:
      return []
  }
}

/**
 * Certifications: validity is derived, never stored (D-TRN-6). A
 * REVOKED certification is read-only; renewal is a new row.
 */
export function canEditCertification(
  validity: CertificationValidity,
): boolean {
  return validity !== "REVOKED"
}

export function canRevokeCertification(
  validity: CertificationValidity,
): boolean {
  return validity !== "REVOKED"
}

/**
 * Certification delete is the soft void (D-TRN-6); the server refuses
 * a hard delete once reminders or attachments exist
 * (HR_CERTIFICATION_REFERENCED), so delete is offered in every
 * validity and the refusal renders inside the confirm dialog.
 */
export function canDeleteCertification(
  _validity: CertificationValidity,
): boolean {
  return true
}
