import { z } from "@avuny/zod"
import {
  FEEDBACK_REQUEST_STATUSES,
  FEEDBACK_RESPONSE_TEXT_MAX_LENGTH,
  GOAL_PROGRESS_MAX,
  GOAL_PROGRESS_MIN,
  GOAL_STATUSES,
  GOAL_TARGET_MAX_LENGTH,
  GOAL_TITLE_MAX_LENGTH,
  GOAL_TITLE_MIN_LENGTH,
  GOAL_WEIGHT_BPS_MAX,
  GOAL_WEIGHT_BPS_MIN,
  PERFORMANCE_DEFAULT_PAGE,
  PERFORMANCE_DEFAULT_PAGE_SIZE,
  PERFORMANCE_MAX_PAGE_SIZE,
  PERFORMANCE_SEARCH_MAX_LENGTH,
  REVIEW_CYCLE_NAME_MAX_LENGTH,
  REVIEW_CYCLE_NAME_MIN_LENGTH,
  REVIEW_CYCLE_STATUSES,
  REVIEW_SECTION_TEXT_MAX_LENGTH,
  REVIEW_STATUSES,
  REVIEW_TEMPLATE_NAME_MAX_LENGTH,
  REVIEW_TEMPLATE_NAME_MIN_LENGTH,
  REVIEW_TEMPLATE_SECTION_KEY_MAX_LENGTH,
  REVIEW_TEMPLATE_SECTION_TITLE_MAX_LENGTH,
} from "./constants.js"

/* ---------- enums & primitives ---------- */

export const GoalStatusSchema = z.enum(GOAL_STATUSES)
export const ReviewCycleStatusSchema = z.enum(REVIEW_CYCLE_STATUSES)
export const ReviewStatusSchema = z.enum(REVIEW_STATUSES)
export const FeedbackRequestStatusSchema = z.enum(FEEDBACK_REQUEST_STATUSES)

/**
 * ReviewTemplateSectionSchema — one section of a review template (D-PERF-6:
 * sections are data). `key` is stable across edits so a review snapshot
 * can be matched back to its template section; `sortOrder` orders
 * sections inside the template.
 */
export const ReviewTemplateSectionSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1)
    .max(REVIEW_TEMPLATE_SECTION_KEY_MAX_LENGTH),
  title: z
    .string()
    .trim()
    .min(1)
    .max(REVIEW_TEMPLATE_SECTION_TITLE_MAX_LENGTH),
  description: z
    .string()
    .trim()
    .max(REVIEW_SECTION_TEXT_MAX_LENGTH)
    .nullish(),
  sortOrder: z.number().int().min(0),
})
export type ReviewTemplateSection = z.infer<typeof ReviewTemplateSectionSchema>

/**
 * ReviewRatingScaleSchema — the rating scale is data (SPEC §1): the
 * template carries its own scale and the review snapshots it at creation,
 * so later template edits never rewrite a running review.
 */
export const ReviewRatingScaleSchema = z
  .object({
    min: z.number().int(),
    max: z.number().int(),
    labels: z
      .array(
        z.object({
          value: z.number().int(),
          label: z
            .string()
            .trim()
            .min(1)
            .max(REVIEW_TEMPLATE_SECTION_TITLE_MAX_LENGTH),
        })
      )
      .min(1),
  })
  .refine((v) => v.max > v.min, {
    message: "Rating scale max must be greater than min",
  })
export type ReviewRatingScale = z.infer<typeof ReviewRatingScaleSchema>

/**
 * ReviewSectionResponseSchema — one section inside a review's self or
 * manager sections: the snapshot copy of the template section plus the
 * writer's text and rating. The service validates the rating against
 * the review's snapshotted rating scale.
 */
