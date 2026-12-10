import { z } from "@avuny/zod"
import {
  APPLICANT_EMAIL_MAX_LENGTH,
  APPLICANT_FULL_NAME_MAX_LENGTH,
  APPLICANT_FULL_NAME_MIN_LENGTH,
  APPLICANT_PHONE_MAX_LENGTH,
  APPLICANT_PHONE_MIN_DIGITS,
  APPLICANT_SOURCES,
  APPLICANT_STATUSES,
  APPLICATION_REJECTION_REASON_MAX_LENGTH,
  APPLICATION_STAGES,
  INTERVIEW_FEEDBACK_NOTES_MAX_LENGTH,
  INTERVIEW_FEEDBACK_SCORE_MAX,
  INTERVIEW_FEEDBACK_SCORE_MIN,
  JOB_OPENING_DESCRIPTION_MAX_LENGTH,
  JOB_OPENING_STATUSES,
  OFFER_OUTCOMES,
  OFFER_STATUSES,
  OFFER_TERMS_NOTE_MAX_LENGTH,
  RECRUITMENT_DEFAULT_PAGE,
  RECRUITMENT_DEFAULT_PAGE_SIZE,
  RECRUITMENT_MAX_PAGE_SIZE,
  RECRUITMENT_SEARCH_MAX_LENGTH,
} from "./constants.js"

/* ---------- enums & primitives ---------- */

export const JobOpeningStatusSchema = z.enum(JOB_OPENING_STATUSES)
export const ApplicantStatusSchema = z.enum(APPLICANT_STATUSES)
export const ApplicantSourceSchema = z.enum(APPLICANT_SOURCES)
export const ApplicationStageSchema = z.enum(APPLICATION_STAGES)
export const OfferStatusSchema = z.enum(OFFER_STATUSES)
export const OfferOutcomeSchema = z.enum(OFFER_OUTCOMES)

const ApplicantEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email()
  .max(APPLICANT_EMAIL_MAX_LENGTH)

const ApplicantPhoneSchema = z
  .string()
  .trim()
  .max(APPLICANT_PHONE_MAX_LENGTH)
  .refine((val) => /^[\d\s+()./-]+$/.test(val), {
    message: "Phone number contains invalid characters",
  })
  .refine(
    (val) => (val.match(/\d/g) ?? []).length >= APPLICANT_PHONE_MIN_DIGITS,
    {
      message: `Phone number must contain at least ${APPLICANT_PHONE_MIN_DIGITS} digits`,
    },
  )

