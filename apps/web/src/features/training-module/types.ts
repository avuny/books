
import type {
  CertificationDto,
  CertificationListItemDto,
  CertificationOffsetListResponse,
  CertificationReminderDto,
  CertificationReminderStatus,
  CertificationRemindersResponse,
  CertificationValidity,
  CourseDto,
  CourseOffsetListResponse,
  CourseStatus,
  CreateCertificationInput,
  CreateCourseInput,
  CreateEnrollmentInput,
  CreateTrainingSessionInput,
  EnrollmentDto,
  EnrollmentOffsetListResponse,
  EnrollmentResult,
  EnrollmentStatus,
  ExpiringCertificationsResponse,
  MandatoryTrainingGapDto,
  MandatoryTrainingGapsResponse,
  MyCertificationsResponse,
  RunCertificationRemindersInput,
  RunCertificationRemindersResponse,
  TrainingSessionDto,
  TrainingSessionOffsetListResponse,
  TrainingSessionStatus,
  UpdateCertificationInput,
  UpdateCourseInput,
  UpdateEnrollmentInput,
  UpdateTrainingSessionInput,
} from "@avuny/contracts/training"
import {
  CERTIFICATION_REMINDER_STATUSES,
  CERTIFICATION_VALIDITIES,
  COURSE_STATUSES,
  ENROLLMENT_RESULTS,
  ENROLLMENT_STATUSES,
  TRAINING_SESSION_STATUSES,
} from "@avuny/contracts/training"

export type {
  CertificationDto,
  CertificationListItemDto,
  CertificationOffsetListResponse,
  CertificationReminderDto,
  CertificationReminderStatus,
  CertificationRemindersResponse,
  CertificationValidity,
  CourseDto,
  CourseOffsetListResponse,
  CourseStatus,
  CreateCertificationInput,
  CreateCourseInput,
  CreateEnrollmentInput,
  CreateTrainingSessionInput,
  EnrollmentDto,
  EnrollmentOffsetListResponse,
  EnrollmentResult,
  EnrollmentStatus,
  ExpiringCertificationsResponse,
  MandatoryTrainingGapDto,
  MandatoryTrainingGapsResponse,
  MyCertificationsResponse,
  RunCertificationRemindersInput,
  RunCertificationRemindersResponse,
  TrainingSessionDto,
  TrainingSessionOffsetListResponse,
  TrainingSessionStatus,
  UpdateCertificationInput,
  UpdateCourseInput,
  UpdateEnrollmentInput,
  UpdateTrainingSessionInput,
}
export {
  CERTIFICATION_REMINDER_STATUSES,
  CERTIFICATION_VALIDITIES,
  COURSE_STATUSES,
  ENROLLMENT_RESULTS,
  ENROLLMENT_STATUSES,
  TRAINING_SESSION_STATUSES,
}

// Contracts is the source of truth (R1, branch bot-007/hr-training,
// head fe0db234); the web never redefines a shape. Four registry
// resources under hr_training (D-TRN-1): courses and certifications
// have sidebar screens, sessions and enrollments are tabs. Status
// moves through PATCH; there are no lifecycle POSTs except the
// manual reminder run (D-TRN-11). No cost/money fields and no
// accounting posting (D-TRN-2); certificateNumber is detail-only
// (D-TRN-14), so lists carry CertificationListItemDto.

// UI-only types live here, never in the contracts.

/** List tab scope for courses: every course, or one status. */
export type CourseScope = "all" | CourseStatus

/** List tab scope for sessions: every session, or one status. */
export type TrainingSessionScope = "all" | TrainingSessionStatus

/** List tab scope for enrollments: every enrollment, or one status. */
export type EnrollmentScope = "all" | EnrollmentStatus

/** List tab scope for certifications: every validity, or one. */
export type CertificationScope = "all" | CertificationValidity

/** List tab scope for reminders: every reminder, or one status. */
export type CertificationReminderScope =
  | "all"
  | CertificationReminderStatus

/**
 * What the signed-in user may do with training; used ONLY to show/hide
 * UI. Permission keys are hyphenated (D-REC-3, D-TRN-1). Mandatory
 * gaps need both list keys (D-TRN-9); the manual reminder run is
 * gated on update:hr-certification until a scheduler exists
 * (D-TRN-11). My certificates has no ability here: the employee is
 * derived server-side from the linked member (D-TRN-8) and the
 * server refuses callers without a grant, so the tab always shows.
 * There is no read_sensitive action in this module (D-TRN-14).
 */
export interface TrainingAbilities {
  canListCourses: boolean
  canCreateCourse: boolean
  canReadCourse: boolean
  canUpdateCourse: boolean
  canDeleteCourse: boolean
  canListSessions: boolean
  canCreateSession: boolean
  canReadSession: boolean
  canUpdateSession: boolean
  canDeleteSession: boolean
  canListEnrollments: boolean
  canCreateEnrollment: boolean
  canReadEnrollment: boolean
  canUpdateEnrollment: boolean
  canDeleteEnrollment: boolean
  canListCertifications: boolean
  canCreateCertification: boolean
  canReadCertification: boolean
  canUpdateCertification: boolean
  canDeleteCertification: boolean
  canListMandatoryGaps: boolean
  canListReminders: boolean
  canRunReminders: boolean
}
