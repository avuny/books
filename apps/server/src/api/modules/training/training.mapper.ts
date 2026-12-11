import type {
  HrCertification,
  HrCertificationReminder,
  HrCourse,
  HrEnrollment,
  HrTrainingSession,
} from "@avuny/db"
import type {
  CertificationDto,
  CertificationListItemDto,
  CertificationReminderDto,
  CertificationReminderStatus,
  CertificationValidity,
  CourseDto,
  CourseStatus,
  EnrollmentDto,
  EnrollmentResult,
  EnrollmentStatus,
  MandatoryTrainingGapDto,
  TrainingSessionDto,
  TrainingSessionStatus,
} from "@avuny/contracts/training"

const iso = (d: Date | null): string | null => (d ? d.toISOString() : null)

/**
 * Schema notes:
 * - `hr_certifications.issued_on` / `expires_on` and
 *   `hr_certification_reminders.expires_on` are `date` columns:
 *   drizzle returns them as "YYYY-MM-DD" strings already (calendar
 *   dates in the organization time zone, D-TRN-6).
 * - `hr_training_sessions.starts_at` / `ends_at`,
 *   `hr_certifications.revoked_at` and
 *   `hr_certification_reminders.notified_at` are timestamptz:
 *   Date | null.
 * - Display names (employee, course) are resolved by the service
 *   through the EmployeePort / course repository and passed in — the
 *   DTO carries them so the web never joins from a roster page.
 *   A null name means the referenced row is gone (soft refs).
 */

/* ---------- courses ---------- */

export function toCourseDto(
  row: HrCourse,
  counts: { sessionCount: number; certificationCount: number }
): CourseDto {
  return {
    id: row.id,
    orgId: row.orgId,
    code: row.code,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    descriptionEn: row.descriptionEn,
    descriptionAr: row.descriptionAr,
    durationMinutes: row.durationMinutes,
    providerName: row.providerName,
    mandatory: row.mandatory,
    validityMonths: row.validityMonths,
    status: row.status as CourseStatus,
    sessionCount: counts.sessionCount,
    certificationCount: counts.certificationCount,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/* ---------- training sessions ---------- */

/**
 * Session DTO. A null session title falls back to the course name
 * (D-TRN-3); `courseNameEn` / `courseNameAr` still carry the course
 * name itself so the web can show both when a title was given.
 */
export function toTrainingSessionDto(
  row: HrTrainingSession,
  course: HrCourse | null,
  enrolledCount: number
): TrainingSessionDto {
  return {
    id: row.id,
    orgId: row.orgId,
    courseId: row.courseId,
    courseCode: course?.code ?? null,
    courseNameEn: course?.nameEn ?? null,
    courseNameAr: course?.nameAr ?? null,
    titleEn: row.titleEn ?? course?.nameEn ?? null,
    titleAr: row.titleAr ?? course?.nameAr ?? null,
    startsAt: row.startsAt.toISOString(),
    endsAt: row.endsAt.toISOString(),
    location: row.location,
    capacity: row.capacity,
    enrolledCount,
    trainerEmployeeId: row.trainerEmployeeId,
    trainerName: row.trainerName,
    status: row.status as TrainingSessionStatus,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/* ---------- enrollments ---------- */

export function toEnrollmentDto(
  row: HrEnrollment,
  employeeName: string | null,
  session: HrTrainingSession | null,
  course: HrCourse | null
): EnrollmentDto {
  return {
    id: row.id,
    orgId: row.orgId,
    sessionId: row.sessionId,
    employeeId: row.employeeId,
    employeeName,
    courseId: session?.courseId ?? null,
    courseNameEn: course?.nameEn ?? null,
    courseNameAr: course?.nameAr ?? null,
    sessionStartsAt: iso(session?.startsAt ?? null),
    status: row.status as EnrollmentStatus,
    result: row.result as EnrollmentResult | null,
    notes: row.notes,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

/* ---------- certifications ---------- */

/**
 * Certification DTO. `validity` is derived by the service in the
 * organization time zone and passed in — the mapper only renders.
 * `certificateNumber` is detail-only (D-TRN-14): list shapes go
 * through `toCertificationListItemDto`, which omits it.
 */
export function toCertificationDto(
  row: HrCertification,
  employeeName: string | null,
  course: HrCourse | null,
  validity: CertificationValidity
): CertificationDto {
  return {
    id: row.id,
    orgId: row.orgId,
    employeeId: row.employeeId,
    employeeName,
    courseId: row.courseId,
    courseCode: course?.code ?? null,
    nameEn: row.nameEn,
    nameAr: row.nameAr,
    certificateNumber: row.certificateNumber,
    issuedOn: row.issuedOn,
    expiresOn: row.expiresOn,
    validity,
    revokedAt: iso(row.revokedAt),
    revokedReason: row.revokedReason,
    createdBy: row.createdBy,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export function toCertificationListItemDto(
  row: HrCertification,
  employeeName: string | null,
  course: HrCourse | null,
  validity: CertificationValidity
): CertificationListItemDto {
  const { certificateNumber: _omitted, ...listItem } = toCertificationDto(
    row,
    employeeName,
    course,
    validity
  )
  return listItem
}

/* ---------- mandatory-course gaps ---------- */

export function toMandatoryTrainingGapDto(
  course: HrCourse,
  employeeId: string,
  employeeName: string | null
): MandatoryTrainingGapDto {
  return {
    courseId: course.id,
    courseCode: course.code,
    courseNameEn: course.nameEn,
    courseNameAr: course.nameAr,
    employeeId,
    employeeName,
  }
}

/* ---------- certification reminders ---------- */

export function toCertificationReminderDto(
  row: HrCertificationReminder,
  employeeName: string | null,
  certification: HrCertification | null
): CertificationReminderDto {
  return {
    id: row.id,
    orgId: row.orgId,
    certificationId: row.certificationId,
    employeeId: row.employeeId,
    employeeName,
    certificationNameEn: certification?.nameEn ?? null,
    certificationNameAr: certification?.nameAr ?? null,
    leadDays: row.leadDays,
    expiresOn: row.expiresOn,
    status: row.status as CertificationReminderStatus,
    notifiedAt: iso(row.notifiedAt),
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}
