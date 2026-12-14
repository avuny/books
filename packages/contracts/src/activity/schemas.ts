import { z } from "@avuny/zod"
import {
  ACTIVITY_BODY_MAX_LENGTH,
  ACTIVITY_CANCEL_REASON_MAX_LENGTH,
  ACTIVITY_DEFAULT_PAGE,
  ACTIVITY_DEFAULT_PAGE_SIZE,
  ACTIVITY_FOLLOW_UP_TITLE_MAX_LENGTH,
  ACTIVITY_MAX_PAGE_SIZE,
  ACTIVITY_OPTION_DEFAULT_LIMIT,
  ACTIVITY_OPTION_MAX_LIMIT,
  ACTIVITY_OUTCOME_MAX_LENGTH,
  ACTIVITY_SEARCH_MAX_LENGTH,
  ACTIVITY_STATUSES,
  ACTIVITY_TITLE_MAX_LENGTH,
  ACTIVITY_TITLE_MIN_LENGTH,
  ACTIVITY_TYPES,
} from "./constants.js"

/* ---------- enums & primitives ---------- */

export const ActivityTypeSchema = z.enum(ACTIVITY_TYPES)
export const ActivityStatusSchema = z.enum(ACTIVITY_STATUSES)

/* ---------- create activity ---------- */

/**
 * CreateActivitySchema — POST body (ACT-R2, ACT-R7, ACT-R8).
 * Exactly one parent (leadId XOR opportunityId) is enforced by the
 * service (CRM_ACTIVITY_PARENT_REQUIRED); the schema accepts both as
 * optional so the service — not Zod — owns that domain error. A TASK
 * without dueAt is rejected by the service (CRM_ACTIVITY_DUE_REQUIRED).
 * Non-TASK types are created COMPLETED by the service (§3.3); the client
 * MUST NOT supply completedAt. assigneeId defaults to the parent
 * record's owner when omitted (ACT-R8).
 */
export const CreateActivitySchema = z.object({
  leadId: z.string().uuid().nullish(),
  opportunityId: z.string().uuid().nullish(),
  type: ActivityTypeSchema,
  title: z
    .string()
    .trim()
    .min(ACTIVITY_TITLE_MIN_LENGTH)
    .max(ACTIVITY_TITLE_MAX_LENGTH),
  body: z.string().trim().max(ACTIVITY_BODY_MAX_LENGTH).nullish(),
  dueAt: z.string().datetime().nullish(),
  assigneeId: z.string().uuid().nullish(),
})
export type CreateActivityInput = z.infer<typeof CreateActivitySchema>

/* ---------- update activity ---------- */

/**
 * UpdateActivitySchema — PATCH body (ACT-R4).
 * Deliberately has NO status / completedAt / cancelledAt / leadId /
 * opportunityId / type field: status changes only through the complete /
 * cancel endpoints, and parent/type are immutable after creation. The
 * schema is not `.strict()` — a forbidden key is stripped by Zod — so
 * ACT-R4 enforcement (reject with CRM_INVALID_TRANSITION, 409, or 422
 * for parent/type) lives in the activity service (P2), which sees the
 * raw body before parsing.
 *
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 */
export const UpdateActivitySchema = z
  .object({
    title: z
      .string()
      .trim()
      .min(ACTIVITY_TITLE_MIN_LENGTH)
      .max(ACTIVITY_TITLE_MAX_LENGTH)
      .optional(),
    body: z.string().trim().max(ACTIVITY_BODY_MAX_LENGTH).nullable().optional(),
    dueAt: z.string().datetime().nullable().optional(),
    assigneeId: z.string().uuid().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateActivityInput = z.infer<typeof UpdateActivitySchema>

/* ---------- lifecycle inputs ---------- */

/**
 * CompleteActivitySchema — POST .../complete body (ACT-D4, §6.3).
 * Optional outcome note; optional follow_up creates exactly one next
 * TASK in the same transaction (same parent + organization, its own
 * dueAt required, assignee defaults to the completing user).
 */
export const CompleteActivitySchema = z.object({
  outcome: z
    .string()
    .trim()
    .max(ACTIVITY_OUTCOME_MAX_LENGTH)
    .nullish(),
  followUp: z
    .object({
      title: z
        .string()
        .trim()
        .min(ACTIVITY_TITLE_MIN_LENGTH)
        .max(ACTIVITY_FOLLOW_UP_TITLE_MAX_LENGTH),
      body: z.string().trim().max(ACTIVITY_BODY_MAX_LENGTH).nullish(),
      dueAt: z.string().datetime(),
      assigneeId: z.string().uuid().nullish(),
    })
    .nullish(),
})
export type CompleteActivityInput = z.infer<typeof CompleteActivitySchema>

/** CancelActivitySchema — POST .../cancel body (§6.3). Reason is stored in `outcome`. */
export const CancelActivitySchema = z.object({
  reason: z
    .string()
    .trim()
    .max(ACTIVITY_CANCEL_REASON_MAX_LENGTH)
    .nullish(),
})
export type CancelActivityInput = z.infer<typeof CancelActivitySchema>

/* ---------- params ---------- */

export const ActivityParamSchema = z.object({
  activityId: z.string().uuid(),
})
export type ActivityParam = z.infer<typeof ActivityParamSchema>

/* ---------- list queries ---------- */

export const ActivityOffsetListQuerySchema = z
  .object({
    page: z.coerce.number().int().min(1).default(ACTIVITY_DEFAULT_PAGE),
    pageSize: z.coerce
      .number()
      .int()
      .min(1)
      .max(ACTIVITY_MAX_PAGE_SIZE)
      .default(ACTIVITY_DEFAULT_PAGE_SIZE),
    leadId: z.string().uuid().optional(),
    opportunityId: z.string().uuid().optional(),
    type: ActivityTypeSchema.optional(),
    assigneeId: z.string().uuid().optional(),
    completed: z.coerce.boolean().optional(),
    overdue: z.coerce.boolean().optional(),
    dueFrom: z.string().datetime().optional(),
    dueTo: z.string().datetime().optional(),
    search: z
      .string()
      .trim()
      .max(ACTIVITY_SEARCH_MAX_LENGTH)
      .optional()
      .transform((v) => (v && v.length > 0 ? v : undefined)),
  })
  .refine((v) => !(v.leadId && v.opportunityId), {
    message: "Filter by at most one parent",
  })
export type ActivityOffsetListQuery = z.infer<
  typeof ActivityOffsetListQuerySchema
>

/** Cursor-paginated `{ id, name }` options for reusable selectors (Party A7 pattern). */
export const ActivityOptionsSchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(ACTIVITY_OPTION_MAX_LIMIT)
    .default(ACTIVITY_OPTION_DEFAULT_LIMIT),
  cursor: z.string().optional(),
  search: z
    .string()
    .trim()
    .max(ACTIVITY_SEARCH_MAX_LENGTH)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
})
export type ActivityOptionsQuery = z.infer<typeof ActivityOptionsSchema>