const isIsoDate = (s: string): boolean => {
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be YYYY-MM-DD" })
  .refine(isIsoDate, { message: "Date must be a valid date" })

/* ---------- job openings ---------- */

/**
 * CreateJobOpeningSchema — POST body (D-REC-18).
 * Initial status is always DRAFT (set by the service, never by the client).
 * `positionId` is a plain uuid soft reference (D-REC-1): the service
 * verifies the position exists in the org at creation and the row
 * tolerates a position deleted afterwards. `headcount` is null when no
 * headcount is set (D-REC-16).
 */
export const CreateJobOpeningSchema = z.object({
  positionId: z.string().uuid(),
  headcount: z.number().int().min(1).nullish(),
  descriptionEn: z
    .string()
    .trim()
    .max(JOB_OPENING_DESCRIPTION_MAX_LENGTH)
    .nullish(),
  descriptionAr: z
    .string()
    .trim()
    .max(JOB_OPENING_DESCRIPTION_MAX_LENGTH)
    .nullish(),
})
export type CreateJobOpeningInput = z.infer<typeof CreateJobOpeningSchema>

/**
 * UpdateJobOpeningSchema — PATCH body.
 * Deliberately has NO status field: status changes only through the
 * lifecycle endpoints (open / hold / fill / close). The schema is not
 * `.strict()` — a status key is stripped by Zod — so the LEAD-R7
 * enforcement (reject with HR_JOB_OPENING_INVALID_STATE, 409) lives in
 * the service, which sees the raw body before parsing.
 *
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 */
export const UpdateJobOpeningSchema = z
  .object({
    positionId: z.string().uuid().optional(),
    headcount: z.number().int().min(1).nullable().optional(),
    descriptionEn: z
      .string()
      .trim()
      .max(JOB_OPENING_DESCRIPTION_MAX_LENGTH)
      .nullable()
      .optional(),
    descriptionAr: z
      .string()
      .trim()
      .max(JOB_OPENING_DESCRIPTION_MAX_LENGTH)
      .nullable()
      .optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateJobOpeningInput = z.infer<typeof UpdateJobOpeningSchema>

export const JobOpeningParamSchema = z.object({
  openingId: z.string().uuid(),
})
export type JobOpeningParam = z.infer<typeof JobOpeningParamSchema>

export const JobOpeningOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(RECRUITMENT_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(RECRUITMENT_MAX_PAGE_SIZE)
    .default(RECRUITMENT_DEFAULT_PAGE_SIZE),
  status: JobOpeningStatusSchema.optional(),
  positionId: z.string().uuid().optional(),
  search: z
    .string()
    .trim()
    .max(RECRUITMENT_SEARCH_MAX_LENGTH)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
})
export type JobOpeningOffsetListQuery = z.infer<
  typeof JobOpeningOffsetListQuerySchema
>

export const JobOpeningDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  positionId: z.string().uuid(),
  status: JobOpeningStatusSchema,
  headcount: z.number().int().nullable(),
  descriptionEn: z.string().nullable(),
  descriptionAr: z.string().nullable(),
  /** Derived (D-REC-16): applications in stage HIRED for this opening. */
  hiredCount: z.number().int().min(0),
  /** Derived (D-REC-16): headcount minus hiredCount, null when no headcount. */
  remainingCount: z.number().int().nullable(),
  createdBy: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type JobOpeningDto = z.infer<typeof JobOpeningDtoSchema>

/** List rows carry the derived counts too (the board needs them). */
export const JobOpeningListItemDtoSchema = JobOpeningDtoSchema
export type JobOpeningListItemDto = z.infer<
  typeof JobOpeningListItemDtoSchema
>

export const JobOpeningOffsetListResponseSchema = z.object({
  items: z.array(JobOpeningListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type JobOpeningOffsetListResponse = z.infer<
  typeof JobOpeningOffsetListResponseSchema
>

/* ---------- applicants ---------- */

/**
 * CreateApplicantSchema — POST body (D-REC-19).
 * Status is always ACTIVE at creation. Consent is NOT captured here:
 * consent is captured at application creation (D-REC-12, D-REC-26).
 * A duplicate contact (same email or same phone in the org) is a
 * warning, never a refusal: the service returns the matches in the
 * response's `duplicateWarning` and the caller links manually (D-REC-9).
 */
export const CreateApplicantSchema = z.object({
  fullName: z
    .string()
    .trim()
    .min(APPLICANT_FULL_NAME_MIN_LENGTH)
    .max(APPLICANT_FULL_NAME_MAX_LENGTH),
  email: ApplicantEmailSchema.nullish(),
  phone: ApplicantPhoneSchema.nullish(),
  source: ApplicantSourceSchema.nullish(),
})
export type CreateApplicantInput = z.infer<typeof CreateApplicantSchema>

/**
 * UpdateApplicantSchema — PATCH body.
 * Scalars: omitted = unchanged · null = clear (nullable fields only) ·
 * value = set. Status is never set here: withdrawal goes through
 * withdraw-consent (D-REC-12, D-REC-26).
 */
export const UpdateApplicantSchema = z
  .object({
    fullName: z
      .string()
      .trim()
      .min(APPLICANT_FULL_NAME_MIN_LENGTH)
      .max(APPLICANT_FULL_NAME_MAX_LENGTH)
      .optional(),
    email: ApplicantEmailSchema.nullable().optional(),
    phone: ApplicantPhoneSchema.nullable().optional(),
    source: ApplicantSourceSchema.nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateApplicantInput = z.infer<typeof UpdateApplicantSchema>

export const ApplicantParamSchema = z.object({
  applicantId: z.string().uuid(),
})
export type ApplicantParam = z.infer<typeof ApplicantParamSchema>

export const ApplicantOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(RECRUITMENT_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(RECRUITMENT_MAX_PAGE_SIZE)
    .default(RECRUITMENT_DEFAULT_PAGE_SIZE),
  status: ApplicantStatusSchema.optional(),
  source: ApplicantSourceSchema.optional(),
  search: z
    .string()
    .trim()
    .max(RECRUITMENT_SEARCH_MAX_LENGTH)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
})
export type ApplicantOffsetListQuery = z.infer<
  typeof ApplicantOffsetListQuerySchema
>

export const ApplicantDuplicateMatchSchema = z.object({
  id: z.string().uuid(),
  fullName: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
})
export type ApplicantDuplicateMatch = z.infer<
  typeof ApplicantDuplicateMatchSchema
>

export const ApplicantDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  fullName: z.string().nullable(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  source: ApplicantSourceSchema.nullable(),
  consentGiven: z.boolean(),
  consentGivenAt: z.string().datetime().nullable(),
  status: ApplicantStatusSchema,
  createdBy: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type ApplicantDto = z.infer<typeof ApplicantDtoSchema>

export const ApplicantListItemDtoSchema = ApplicantDtoSchema
export type ApplicantListItemDto = z.infer<typeof ApplicantListItemDtoSchema>

export const ApplicantOffsetListResponseSchema = z.object({
  items: z.array(ApplicantListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type ApplicantOffsetListResponse = z.infer<
  typeof ApplicantOffsetListResponseSchema
>

/** Create response: the applicant plus any duplicate-contact warning. */
export const CreateApplicantResponseSchema = z.object({
  applicant: ApplicantDtoSchema,
  duplicateWarning: z.array(ApplicantDuplicateMatchSchema),
})
export type CreateApplicantResponse = z.infer<
  typeof CreateApplicantResponseSchema
>

/** Soft-delete response: the id of the soft-deleted applicant. */
export const DeleteApplicantResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteApplicantResponse = z.infer<
  typeof DeleteApplicantResponseSchema
>

/* ---------- applications ---------- */

/**
 * CreateApplicationSchema — POST body (D-REC-12, D-REC-26).
 * `consentGiven` must be true: consent is captured at application
 * creation and the service stamps the applicant's consent flag and
 * timestamp. Stage is always APPLIED at creation.
 */
export const CreateApplicationSchema = z.object({
  applicantId: z.string().uuid(),
  openingId: z.string().uuid(),
  consentGiven: z.boolean(),
})
export type CreateApplicationInput = z.infer<typeof CreateApplicationSchema>

/** MoveApplicationSchema — POST .../move body (D-REC-7). */
export const MoveApplicationSchema = z.object({
  stage: ApplicationStageSchema,
  reason: z
    .string()
    .trim()
    .max(APPLICATION_REJECTION_REASON_MAX_LENGTH)
    .nullish(),
})
export type MoveApplicationInput = z.infer<typeof MoveApplicationSchema>

/**
 * HireApplicationSchema — POST .../hire body (D-REC-8).
 * The DRAFT employee is created from these details; the position comes
 * from the opening, so it is not client input. The hire is idempotent
 * by application id: a second hire returns the existing employee.
 */
export const HireApplicationSchema = z.object({
  firstNameEn: z.string().trim().min(1).max(150),
  lastNameEn: z.string().trim().min(1).max(150),
  firstNameAr: z.string().trim().min(1).max(150),
  lastNameAr: z.string().trim().min(1).max(150),
  hireDate: IsoDateSchema,
  departmentId: z.string().uuid().nullish(),
  branchId: z.string().uuid().nullish(),
  managerId: z.string().uuid().nullish(),
  userId: z.string().uuid().nullish(),
})
export type HireApplicationInput = z.infer<typeof HireApplicationSchema>

export const ApplicationParamSchema = z.object({
  applicationId: z.string().uuid(),
})
export type ApplicationParam = z.infer<typeof ApplicationParamSchema>

export const ApplicationOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(RECRUITMENT_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(RECRUITMENT_MAX_PAGE_SIZE)
    .default(RECRUITMENT_DEFAULT_PAGE_SIZE),
  stage: ApplicationStageSchema.optional(),
  openingId: z.string().uuid().optional(),
  applicantId: z.string().uuid().optional(),
  search: z
    .string()
    .trim()
    .max(RECRUITMENT_SEARCH_MAX_LENGTH)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
})
export type ApplicationOffsetListQuery = z.infer<
  typeof ApplicationOffsetListQuerySchema
>

export const ApplicationDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  applicantId: z.string().uuid(),
  openingId: z.string().uuid(),
  stage: ApplicationStageSchema,
  rejectionReason: z.string().nullable(),
  employeeId: z.string().uuid().nullable(),
  createdBy: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type ApplicationDto = z.infer<typeof ApplicationDtoSchema>

export const ApplicationListItemDtoSchema = ApplicationDtoSchema
export type ApplicationListItemDto = z.infer<
  typeof ApplicationListItemDtoSchema
>

export const ApplicationOffsetListResponseSchema = z.object({
  items: z.array(ApplicationListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type ApplicationOffsetListResponse = z.infer<
  typeof ApplicationOffsetListResponseSchema
>

/** Hire response: the hired application plus the created employee id. */
export const HireApplicationResponseSchema = z.object({
  application: ApplicationDtoSchema,
  employeeId: z.string().uuid(),
})
export type HireApplicationResponse = z.infer<
  typeof HireApplicationResponseSchema
>

/** Soft-delete response: the id of the soft-deleted application. */
export const DeleteApplicationResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteApplicationResponse = z.infer<
  typeof DeleteApplicationResponseSchema
>

/* ---------- interviews ---------- */

/**
 * CreateInterviewSchema — POST body (D-REC-21).
 * `interviewerIds` is a list of org member user ids. The service
 * validates each is a uuid; membership enforcement is an open question
 * for Bot-001 (build-notes D-REC-21).
 */
export const CreateInterviewSchema = z.object({
  scheduledAt: z.string().datetime(),
  interviewerIds: z.array(z.string().uuid()).min(1),
})
export type CreateInterviewInput = z.infer<typeof CreateInterviewSchema>

/** UpdateInterviewSchema — PATCH body (reschedule / change interviewers). */
export const UpdateInterviewSchema = z
  .object({
    scheduledAt: z.string().datetime().optional(),
    interviewerIds: z.array(z.string().uuid()).min(1).optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateInterviewInput = z.infer<typeof UpdateInterviewSchema>

export const InterviewParamSchema = z.object({
  interviewId: z.string().uuid(),
})
export type InterviewParam = z.infer<typeof InterviewParamSchema>

export const InterviewOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(RECRUITMENT_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(RECRUITMENT_MAX_PAGE_SIZE)
    .default(RECRUITMENT_DEFAULT_PAGE_SIZE),
  applicationId: z.string().uuid().optional(),
})
export type InterviewOffsetListQuery = z.infer<
  typeof InterviewOffsetListQuerySchema
>

export const InterviewDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  applicationId: z.string().uuid(),
  scheduledAt: z.string().datetime(),
  interviewerIds: z.array(z.string().uuid()),
  createdBy: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type InterviewDto = z.infer<typeof InterviewDtoSchema>

export const InterviewListItemDtoSchema = InterviewDtoSchema
export type InterviewListItemDto = z.infer<typeof InterviewListItemDtoSchema>

export const InterviewOffsetListResponseSchema = z.object({
  items: z.array(InterviewListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type InterviewOffsetListResponse = z.infer<
  typeof InterviewOffsetListResponseSchema
>

/** Soft-delete response: the id of the soft-deleted interview. */
export const DeleteInterviewResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteInterviewResponse = z.infer<
  typeof DeleteInterviewResponseSchema
>

/* ---------- interview feedback ---------- */

/**
 * SubmitInterviewFeedbackSchema — POST .../feedback body (D-REC-22).
 * One overall score 1-5 plus notes. The caller must be a listed
 * interviewer on the interview (D-REC-5); one feedback row per
 * interviewer per interview.
 */
export const SubmitInterviewFeedbackSchema = z.object({
  score: z
    .number()
    .int()
    .min(INTERVIEW_FEEDBACK_SCORE_MIN)
    .max(INTERVIEW_FEEDBACK_SCORE_MAX)
    .nullish(),
  notes: z
    .string()
    .trim()
    .max(INTERVIEW_FEEDBACK_NOTES_MAX_LENGTH)
    .nullish(),
})
export type SubmitInterviewFeedbackInput = z.infer<
  typeof SubmitInterviewFeedbackSchema
>

export const InterviewFeedbackParamSchema = z.object({
  feedbackId: z.string().uuid(),
})
export type InterviewFeedbackParam = z.infer<
  typeof InterviewFeedbackParamSchema
>

export const InterviewFeedbackDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  interviewId: z.string().uuid(),
  interviewerId: z.string().uuid(),
  score: z.number().int().nullable(),
  notes: z.string().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type InterviewFeedbackDto = z.infer<typeof InterviewFeedbackDtoSchema>

/** Feedback list rows are the detail DTO: never in a list DTO of another resource (D-REC-5). */
export const InterviewFeedbackListResponseSchema = z.object({
  items: z.array(InterviewFeedbackDtoSchema),
})
export type InterviewFeedbackListResponse = z.infer<
  typeof InterviewFeedbackListResponseSchema
>

/* ---------- offers ---------- */

/**
 * CreateOfferSchema — POST body (D-REC-23).
 * Status is always DRAFT at creation. Proposed terms are sensitive
 * (D-REC-4): `salaryAmount` is in minor units, `salaryCurrency` is the
 * org currency in v1 (H2). Terms are never present in list DTOs.
 */
export const CreateOfferSchema = z.object({
  salaryAmount: z.number().int().min(0).nullish(),
  salaryCurrency: z
    .string()
    .trim()
    .length(3)
    .regex(/^[A-Z]{3}$/, { message: "Currency must be a 3-letter ISO code" })
    .nullish(),
  startDate: IsoDateSchema.nullish(),
  termsNote: z
    .string()
    .trim()
    .max(OFFER_TERMS_NOTE_MAX_LENGTH)
    .nullish(),
  expiresAt: z.string().datetime().nullish(),
})
export type CreateOfferInput = z.infer<typeof CreateOfferSchema>

/**
 * UpdateOfferSchema — PATCH body (D-REC-24). Terms change only while
 * DRAFT; the service enforces that. Scalars: omitted = unchanged ·
 * null = clear (nullable fields only) · value = set.
 */
export const UpdateOfferSchema = z
  .object({
    salaryAmount: z.number().int().min(0).nullable().optional(),
    salaryCurrency: z
      .string()
      .trim()
      .length(3)
      .regex(/^[A-Z]{3}$/, { message: "Currency must be a 3-letter ISO code" })
      .nullable()
      .optional(),
    startDate: IsoDateSchema.nullable().optional(),
    termsNote: z
      .string()
      .trim()
      .max(OFFER_TERMS_NOTE_MAX_LENGTH)
      .nullable()
      .optional(),
    expiresAt: z.string().datetime().nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateOfferInput = z.infer<typeof UpdateOfferSchema>

/** RecordOfferOutcomeSchema — POST .../record-outcome body (D-REC-24). */
export const RecordOfferOutcomeSchema = z.object({
  outcome: OfferOutcomeSchema,
  note: z
    .string()
    .trim()
    .max(OFFER_TERMS_NOTE_MAX_LENGTH)
    .nullish(),
})
export type RecordOfferOutcomeInput = z.infer<
  typeof RecordOfferOutcomeSchema
>

export const OfferParamSchema = z.object({
  offerId: z.string().uuid(),
})
export type OfferParam = z.infer<typeof OfferParamSchema>

export const OfferOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(RECRUITMENT_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(RECRUITMENT_MAX_PAGE_SIZE)
    .default(RECRUITMENT_DEFAULT_PAGE_SIZE),
  status: OfferStatusSchema.optional(),
  applicationId: z.string().uuid().optional(),
})
export type OfferOffsetListQuery = z.infer<typeof OfferOffsetListQuerySchema>

/** The full offer DTO: terms present only when the caller holds read_sensitive:hr-offer (D-REC-4). */
export const OfferDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  applicationId: z.string().uuid(),
  status: OfferStatusSchema,
  salaryAmount: z.number().int().nullable(),
  salaryCurrency: z.string().nullable(),
  startDate: z.string().nullable(),
  termsNote: z.string().nullable(),
  expiresAt: z.string().datetime().nullable(),
  createdBy: z.string().uuid(),
  decidedBy: z.string().uuid().nullable(),
  decidedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type OfferDto = z.infer<typeof OfferDtoSchema>

/** List rows NEVER carry proposed terms (D-REC-4): the terms are null here by construction. */
export const OfferListItemDtoSchema = OfferDtoSchema.omit({
  salaryAmount: true,
  salaryCurrency: true,
  startDate: true,
  termsNote: true,
})
export type OfferListItemDto = z.infer<typeof OfferListItemDtoSchema>

export const OfferOffsetListResponseSchema = z.object({
  items: z.array(OfferListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type OfferOffsetListResponse = z.infer<
  typeof OfferOffsetListResponseSchema
>

/** Soft-delete response: the id of the soft-deleted offer. */
export const DeleteOfferResponseSchema = z.object({ id: z.string().uuid() })
export type DeleteOfferResponse = z.infer<typeof DeleteOfferResponseSchema>

/** Soft-delete response: the id of the soft-deleted job opening. */
export const DeleteJobOpeningResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteJobOpeningResponse = z.infer<
  typeof DeleteJobOpeningResponseSchema
>

/* ---------- retention ---------- */

/**
 * RetentionSettingSchema — the org-level applicant retention setting
 * (D-REC-6, D-REC-27). `periodDays` is null when unset: no automatic
 * deletion. The value is Khaled's to set; the build never invents one.
 */
export const RetentionSettingSchema = z.object({
  periodDays: z.number().int().min(1).nullable(),
})
export type RetentionSetting = z.infer<typeof RetentionSettingSchema>

/** Retention batch result: how many applicant rows were anonymised. */
export const RetentionBatchResultSchema = z.object({
  processed: z.number().int().min(0),
})
export type RetentionBatchResult = z.infer<typeof RetentionBatchResultSchema>
