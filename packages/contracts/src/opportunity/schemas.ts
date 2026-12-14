import { z } from "@avuny/zod"
import {
  OPPORTUNITY_CURRENCY_CODE_LENGTH,
  OPPORTUNITY_CURRENCY_CODE_REGEX,
  OPPORTUNITY_DEFAULT_PAGE,
  OPPORTUNITY_DEFAULT_PAGE_SIZE,
  OPPORTUNITY_LOST_REASON_MAX_LENGTH,
  OPPORTUNITY_MAX_MINOR_AMOUNT_DIGITS,
  OPPORTUNITY_MAX_PAGE_SIZE,
  OPPORTUNITY_OPEN_STAGES,
  OPPORTUNITY_OPTION_DEFAULT_LIMIT,
  OPPORTUNITY_OPTION_MAX_LIMIT,
  OPPORTUNITY_SEARCH_MAX_LENGTH,
  OPPORTUNITY_STAGES,
  OPPORTUNITY_TITLE_MAX_LENGTH,
  OPPORTUNITY_TITLE_MIN_LENGTH,
  PIPELINE_REPORT_AGING_BUCKETS,
} from "./constants.js"

/* ---------- enums & primitives ---------- */

export const OpportunityStageSchema = z.enum(OPPORTUNITY_STAGES)
export const OpportunityOpenStageSchema = z.enum(OPPORTUNITY_OPEN_STAGES)

/**
 * Money on the wire is a digit string of minor units ("12500" = 125.00 in a
 * two-decimal currency) — the accounting/sales-order precedent. Never a
 * float, never negative (DEAL-R3). The DB stores it as bigint.
 */
export const OpportunityAmountMinorSchema = z
  .string()
  .trim()
  .regex(
    new RegExp(`^\\d{1,${OPPORTUNITY_MAX_MINOR_AMOUNT_DIGITS}}$`),
    "Invalid amount"
  )

export const OpportunityCurrencyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(OPPORTUNITY_CURRENCY_CODE_LENGTH)
  .regex(OPPORTUNITY_CURRENCY_CODE_REGEX, "Invalid currency code")

const OpportunityDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD")

/* ---------- create opportunity ---------- */

/**
 * CreateOpportunitySchema — POST body (DEAL-R2, DEAL-R3, DEAL-R4).
 * Initial stage is always PROSPECTING (set by the service, never by the
 * client). `lead_id` is required and immutable after creation.
 */
export const CreateOpportunitySchema = z.object({
  leadId: z.string().uuid(),
  ownerId: z.string().uuid(),
  title: z
    .string()
    .trim()
    .min(OPPORTUNITY_TITLE_MIN_LENGTH)
    .max(OPPORTUNITY_TITLE_MAX_LENGTH),
  amountMinor: OpportunityAmountMinorSchema.default("0"),
  currencyCode: OpportunityCurrencyCodeSchema,
  expectedCloseDate: OpportunityDateSchema.nullish(),
})
export type CreateOpportunityInput = z.infer<typeof CreateOpportunitySchema>

/* ---------- update opportunity ---------- */

/**
 * UpdateOpportunitySchema — PATCH body (DEAL-R6, DEAL-R2).
 * Deliberately has NO stage field and NO leadId field: stage changes only
 * through the lifecycle methods (advance / win / lose / reopen) and lead_id
 * is immutable. The schema is not `.strict()` — a stage/leadId key is
 * stripped by Zod — so DEAL-R6/DEAL-R2 enforcement (reject with
 * CRM_INVALID_TRANSITION, 409) lives in the opportunity service (P2),
 * which sees the raw body before parsing.
 *
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 */
export const UpdateOpportunitySchema = z
  .object({
    ownerId: z.string().uuid().optional(),
    title: z
      .string()
      .trim()
      .min(OPPORTUNITY_TITLE_MIN_LENGTH)
      .max(OPPORTUNITY_TITLE_MAX_LENGTH)
      .optional(),
    amountMinor: OpportunityAmountMinorSchema.optional(),
    currencyCode: OpportunityCurrencyCodeSchema.optional(),
    expectedCloseDate: OpportunityDateSchema.nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateOpportunityInput = z.infer<typeof UpdateOpportunitySchema>

/* ---------- lifecycle inputs ---------- */

/** MoveStageSchema — POST .../advance body (DEAL-R5/R6). Any open stage. */
export const MoveStageSchema = z.object({
  stage: OpportunityOpenStageSchema,
})
export type MoveStageInput = z.infer<typeof MoveStageSchema>

/** LoseOpportunitySchema — POST .../lose body (DEAL-R5). */
export const LoseOpportunitySchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, { message: "A reason is required to lose a deal" })
    .max(OPPORTUNITY_LOST_REASON_MAX_LENGTH),
})
export type LoseOpportunityInput = z.infer<typeof LoseOpportunitySchema>

/* ---------- params ---------- */

export const OpportunityParamSchema = z.object({
  opportunityId: z.string().uuid(),
})
export type OpportunityParam = z.infer<typeof OpportunityParamSchema>

/* ---------- list queries ---------- */

export const OpportunityOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(OPPORTUNITY_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(OPPORTUNITY_MAX_PAGE_SIZE)
    .default(OPPORTUNITY_DEFAULT_PAGE_SIZE),
  stage: OpportunityStageSchema.optional(),
  ownerId: z.string().uuid().optional(),
  leadId: z.string().uuid().optional(),
  partyId: z.string().uuid().optional(),
  closeFrom: OpportunityDateSchema.optional(),
  closeTo: OpportunityDateSchema.optional(),
  search: z
    .string()
    .trim()
    .max(OPPORTUNITY_SEARCH_MAX_LENGTH)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
})
export type OpportunityOffsetListQuery = z.infer<
  typeof OpportunityOffsetListQuerySchema