export const ActivityOptionCursorSchema = z.object({
  name: z.string(),
  id: z.string().uuid(),
})
export type ActivityOptionCursor = z.infer<typeof ActivityOptionCursorSchema>

/* ---------- DTOs ---------- */

export const ActivityDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  leadId: z.string().uuid().nullable(),
  opportunityId: z.string().uuid().nullable(),
  type: ActivityTypeSchema,
  /** Derived from completed_at / cancelled_at (ACT-D1); no stored status column. */
  status: ActivityStatusSchema,
  title: z.string(),
  body: z.string().nullable(),
  dueAt: z.string().datetime().nullable(),
  completedAt: z.string().datetime().nullable(),
  cancelledAt: z.string().datetime().nullable(),
  outcome: z.string().nullable(),
  assigneeId: z.string().uuid(),
  followUpActivityId: z.string().uuid().nullable(),
  createdBy: z.string().uuid(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type ActivityDto = z.infer<typeof ActivityDtoSchema>

/** List rows carry the full DTO: the timeline (SPEC §7) shows each entry's body. */
export const ActivityListItemDtoSchema = ActivityDtoSchema
export type ActivityListItemDto = z.infer<typeof ActivityListItemDtoSchema>

export const ActivityOffsetListResponseSchema = z.object({
  items: z.array(ActivityListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type ActivityOffsetListResponse = z.infer<
  typeof ActivityOffsetListResponseSchema
>

export const ActivityOptionDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
})
export type ActivityOptionDto = z.infer<typeof ActivityOptionDtoSchema>

/* ---------- delete activity ---------- */

/** Soft-delete response: the id of the soft-deleted activity. */
export const DeleteActivityResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteActivityResponse = z.infer<
  typeof DeleteActivityResponseSchema
>

/* ---------- follow-up queue report ---------- */

/**
 * FollowUpQueueReportQuerySchema — GET .../activities/reports/follow-ups
 * query (SPEC §10, ACT-P5-01). The period is an inclusive whole-day
 * window on `created_at` for the completed count; both dates are
 * YYYY-MM-DD and `from` must be on or before `to`. All counts are
 * derived live from crm_activities — there is no reporting table.
 */
const isIsoDate = (s: string): boolean => {
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

export const FollowUpQueueReportQuerySchema = z
  .object({
    from: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "from must be YYYY-MM-DD" })
      .refine(isIsoDate, { message: "from must be a valid date" })
      .optional(),
    to: z
      .string()
      .regex(/^\d{4}-\d{2}-\d{2}$/, { message: "to must be YYYY-MM-DD" })
      .refine(isIsoDate, { message: "to must be a valid date" })
      .optional(),
    assigneeId: z.string().uuid().optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    message: "from must be on or before to",
  })
export type FollowUpQueueReportQuery = z.infer<
  typeof FollowUpQueueReportQuerySchema
>

export const FollowUpQueueReportSchema = z.object({
  from: z.string().nullable(),
  to: z.string().nullable(),
  open: z.object({
    overdue: z.number().int().min(0),
    dueToday: z.number().int().min(0),
    dueThisWeek: z.number().int().min(0),
    later: z.number().int().min(0),
  }),
  completed: z.number().int().min(0),
  byType: z.array(
    z.object({
      type: ActivityTypeSchema,
      count: z.number().int().min(0),
    })
  ),
})
export type FollowUpQueueReport = z.infer<typeof FollowUpQueueReportSchema>
