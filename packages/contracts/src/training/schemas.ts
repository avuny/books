import { z } from "@avuny/zod"
import {
  CERTIFICATION_NAME_MAX_LENGTH,
  CERTIFICATION_NUMBER_MAX_LENGTH,
  CERTIFICATION_REMINDER_LEAD_DAYS_MAX,
  CERTIFICATION_REMINDER_LEAD_DAYS_MIN,
  CERTIFICATION_REMINDER_STATUSES,
  CERTIFICATION_REVOKED_REASON_MAX_LENGTH,
  CERTIFICATION_VALIDITIES,
  COURSE_CODE_MAX_LENGTH,
  COURSE_CODE_MIN_LENGTH,
  COURSE_DESCRIPTION_MAX_LENGTH,
  COURSE_DURATION_MINUTES_MAX,
  COURSE_DURATION_MINUTES_MIN,
  COURSE_NAME_MAX_LENGTH,
  COURSE_NAME_MIN_LENGTH,
  COURSE_PROVIDER_NAME_MAX_LENGTH,
  COURSE_STATUSES,
  COURSE_VALIDITY_MONTHS_MAX,
  COURSE_VALIDITY_MONTHS_MIN,
  ENROLLMENT_NOTES_MAX_LENGTH,
  ENROLLMENT_RESULTS,
  ENROLLMENT_STATUSES,
  TRAINING_DEFAULT_PAGE,
  TRAINING_DEFAULT_PAGE_SIZE,
  TRAINING_MAX_PAGE_SIZE,
  TRAINING_SEARCH_MAX_LENGTH,
  TRAINING_SESSION_CAPACITY_MAX,
  TRAINING_SESSION_CAPACITY_MIN,
  TRAINING_SESSION_LOCATION_MAX_LENGTH,
  TRAINING_SESSION_STATUSES,
  TRAINING_SESSION_TITLE_MAX_LENGTH,
  TRAINING_SESSION_TRAINER_NAME_MAX_LENGTH,
} from "./constants.js"

/* ---------- enums & primitives ---------- */

export const CourseStatusSchema = z.enum(COURSE_STATUSES)
export const TrainingSessionStatusSchema = z.enum(TRAINING_SESSION_STATUSES)
export const EnrollmentStatusSchema = z.enum(ENROLLMENT_STATUSES)
export const EnrollmentResultSchema = z.enum(ENROLLMENT_RESULTS)
export const CertificationValiditySchema = z.enum(CERTIFICATION_VALIDITIES)
export const CertificationReminderStatusSchema = z.enum(
  CERTIFICATION_REMINDER_STATUSES
)