export const ReviewSectionResponseSchema = z.object({
  key: z
    .string()
    .trim()
    .min(1)
    .max(REVIEW_TEMPLATE_SECTION_KEY_MAX_LENGTH),
  title: z
    .string()
    .trim()
    .min(1)
    .max(REVIEW_TEMPLATE_SECTION_TITLE_MAX_LENGTH),
  text: z
    .string()
    .trim()
    .max(REVIEW_SECTION_TEXT_MAX_LENGTH)
    .nullable(),
  rating: z.number().int().nullable(),
})
export type ReviewSectionResponse = z.infer<typeof ReviewSectionResponseSchema>

/**
 * FeedbackResponseSchema — the submitted 360 response (D-PERF-6). The
 * response is stored as jsonb; aggregation and the minimum-responder
 * rule (R3) live in the service, never in the schema.
 */
export const FeedbackResponseSchema = z.object({
  rating: z.number().int().nullish(),
  text: z
    .string()
    .trim()
    .max(FEEDBACK_RESPONSE_TEXT_MAX_LENGTH)
    .nullish(),
})
export type FeedbackResponse = z.infer<typeof FeedbackResponseSchema>

const isIsoDate = (s: string): boolean => {
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

const IsoDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "Date must be YYYY-MM-DD" })
  .refine(isIsoDate, { message: "Date must be a valid date" })

const UuidSchema = z.string().uuid()

/* ---------- goals ---------- */

/**
 * CreateGoalSchema — POST body (D-PERF-5: `cycleId` is a nullable soft
 * reference; goals with no cycle are personal drafts and count toward
 * no close). A goal is created DRAFT; `weightBps` is an integer in
 * basis points (0–10000, R1). `progress` is an integer percent (0–100).
 */
export const CreateGoalSchema = z.object({
  employeeId: UuidSchema,
  cycleId: UuidSchema.nullish(),
  title: z
    .string()
    .trim()
    .min(GOAL_TITLE_MIN_LENGTH)
    .max(GOAL_TITLE_MAX_LENGTH),
  target: z
    .string()
    .trim()
    .max(GOAL_TARGET_MAX_LENGTH)
    .nullish(),
  weightBps: z.number().int().min(GOAL_WEIGHT_BPS_MIN).max(GOAL_WEIGHT_BPS_MAX),
  dueDate: IsoDateSchema.nullish(),
  progress: z.number().int().min(GOAL_PROGRESS_MIN).max(GOAL_PROGRESS_MAX).optional(),
})
export type CreateGoalInput = z.infer<typeof CreateGoalSchema>

/**
 * UpdateGoalSchema — PATCH body.
 * Scalars: omitted = unchanged · null = clear (nullable fields only).
 * Status moves through PATCH (D-PERF-17): goals have no lifecycle
 * endpoint in the R1 inventory, so the service enforces the transition
 * table (DRAFT → ACTIVE → COMPLETED / CANCELLED, CANCELLED terminal);
 * status never moves through any other field. `cycleId` may be set or
 * cleared (null detaches the goal from its cycle).
 */
export const UpdateGoalSchema = z
  .object({
    cycleId: UuidSchema.nullable().optional(),
    title: z
      .string()
      .trim()
      .min(GOAL_TITLE_MIN_LENGTH)
      .max(GOAL_TITLE_MAX_LENGTH)
      .optional(),
    target: z
      .string()
      .trim()
      .max(GOAL_TARGET_MAX_LENGTH)
      .nullable()
      .optional(),
    weightBps: z
      .number()
      .int()
      .min(GOAL_WEIGHT_BPS_MIN)
      .max(GOAL_WEIGHT_BPS_MAX)
      .optional(),
    dueDate: IsoDateSchema.nullable().optional(),
    progress: z
      .number()
      .int()
      .min(GOAL_PROGRESS_MIN)
      .max(GOAL_PROGRESS_MAX)
      .optional(),
    status: GoalStatusSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateGoalInput = z.infer<typeof UpdateGoalSchema>

export const GoalParamSchema = z.object({
  goalId: UuidSchema,
})
export type GoalParam = z.infer<typeof GoalParamSchema>

export const GoalDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  employeeId: UuidSchema,
  // Display name ("First Last") resolved server-side; null when the
  // employee row is gone. The web never joins it from a roster page.
  employeeName: z.string().nullable(),
  cycleId: UuidSchema.nullable(),
  title: z.string(),
  target: z.string().nullable(),
  weightBps: z.number().int().min(GOAL_WEIGHT_BPS_MIN).max(GOAL_WEIGHT_BPS_MAX),
  dueDate: IsoDateSchema.nullable(),
  progress: z.number().int().min(GOAL_PROGRESS_MIN).max(GOAL_PROGRESS_MAX),
  status: GoalStatusSchema,
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type GoalDto = z.infer<typeof GoalDtoSchema>

export const GoalOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PERFORMANCE_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(PERFORMANCE_MAX_PAGE_SIZE)
    .default(PERFORMANCE_DEFAULT_PAGE_SIZE),
  employeeId: UuidSchema.optional(),
  cycleId: UuidSchema.optional(),
  status: GoalStatusSchema.optional(),
  search: z.string().trim().max(PERFORMANCE_SEARCH_MAX_LENGTH).optional(),
})
export type GoalOffsetListQuery = z.infer<typeof GoalOffsetListQuerySchema>