>

/** Cursor-paginated `{ id, name }` options for reusable selectors (Party A7 pattern). */
export const OpportunityOptionsSchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(OPPORTUNITY_OPTION_MAX_LIMIT)
    .default(OPPORTUNITY_OPTION_DEFAULT_LIMIT),
  cursor: z.string().optional(),
  search: z
    .string()
    .trim()
    .max(OPPORTUNITY_SEARCH_MAX_LENGTH)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
})
export type OpportunityOptionsQuery = z.infer<typeof OpportunityOptionsSchema>

export const OpportunityOptionCursorSchema = z.object({
  name: z.string(),
  id: z.string().uuid(),
})
export type OpportunityOptionCursor = z.infer<
  typeof OpportunityOptionCursorSchema
>

/* ---------- DTOs ---------- */

export const OpportunityDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  leadId: z.string().uuid(),
  partyId: z.string().uuid().nullable(),
  ownerId: z.string().uuid(),
  title: z.string(),
  amountMinor: z.string(),
  currencyCode: z.string(),
  stage: OpportunityStageSchema,
  expectedCloseDate: z.string().nullable(),
  lostReason: z.string().nullable(),
  wonAt: z.string().datetime().nullable(),
  lostAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type OpportunityDto = z.infer<typeof OpportunityDtoSchema>

/** List rows are lighter than the detail DTO (no lost reason). */
export const OpportunityListItemDtoSchema = OpportunityDtoSchema.omit({
  lostReason: true,
})
export type OpportunityListItemDto = z.infer<
  typeof OpportunityListItemDtoSchema
>

export const OpportunityOffsetListResponseSchema = z.object({
  items: z.array(OpportunityListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type OpportunityOffsetListResponse = z.infer<
  typeof OpportunityOffsetListResponseSchema
>

export const OpportunityOptionDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
})
export type OpportunityOptionDto = z.infer<typeof OpportunityOptionDtoSchema>

/* ---------- delete opportunity ---------- */

/** Soft-delete response: the id of the soft-deleted opportunity. */
export const DeleteOpportunityResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteOpportunityResponse = z.infer<
  typeof DeleteOpportunityResponseSchema
>

/* ---------- pipeline board ---------- */

/**
 * Pipeline board data (SPEC §10): deals grouped by stage, sums grouped by
 * currency — never summed across currencies (DEAL-R3).
 */
export const PipelineStageSummarySchema = z.object({
  stage: OpportunityStageSchema,
  count: z.number().int(),
  totals: z.array(
    z.object({
      currencyCode: z.string(),
      amountMinor: z.string(),
    })
  ),
})
export type PipelineStageSummary = z.infer<typeof PipelineStageSummarySchema>

export const PipelineResponseSchema = z.object({
  stages: z.array(PipelineStageSummarySchema),
  items: z.array(OpportunityListItemDtoSchema),
})
export type PipelineResponse = z.infer<typeof PipelineResponseSchema>

/* ---------- pipeline report ---------- */

/**
 * Pipeline report query (SPEC §10, DEAL-P4-01). `from`/`to` bound the
 * closed-deal period (win rate + average deal size); aging is a
 * point-in-time snapshot of open deals and ignores the range.
 */
export const PipelineReportQuerySchema = z
  .object({
    from: OpportunityDateSchema.optional(),
    to: OpportunityDateSchema.optional(),
    ownerId: z.string().uuid().optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    message: "from must be on or before to",
  })
export type PipelineReportQuery = z.infer<typeof PipelineReportQuerySchema>

/** Win rate over a period: `won / (won + lost)`, null with no closed deals. */
export const PipelineReportWinRateSchema = z.object({
  won: z.number().int(),
  lost: z.number().int(),
  rate: z.number().min(0).max(1).nullable(),
})
export type PipelineReportWinRate = z.infer<typeof PipelineReportWinRateSchema>

export const PipelineReportOwnerWinRateSchema =
  PipelineReportWinRateSchema.extend({
    ownerId: z.string().uuid(),
  })
export type PipelineReportOwnerWinRate = z.infer<
  typeof PipelineReportOwnerWinRateSchema
>

/** Mean `amount_minor` of WON deals, grouped by currency (DEAL-R3: never mixed). */
export const PipelineReportAverageDealSizeSchema = z.object({
  currencyCode: z.string(),
  /** Mean, rounded to the nearest minor unit (a fraction of a minor unit is meaningless). */
  averageAmountMinor: z.string(),
  count: z.number().int(),
})
export type PipelineReportAverageDealSize = z.infer<
  typeof PipelineReportAverageDealSizeSchema
>

export const PipelineReportAgingBucketSchema = z.object({
  bucket: z.enum(PIPELINE_REPORT_AGING_BUCKETS),
  count: z.number().int(),
})
export type PipelineReportAgingBucketCount = z.infer<
  typeof PipelineReportAgingBucketSchema
>

/**
 * Pipeline report (SPEC §10, DEAL-P4-01): win rate (overall + by owner),
 * average deal size of WON deals by currency, and aging of open deals by
 * days since creation and by days in the current stage.
 */
export const PipelineReportResponseSchema = z.object({
  winRate: PipelineReportWinRateSchema.extend({
    byOwner: z.array(PipelineReportOwnerWinRateSchema),
  }),
  averageDealSize: z.array(PipelineReportAverageDealSizeSchema),
  aging: z.object({
    byAge: z.array(PipelineReportAgingBucketSchema),
    byStageAge: z.array(PipelineReportAgingBucketSchema),
  }),
})
export type PipelineReportResponse = z.infer<
  typeof PipelineReportResponseSchema
>