const isIsoDate = (s: string): boolean => {
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be YYYY-MM-DD" })
  .refine(isIsoDate, { message: "Date must be a valid date" })

const IsoDateTimeSchema = z.string().datetime({ offset: true })

const UuidSchema = z.string().uuid()

/* ---------- courses ---------- */

/**
 * CreateCourseSchema — POST body (D-TRN-2). `code` is unique per
 * organization case-insensitively (service refusal
 * HR_COURSE_CODE_TAKEN; DB unique index on lower(code)). A course is
 * created ACTIVE; archive through PATCH status. No cost/money fields
 * and no accounting posting (expense link deferred, named).
 */
export const CreateCourseSchema = z.object({
  code: z.string().trim().min(COURSE_CODE_MIN_LENGTH).max(COURSE_CODE_MAX_LENGTH),
  nameEn: z.string().trim().min(COURSE_NAME_MIN_LENGTH).max(COURSE_NAME_MAX_LENGTH),
  nameAr: z.string().trim().min(COURSE_NAME_MIN_LENGTH).max(COURSE_NAME_MAX_LENGTH),
  descriptionEn: z.string().trim().max(COURSE_DESCRIPTION_MAX_LENGTH).nullish(),
  descriptionAr: z.string().trim().max(COURSE_DESCRIPTION_MAX_LENGTH).nullish(),
  durationMinutes: z
    .number()
    .int()
    .min(COURSE_DURATION_MINUTES_MIN)
    .max(COURSE_DURATION_MINUTES_MAX),
  providerName: z.string().trim().max(COURSE_PROVIDER_NAME_MAX_LENGTH).nullish(),
  mandatory: z.boolean().optional(),
  validityMonths: z
    .number()
    .int()
    .min(COURSE_VALIDITY_MONTHS_MIN)
    .max(COURSE_VALIDITY_MONTHS_MAX)
    .nullish(),
})
export type CreateCourseInput = z.infer<typeof CreateCourseSchema>

/**
 * UpdateCourseSchema — PATCH body.
 * Scalars: omitted = unchanged · null = clear (nullable fields only).
 * Status moves through PATCH (ACTIVE <-> ARCHIVED); changing
 * validityMonths never rewrites existing certifications (D-TRN-6).
 */
export const UpdateCourseSchema = z
  .object({
    code: z
      .string()
      .trim()
      .min(COURSE_CODE_MIN_LENGTH)
      .max(COURSE_CODE_MAX_LENGTH)
      .optional(),
    nameEn: z
      .string()
      .trim()
      .min(COURSE_NAME_MIN_LENGTH)
      .max(COURSE_NAME_MAX_LENGTH)
      .optional(),
    nameAr: z
      .string()
      .trim()
      .min(COURSE_NAME_MIN_LENGTH)
      .max(COURSE_NAME_MAX_LENGTH)
      .optional(),
    descriptionEn: z
      .string()
      .trim()
      .max(COURSE_DESCRIPTION_MAX_LENGTH)
      .nullable()
      .optional(),
    descriptionAr: z
      .string()
      .trim()
      .max(COURSE_DESCRIPTION_MAX_LENGTH)
      .nullable()
      .optional(),
    durationMinutes: z
      .number()
      .int()
      .min(COURSE_DURATION_MINUTES_MIN)
      .max(COURSE_DURATION_MINUTES_MAX)
      .optional(),
    providerName: z
      .string()
      .trim()
      .max(COURSE_PROVIDER_NAME_MAX_LENGTH)
      .nullable()
      .optional(),
    mandatory: z.boolean().optional(),
    validityMonths: z
      .number()
      .int()
      .min(COURSE_VALIDITY_MONTHS_MIN)
      .max(COURSE_VALIDITY_MONTHS_MAX)
      .nullable()
      .optional(),
    status: CourseStatusSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateCourseInput = z.infer<typeof UpdateCourseSchema>

export const CourseParamSchema = z.object({ courseId: UuidSchema })
export type CourseParam = z.infer<typeof CourseParamSchema>

export const CourseDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  code: z.string(),
  nameEn: z.string(),
  nameAr: z.string(),
  descriptionEn: z.string().nullable(),
  descriptionAr: z.string().nullable(),
  durationMinutes: z.number().int(),
  providerName: z.string().nullable(),
  mandatory: z.boolean(),
  validityMonths: z.number().int().nullable(),
  status: CourseStatusSchema,
  sessionCount: z.number().int().min(0),
  certificationCount: z.number().int().min(0),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type CourseDto = z.infer<typeof CourseDtoSchema>

export const CourseOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(TRAINING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(TRAINING_MAX_PAGE_SIZE)
    .default(TRAINING_DEFAULT_PAGE_SIZE),
  status: CourseStatusSchema.optional(),
  mandatory: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  search: z.string().trim().max(TRAINING_SEARCH_MAX_LENGTH).optional(),
})
export type CourseOffsetListQuery = z.infer<typeof CourseOffsetListQuerySchema>

export const CourseOffsetListResponseSchema = z.object({
  items: z.array(CourseDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type CourseOffsetListResponse = z.infer<
  typeof CourseOffsetListResponseSchema
>

/* ---------- training sessions ---------- */

/**
 * CreateTrainingSessionSchema — POST body (D-TRN-3). `courseId` is a
 * soft reference; titleEn/titleAr are nullable with course-name
 * fallback in the DTO. startsAt/endsAt are instants displayed in the
 * organization time zone. Capacity is required positive (AC1).
 * trainerEmployeeId is a nullable soft reference; trainerName is
 * free text and may be empty when the trainer is an employee.
 */
export const CreateTrainingSessionSchema = z
  .object({
    courseId: UuidSchema,
    titleEn: z.string().trim().max(TRAINING_SESSION_TITLE_MAX_LENGTH).nullish(),
    titleAr: z.string().trim().max(TRAINING_SESSION_TITLE_MAX_LENGTH).nullish(),
    startsAt: IsoDateTimeSchema,
    endsAt: IsoDateTimeSchema,
    location: z.string().trim().max(TRAINING_SESSION_LOCATION_MAX_LENGTH).nullish(),
    capacity: z
      .number()
      .int()
      .min(TRAINING_SESSION_CAPACITY_MIN)
      .max(TRAINING_SESSION_CAPACITY_MAX),
    trainerEmployeeId: UuidSchema.nullish(),
    trainerName: z
      .string()
      .trim()
      .max(TRAINING_SESSION_TRAINER_NAME_MAX_LENGTH)
      .nullish(),
  })
  .refine((v) => new Date(v.endsAt) > new Date(v.startsAt), {
    message: "Session end must be after its start",
  })
export type CreateTrainingSessionInput = z.infer<
  typeof CreateTrainingSessionSchema
>

/**
 * UpdateTrainingSessionSchema — PATCH body. Status moves through
 * PATCH (DRAFT -> SCHEDULED -> COMPLETED / CANCELLED); cancelling
 * logs hr_training_session.cancelled. Capacity cannot shrink below
 * seat-consuming enrollments (service, D-TRN-3).
 */
export const UpdateTrainingSessionSchema = z
  .object({
    titleEn: z
      .string()
      .trim()
      .max(TRAINING_SESSION_TITLE_MAX_LENGTH)
      .nullable()
      .optional(),
    titleAr: z
      .string()
      .trim()
      .max(TRAINING_SESSION_TITLE_MAX_LENGTH)
      .nullable()
      .optional(),
    startsAt: IsoDateTimeSchema.optional(),
    endsAt: IsoDateTimeSchema.optional(),
    location: z
      .string()
      .trim()
      .max(TRAINING_SESSION_LOCATION_MAX_LENGTH)
      .nullable()
      .optional(),
    capacity: z
      .number()
      .int()
      .min(TRAINING_SESSION_CAPACITY_MIN)
      .max(TRAINING_SESSION_CAPACITY_MAX)
      .optional(),
    trainerEmployeeId: UuidSchema.nullable().optional(),
    trainerName: z
      .string()
      .trim()
      .max(TRAINING_SESSION_TRAINER_NAME_MAX_LENGTH)
      .nullable()
      .optional(),
    status: TrainingSessionStatusSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
  .refine(
    (v) =>
      v.startsAt === undefined ||
      v.endsAt === undefined ||
      new Date(v.endsAt) > new Date(v.startsAt),
    { message: "Session end must be after its start" }
  )
export type UpdateTrainingSessionInput = z.infer<
  typeof UpdateTrainingSessionSchema
>

export const TrainingSessionParamSchema = z.object({ sessionId: UuidSchema })
export type TrainingSessionParam = z.infer<typeof TrainingSessionParamSchema>

export const TrainingSessionDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  courseId: UuidSchema,
  courseCode: z.string().nullable(),
  courseNameEn: z.string().nullable(),
  courseNameAr: z.string().nullable(),
  titleEn: z.string().nullable(),
  titleAr: z.string().nullable(),
  startsAt: z.string(),
  endsAt: z.string(),
  location: z.string().nullable(),
  capacity: z.number().int(),
  // Seat-consuming enrollments (ENROLLED + ATTENDED, D-TRN-4).
  enrolledCount: z.number().int().min(0),
  trainerEmployeeId: UuidSchema.nullable(),
  trainerName: z.string().nullable(),
  status: TrainingSessionStatusSchema,
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type TrainingSessionDto = z.infer<typeof TrainingSessionDtoSchema>

export const TrainingSessionOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(TRAINING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(TRAINING_MAX_PAGE_SIZE)
    .default(TRAINING_DEFAULT_PAGE_SIZE),
  courseId: UuidSchema.optional(),
  status: TrainingSessionStatusSchema.optional(),
  search: z.string().trim().max(TRAINING_SEARCH_MAX_LENGTH).optional(),
})
export type TrainingSessionOffsetListQuery = z.infer<
  typeof TrainingSessionOffsetListQuerySchema
>

export const TrainingSessionOffsetListResponseSchema = z.object({
  items: z.array(TrainingSessionDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type TrainingSessionOffsetListResponse = z.infer<
  typeof TrainingSessionOffsetListResponseSchema
>

/* ---------- enrollments ---------- */

/**
 * CreateEnrollmentSchema — POST body (D-TRN-4, D-TRN-5). HR/manager
 * with the create grant enrols; no self-enrolment, waitlist or
 * approval flow in v1. Capacity is enforced inside the enrollment
 * transaction (AC1: HR_TRAINING_SESSION_FULL).
 */
export const CreateEnrollmentSchema = z.object({
  sessionId: UuidSchema,
  employeeId: UuidSchema,
  notes: z.string().trim().max(ENROLLMENT_NOTES_MAX_LENGTH).nullish(),
})
export type CreateEnrollmentInput = z.infer<typeof CreateEnrollmentSchema>

/**
 * UpdateEnrollmentSchema — PATCH body. Status moves through PATCH
 * (ENROLLED -> ATTENDED / ABSENT / CANCELLED); cancelling logs
 * hr_enrollment.cancelled. `result` is only meaningful with ATTENDED
 * (DB CHECK ck_hr_enrollment_result_attended mirrors this).
 */
export const UpdateEnrollmentSchema = z
  .object({
    status: EnrollmentStatusSchema.optional(),
    result: EnrollmentResultSchema.nullable().optional(),
    notes: z
      .string()
      .trim()
      .max(ENROLLMENT_NOTES_MAX_LENGTH)
      .nullable()
      .optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
  .refine(
    (v) =>
      v.result === undefined ||
      v.result === null ||
      v.status === undefined ||
      v.status === "ATTENDED",
    { message: "Result is only recorded for an attended enrollment" }
  )
export type UpdateEnrollmentInput = z.infer<typeof UpdateEnrollmentSchema>

export const EnrollmentParamSchema = z.object({ enrollmentId: UuidSchema })
export type EnrollmentParam = z.infer<typeof EnrollmentParamSchema>

export const EnrollmentDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  sessionId: UuidSchema,
  employeeId: UuidSchema,
  // Display name resolved server-side; null when the employee row is gone.
  employeeName: z.string().nullable(),
  courseId: UuidSchema.nullable(),
  courseNameEn: z.string().nullable(),
  courseNameAr: z.string().nullable(),
  sessionStartsAt: z.string().nullable(),
  status: EnrollmentStatusSchema,
  result: EnrollmentResultSchema.nullable(),
  notes: z.string().nullable(),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type EnrollmentDto = z.infer<typeof EnrollmentDtoSchema>

export const EnrollmentOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(TRAINING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(TRAINING_MAX_PAGE_SIZE)
    .default(TRAINING_DEFAULT_PAGE_SIZE),
  sessionId: UuidSchema.optional(),
  employeeId: UuidSchema.optional(),
  status: EnrollmentStatusSchema.optional(),
})
export type EnrollmentOffsetListQuery = z.infer<
  typeof EnrollmentOffsetListQuerySchema
>

export const EnrollmentOffsetListResponseSchema = z.object({
  items: z.array(EnrollmentDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type EnrollmentOffsetListResponse = z.infer<
  typeof EnrollmentOffsetListResponseSchema
>

/* ---------- certifications ---------- */

/**
 * CreateCertificationSchema — POST body (D-TRN-6). At least one of
 * courseId / nameEn / nameAr; the name snapshot defaults from the
 * course when course-linked. expiresOn defaults to issuedOn + course
 * validityMonths when course-linked and not supplied; the stored
 * date is never rewritten by later course edits. Renewal is a new
 * row (append-only history). certificateNumber is detail-only
 * (D-TRN-14): list DTOs omit it.
 */
export const CreateCertificationSchema = z
  .object({
    employeeId: UuidSchema,
    courseId: UuidSchema.nullish(),
    nameEn: z.string().trim().max(CERTIFICATION_NAME_MAX_LENGTH).nullish(),
    nameAr: z.string().trim().max(CERTIFICATION_NAME_MAX_LENGTH).nullish(),
    certificateNumber: z
      .string()
      .trim()
      .max(CERTIFICATION_NUMBER_MAX_LENGTH)
      .nullish(),
    issuedOn: IsoDateSchema,
    expiresOn: IsoDateSchema.nullish(),
  })
  .refine(
    (v) => v.courseId != null || v.nameEn != null || v.nameAr != null,
    { message: "Give a course or a certificate name" }
  )
  .refine((v) => v.expiresOn == null || v.expiresOn >= v.issuedOn, {
    message: "Expiry must not precede the issue date",
  })
export type CreateCertificationInput = z.infer<typeof CreateCertificationSchema>

/**
 * UpdateCertificationSchema — PATCH body. employeeId/courseId are
 * immutable (a different course is a new row). Revoking sets
 * revokedAt (+ optional revokedReason) and logs
 * hr_certification.revoked; delete is the soft void (D-TRN-6).
 */
export const UpdateCertificationSchema = z
  .object({
    nameEn: z
      .string()
      .trim()
      .max(CERTIFICATION_NAME_MAX_LENGTH)
      .nullable()
      .optional(),
    nameAr: z
      .string()
      .trim()
      .max(CERTIFICATION_NAME_MAX_LENGTH)
      .nullable()
      .optional(),
    certificateNumber: z
      .string()
      .trim()
      .max(CERTIFICATION_NUMBER_MAX_LENGTH)
      .nullable()
      .optional(),
    issuedOn: IsoDateSchema.optional(),
    expiresOn: IsoDateSchema.nullable().optional(),
    revokedAt: IsoDateTimeSchema.nullable().optional(),
    revokedReason: z
      .string()
      .trim()
      .max(CERTIFICATION_REVOKED_REASON_MAX_LENGTH)
      .nullable()
      .optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateCertificationInput = z.infer<typeof UpdateCertificationSchema>

export const CertificationParamSchema = z.object({
  certificationId: UuidSchema,
})
export type CertificationParam = z.infer<typeof CertificationParamSchema>

export const CertificationDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  employeeId: UuidSchema,
  employeeName: z.string().nullable(),
  courseId: UuidSchema.nullable(),
  courseCode: z.string().nullable(),
  nameEn: z.string().nullable(),
  nameAr: z.string().nullable(),
  certificateNumber: z.string().nullable(),
  issuedOn: z.string(),
  expiresOn: z.string().nullable(),
  // Derived in the organization time zone, never stored (D-TRN-6).
  validity: CertificationValiditySchema,
  revokedAt: z.string().nullable(),
  revokedReason: z.string().nullable(),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type CertificationDto = z.infer<typeof CertificationDtoSchema>

/** List shape: certificateNumber is detail-only (D-TRN-14). */
export const CertificationListItemDtoSchema = CertificationDtoSchema.omit({
  certificateNumber: true,
})
export type CertificationListItemDto = z.infer<
  typeof CertificationListItemDtoSchema
>

export const CertificationOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(TRAINING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(TRAINING_MAX_PAGE_SIZE)
    .default(TRAINING_DEFAULT_PAGE_SIZE),
  employeeId: UuidSchema.optional(),
  courseId: UuidSchema.optional(),
  validity: CertificationValiditySchema.optional(),
  search: z.string().trim().max(TRAINING_SEARCH_MAX_LENGTH).optional(),
})
export type CertificationOffsetListQuery = z.infer<
  typeof CertificationOffsetListQuerySchema
>

export const CertificationOffsetListResponseSchema = z.object({
  items: z.array(CertificationListItemDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type CertificationOffsetListResponse = z.infer<
  typeof CertificationOffsetListResponseSchema
>

/* ---------- my certificates ---------- */

/**
 * MyCertificationsQuerySchema / response — the caller's own
 * certificates (D-TRN-8): the employee is derived from the linked
 * member server-side, never from a client-supplied employee id.
 */
export const MyCertificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(TRAINING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(TRAINING_MAX_PAGE_SIZE)
    .default(TRAINING_DEFAULT_PAGE_SIZE),
  validity: CertificationValiditySchema.optional(),
})
export type MyCertificationsQuery = z.infer<typeof MyCertificationsQuerySchema>

export const MyCertificationsResponseSchema = z.object({
  items: z.array(CertificationListItemDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type MyCertificationsResponse = z.infer<
  typeof MyCertificationsResponseSchema
>

/* ---------- expiring certifications (AC2) ---------- */

/**
 * ExpiringCertificationsQuerySchema — expiresOn within the window in
 * the organization time zone, boundary inclusive (D-TRN-10).
 * withinDays narrows the default window (largest reminder lead
 * time); includeExpired adds already-expired rows, flagged by their
 * EXPIRED validity.
 */
export const ExpiringCertificationsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(TRAINING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(TRAINING_MAX_PAGE_SIZE)
    .default(TRAINING_DEFAULT_PAGE_SIZE),
  withinDays: z
    .coerce.number()
    .int()
    .min(CERTIFICATION_REMINDER_LEAD_DAYS_MIN)
    .max(CERTIFICATION_REMINDER_LEAD_DAYS_MAX)
    .optional(),
  includeExpired: z
    .enum(["true", "false"])
    .transform((v) => v === "true")
    .optional(),
  employeeId: UuidSchema.optional(),
  courseId: UuidSchema.optional(),
})
export type ExpiringCertificationsQuery = z.infer<
  typeof ExpiringCertificationsQuerySchema
>

export const ExpiringCertificationsResponseSchema = z.object({
  items: z.array(CertificationListItemDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type ExpiringCertificationsResponse = z.infer<
  typeof ExpiringCertificationsResponseSchema
>

/* ---------- mandatory-course gaps (D-TRN-9) ---------- */

export const MandatoryTrainingGapDtoSchema = z.object({
  courseId: UuidSchema,
  courseCode: z.string(),
  courseNameEn: z.string(),
  courseNameAr: z.string(),
  employeeId: UuidSchema,
  employeeName: z.string().nullable(),
})
export type MandatoryTrainingGapDto = z.infer<
  typeof MandatoryTrainingGapDtoSchema
>

export const MandatoryTrainingGapsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(TRAINING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(TRAINING_MAX_PAGE_SIZE)
    .default(TRAINING_DEFAULT_PAGE_SIZE),
  courseId: UuidSchema.optional(),
  search: z.string().trim().max(TRAINING_SEARCH_MAX_LENGTH).optional(),
})
export type MandatoryTrainingGapsQuery = z.infer<
  typeof MandatoryTrainingGapsQuerySchema
>

export const MandatoryTrainingGapsResponseSchema = z.object({
  items: z.array(MandatoryTrainingGapDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type MandatoryTrainingGapsResponse = z.infer<
  typeof MandatoryTrainingGapsResponseSchema
>

/* ---------- certification reminders (AC3, D-TRN-11) ---------- */

export const CertificationReminderDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  certificationId: UuidSchema,
  employeeId: UuidSchema,
  employeeName: z.string().nullable(),
  certificationNameEn: z.string().nullable(),
  certificationNameAr: z.string().nullable(),
  leadDays: z.number().int(),
  expiresOn: z.string(),
  status: CertificationReminderStatusSchema,
  notifiedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type CertificationReminderDto = z.infer<
  typeof CertificationReminderDtoSchema
>

export const CertificationReminderParamSchema = z.object({
  reminderId: UuidSchema,
})
export type CertificationReminderParam = z.infer<
  typeof CertificationReminderParamSchema
>

export const CertificationRemindersQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(TRAINING_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(TRAINING_MAX_PAGE_SIZE)
    .default(TRAINING_DEFAULT_PAGE_SIZE),
  certificationId: UuidSchema.optional(),
  employeeId: UuidSchema.optional(),
  status: CertificationReminderStatusSchema.optional(),
})
export type CertificationRemindersQuery = z.infer<
  typeof CertificationRemindersQuerySchema
>

export const CertificationRemindersResponseSchema = z.object({
  items: z.array(CertificationReminderDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type CertificationRemindersResponse = z.infer<
  typeof CertificationRemindersResponseSchema
>

/**
 * RunCertificationRemindersSchema — POST body for the manual run
 * (D-TRN-11, gated update:hr-certification until a scheduler surface
 * exists). No fields: "today" is the organization time zone date,
 * lead times come from the settings port / unset default. The job is
 * idempotent per certification + lead time + expiresOn (AC3).
 */
export const RunCertificationRemindersSchema = z.object({})
export type RunCertificationRemindersInput = z.infer<
  typeof RunCertificationRemindersSchema
>

export const RunCertificationRemindersResponseSchema = z.object({
  createdCount: z.number().int().min(0),
  skippedCount: z.number().int().min(0),
  leadDays: z.array(z.number().int().min(0)),
  runAt: z.string(),
})
export type RunCertificationRemindersResponse = z.infer<
  typeof RunCertificationRemindersResponseSchema
>