export const GoalOffsetListResponseSchema = z.object({
  items: z.array(GoalDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type GoalOffsetListResponse = z.infer<
  typeof GoalOffsetListResponseSchema
>

/* ---------- my goals ---------- */

/**
 * MyGoalsQuerySchema / MyGoalsResponseSchema — the "My goals" page
 * (SPEC §7). The list carries GoalDto rows for the caller's own
 * employee row, resolved via findEmployeeByUserId (own scope).
 */
export const MyGoalsQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PERFORMANCE_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(PERFORMANCE_MAX_PAGE_SIZE)
    .default(PERFORMANCE_DEFAULT_PAGE_SIZE),
  status: GoalStatusSchema.optional(),
})
export type MyGoalsQuery = z.infer<typeof MyGoalsQuerySchema>

export const MyGoalsResponseSchema = z.object({
  items: z.array(GoalDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type MyGoalsResponse = z.infer<typeof MyGoalsResponseSchema>

/* ---------- review cycles ---------- */

/**
 * CreateReviewCycleSchema — POST body. `periodEnd` must not precede
 * `periodStart` (DB CHECK ck_hr_review_cycle_period; the service
 * refuses with HR_REVIEW_CYCLE_INVALID_STATE). `templateId` is a
 * nullable soft reference to the cycle's active template; a cycle is
 * created before its template (templates nest under cycles, D-PERF-3).
 */
export const CreateReviewCycleSchema = z.object({
  name: z
    .string()
    .trim()
    .min(REVIEW_CYCLE_NAME_MIN_LENGTH)
    .max(REVIEW_CYCLE_NAME_MAX_LENGTH),
  periodStart: IsoDateSchema,
  periodEnd: IsoDateSchema,
  templateId: UuidSchema.nullish(),
})
export type CreateReviewCycleInput = z.infer<typeof CreateReviewCycleSchema>

/**
 * UpdateReviewCycleSchema — PATCH body. Status moves through PATCH
 * (D-PERF-17): DRAFT → OPEN; the service refuses a PATCH that targets
 * CLOSED (CLOSED is reached through the close endpoint only), and a
 * CLOSED cycle refuses edits (R2). `templateId` may be set or cleared
 * (null detaches the template).
 */
export const UpdateReviewCycleSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(REVIEW_CYCLE_NAME_MIN_LENGTH)
      .max(REVIEW_CYCLE_NAME_MAX_LENGTH)
      .optional(),
    periodStart: IsoDateSchema.optional(),
    periodEnd: IsoDateSchema.optional(),
    templateId: UuidSchema.nullable().optional(),
    status: ReviewCycleStatusSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateReviewCycleInput = z.infer<typeof UpdateReviewCycleSchema>

export const ReviewCycleParamSchema = z.object({
  cycleId: UuidSchema,
})
export type ReviewCycleParam = z.infer<typeof ReviewCycleParamSchema>

/**
 * CloseReviewCycleSchema — POST body. Close moves OPEN → CLOSED and
 * requires all its reviews CLOSED first (D-PERF-4); no body fields:
 * the actor is the closer.
 */
export const CloseReviewCycleSchema = z.object({})
export type CloseReviewCycleInput = z.infer<typeof CloseReviewCycleSchema>

export const ReviewCycleDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  name: z.string(),
  periodStart: IsoDateSchema,
  periodEnd: IsoDateSchema,
  status: ReviewCycleStatusSchema,
  templateId: UuidSchema.nullable(),
  reviewCount: z.number().int().min(0),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type ReviewCycleDto = z.infer<typeof ReviewCycleDtoSchema>

export const ReviewCycleOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PERFORMANCE_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(PERFORMANCE_MAX_PAGE_SIZE)
    .default(PERFORMANCE_DEFAULT_PAGE_SIZE),
  status: ReviewCycleStatusSchema.optional(),
  search: z.string().trim().max(PERFORMANCE_SEARCH_MAX_LENGTH).optional(),
})
export type ReviewCycleOffsetListQuery = z.infer<
  typeof ReviewCycleOffsetListQuerySchema
>

export const ReviewCycleOffsetListResponseSchema = z.object({
  items: z.array(ReviewCycleDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type ReviewCycleOffsetListResponse = z.infer<
  typeof ReviewCycleOffsetListResponseSchema
>

/* ---------- review templates (nested under cycles) ---------- */

/**
 * CreateReviewTemplateSchema — POST body (D-PERF-1: templates are
 * nested rows under the cycle; they have their own table but no
 * registry resource and no separate permission surface). `sections`
 * needs at least one section; `isActive` defaults to true — an
 * inactive template cannot start new reviews.
 */
export const CreateReviewTemplateSchema = z.object({
  name: z
    .string()
    .trim()
    .min(REVIEW_TEMPLATE_NAME_MIN_LENGTH)
    .max(REVIEW_TEMPLATE_NAME_MAX_LENGTH),
  sections: z.array(ReviewTemplateSectionSchema).min(1),
  ratingScale: ReviewRatingScaleSchema,
  isActive: z.boolean().optional(),
})
export type CreateReviewTemplateInput = z.infer<
  typeof CreateReviewTemplateSchema
>

/**
 * UpdateReviewTemplateSchema — PATCH body. Editing a template never
 * rewrites a running review: reviews carry a snapshot copy of the
 * sections and rating scale (D-PERF-1 design-package note).
 */
export const UpdateReviewTemplateSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(REVIEW_TEMPLATE_NAME_MIN_LENGTH)
      .max(REVIEW_TEMPLATE_NAME_MAX_LENGTH)
      .optional(),
    sections: z.array(ReviewTemplateSectionSchema).min(1).optional(),
    ratingScale: ReviewRatingScaleSchema.optional(),
    isActive: z.boolean().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateReviewTemplateInput = z.infer<
  typeof UpdateReviewTemplateSchema
>

export const ReviewTemplateParamSchema = z.object({
  cycleId: UuidSchema,
  templateId: UuidSchema,
})
export type ReviewTemplateParam = z.infer<typeof ReviewTemplateParamSchema>

export const ReviewTemplateDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  cycleId: UuidSchema,
  name: z.string(),
  sections: z.array(ReviewTemplateSectionSchema),
  ratingScale: ReviewRatingScaleSchema,
  isActive: z.boolean(),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type ReviewTemplateDto = z.infer<typeof ReviewTemplateDtoSchema>

export const ReviewTemplateOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PERFORMANCE_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(PERFORMANCE_MAX_PAGE_SIZE)
    .default(PERFORMANCE_DEFAULT_PAGE_SIZE),
  search: z.string().trim().max(PERFORMANCE_SEARCH_MAX_LENGTH).optional(),
})
export type ReviewTemplateOffsetListQuery = z.infer<
  typeof ReviewTemplateOffsetListQuerySchema
>

export const ReviewTemplateOffsetListResponseSchema = z.object({
  items: z.array(ReviewTemplateDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type ReviewTemplateOffsetListResponse = z.infer<
  typeof ReviewTemplateOffsetListResponseSchema
>

/* ---------- reviews ---------- */

/**
 * CreateReviewSchema — POST body.
 * Creating a review copies the cycle template's sections and rating
 * scale into the review row (self/manager sections + rating scale
 * snapshot), so later template edits never rewrite a running review.
 * R1: the employee must be ACTIVE (D-PERF-10); a review for a
 * DRAFT / SUSPENDED / ON_LEAVE / TERMINATED employee refuses
 * HR_REVIEW_INVALID_STATE.
 */
export const CreateReviewSchema = z.object({
  cycleId: UuidSchema,
  employeeId: UuidSchema,
  templateId: UuidSchema.nullish(),
})
export type CreateReviewInput = z.infer<typeof CreateReviewSchema>

/**
 * UpdateReviewSchema — PATCH body. Status moves through PATCH
 * (D-PERF-17): DRAFT → IN_PROGRESS → SUBMITTED → REVIEWED; the service
 * refuses a PATCH that targets CLOSED (CLOSED is reached through the
 * close endpoint only), and a CLOSED review refuses edits (R2,
 * corrections are revision entries). `finalRating` is validated against
 * the review's snapshotted rating scale.
 */
export const UpdateReviewSchema = z
  .object({
    selfSections: z.array(ReviewSectionResponseSchema).optional(),
    managerSections: z.array(ReviewSectionResponseSchema).optional(),
    finalRating: z.number().int().nullable().optional(),
    status: ReviewStatusSchema.optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateReviewInput = z.infer<typeof UpdateReviewSchema>

export const ReviewParamSchema = z.object({
  reviewId: UuidSchema,
})
export type ReviewParam = z.infer<typeof ReviewParamSchema>

/**
 * CloseReviewSchema — POST body. Close moves REVIEWED → CLOSED and
 * enforces R1: the employee's goals in the cycle must sum to 10000
 * bps, else HR_REVIEW_WEIGHTS_INCOMPLETE (409, D-PERF-13).
 */
export const CloseReviewSchema = z.object({})
export type CloseReviewInput = z.infer<typeof CloseReviewSchema>

export const ReviewDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  cycleId: UuidSchema,
  employeeId: UuidSchema,
  // Display name ("First Last") resolved server-side; null when the
  // employee row is gone. The web never joins it from a roster page.
  employeeName: z.string().nullable(),
  templateId: UuidSchema.nullable(),
  status: ReviewStatusSchema,
  selfSections: z.array(ReviewSectionResponseSchema),
  managerSections: z.array(ReviewSectionResponseSchema),
  ratingScale: ReviewRatingScaleSchema.nullable(),
  finalRating: z.number().int().nullable(),
  submittedAt: z.string().nullable(),
  reviewedAt: z.string().nullable(),
  closedAt: z.string().nullable(),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type ReviewDto = z.infer<typeof ReviewDtoSchema>

export const ReviewOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PERFORMANCE_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(PERFORMANCE_MAX_PAGE_SIZE)
    .default(PERFORMANCE_DEFAULT_PAGE_SIZE),
  cycleId: UuidSchema.optional(),
  employeeId: UuidSchema.optional(),
  status: ReviewStatusSchema.optional(),
})
export type ReviewOffsetListQuery = z.infer<typeof ReviewOffsetListQuerySchema>

export const ReviewOffsetListResponseSchema = z.object({
  items: z.array(ReviewDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type ReviewOffsetListResponse = z.infer<
  typeof ReviewOffsetListResponseSchema
>

/* ---------- 360 feedback requests (nested under reviews) ---------- */

/**
 * CreateFeedbackRequestSchema — POST body (D-PERF-1, D-PERF-6:
 * feedback requests are nested rows under the review; the respondent
 * is the named employee; anonymity is a per-request flag, anonymous
 * by default). Created by HR or the manager while the review is
 * IN_PROGRESS.
 */
export const CreateFeedbackRequestSchema = z.object({
  respondentId: UuidSchema,
  isAnonymous: z.boolean().optional(),
})
export type CreateFeedbackRequestInput = z.infer<
  typeof CreateFeedbackRequestSchema
>

/**
 * UpdateFeedbackRequestSchema — PATCH body. Responding is a PATCH
 * (D-PERF-17): status INVITED → SUBMITTED carries the response.
 * The service enforces that only the respondent submits, and that
 * the aggregate stays hidden below the minimum responder count (R3).
 */
export const UpdateFeedbackRequestSchema = z
  .object({
    isAnonymous: z.boolean().optional(),
    status: FeedbackRequestStatusSchema.optional(),
    response: FeedbackResponseSchema.nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateFeedbackRequestInput = z.infer<
  typeof UpdateFeedbackRequestSchema
>

export const FeedbackRequestParamSchema = z.object({
  reviewId: UuidSchema,
  requestId: UuidSchema,
})
export type FeedbackRequestParam = z.infer<typeof FeedbackRequestParamSchema>

export const FeedbackRequestDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  reviewId: UuidSchema,
  respondentId: UuidSchema,
  // Display name ("First Last") resolved server-side; null when the
  // employee row is gone. The web never joins it from a roster page.
  respondentName: z.string().nullable(),
  isAnonymous: z.boolean(),
  status: FeedbackRequestStatusSchema,
  response: FeedbackResponseSchema.nullable(),
  submittedAt: z.string().nullable(),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type FeedbackRequestDto = z.infer<typeof FeedbackRequestDtoSchema>

export const FeedbackRequestOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PERFORMANCE_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(PERFORMANCE_MAX_PAGE_SIZE)
    .default(PERFORMANCE_DEFAULT_PAGE_SIZE),
  status: FeedbackRequestStatusSchema.optional(),
})
export type FeedbackRequestOffsetListQuery = z.infer<
  typeof FeedbackRequestOffsetListQuerySchema
>

export const FeedbackRequestOffsetListResponseSchema = z.object({
  items: z.array(FeedbackRequestDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type FeedbackRequestOffsetListResponse = z.infer<
  typeof FeedbackRequestOffsetListResponseSchema
>

/* ---------- review revisions (append-only, R2) ---------- */

/**
 * ReviewRevisionDtoSchema — one row of the append-only revision log
 * (D-PERF-8, job-history precedent). A correction to a closed review
 * or cycle writes a revision entry with a required reason; revisions
 * are insert + list only, never updated or deleted.
 */
export const ReviewRevisionDtoSchema = z.object({
  id: UuidSchema,
  orgId: UuidSchema,
  reviewId: UuidSchema,
  changedField: z.string(),
  oldValue: z.string().nullable(),
  newValue: z.string().nullable(),
  reason: z.string(),
  createdBy: UuidSchema,
  createdAt: z.string(),
  updatedAt: z.string(),
})
export type ReviewRevisionDto = z.infer<typeof ReviewRevisionDtoSchema>

export const ReviewRevisionParamSchema = z.object({
  reviewId: UuidSchema,
  revisionId: UuidSchema,
})
export type ReviewRevisionParam = z.infer<typeof ReviewRevisionParamSchema>

export const ReviewRevisionOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(PERFORMANCE_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(PERFORMANCE_MAX_PAGE_SIZE)
    .default(PERFORMANCE_DEFAULT_PAGE_SIZE),
})
export type ReviewRevisionOffsetListQuery = z.infer<
  typeof ReviewRevisionOffsetListQuerySchema
>

export const ReviewRevisionOffsetListResponseSchema = z.object({
  items: z.array(ReviewRevisionDtoSchema),
  page: z.number().int().min(1),
  pageSize: z.number().int().min(1),
  total: z.number().int().min(0),
})
export type ReviewRevisionOffsetListResponse = z.infer<
  typeof ReviewRevisionOffsetListResponseSchema
>
