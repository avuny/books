import { z } from "@avuny/zod"
import {
  CAMPAIGN_CHANNELS,
  CAMPAIGN_CURRENCY_CODE_LENGTH,
  CAMPAIGN_CURRENCY_CODE_REGEX,
  CAMPAIGN_DEFAULT_PAGE,
  CAMPAIGN_DEFAULT_PAGE_SIZE,
  CAMPAIGN_MAX_MINOR_COST_DIGITS,
  CAMPAIGN_MAX_PAGE_SIZE,
  CAMPAIGN_NAME_MAX_LENGTH,
  CAMPAIGN_NAME_MIN_LENGTH,
  CAMPAIGN_OPTION_DEFAULT_LIMIT,
  CAMPAIGN_OPTION_MAX_LIMIT,
  CAMPAIGN_SEARCH_MAX_LENGTH,
  CAMPAIGN_STATUSES,
} from "./constants.js"

/* ---------- enums & primitives ---------- */

export const CampaignStatusSchema = z.enum(CAMPAIGN_STATUSES)
export const CampaignChannelSchema = z.enum(CAMPAIGN_CHANNELS)

/**
 * Money on the wire is a digit string of minor units ("12500" = 125.00 in a
 * two-decimal currency) — the opportunity precedent. Never a float, never
 * negative (CAM-R8). The DB stores it as bigint. A negative cost is
 * rejected by this shape (generic 422); a cost without its currency (or
 * vice versa) is rejected by the service with CRM_CAMPAIGN_COST_INVALID.
 */
export const CampaignCostMinorSchema = z
  .string()
  .trim()
  .regex(
    new RegExp(`^\\d{1,${CAMPAIGN_MAX_MINOR_COST_DIGITS}}$`),
    "Invalid cost"
  )

export const CampaignCurrencyCodeSchema = z
  .string()
  .trim()
  .toUpperCase()
  .length(CAMPAIGN_CURRENCY_CODE_LENGTH)
  .regex(CAMPAIGN_CURRENCY_CODE_REGEX, "Invalid currency code")

const CampaignDateSchema = z
  .string()
  .regex(/^\d{4}-\d{2}-\d{2}$/, "YYYY-MM-DD")

/* ---------- create campaign ---------- */

/**
 * CreateCampaignSchema — POST body (CAM-R8).
 * Initial status is always DRAFT (set by the service, never by the client).
 * Cost and currency travel together: the pairing is enforced by the
 * service (CRM_CAMPAIGN_COST_INVALID), not here, so the code — not a
 * generic validation error — is what the client sees.
 */
export const CreateCampaignSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(CAMPAIGN_NAME_MIN_LENGTH)
      .max(CAMPAIGN_NAME_MAX_LENGTH),
    channel: CampaignChannelSchema,
    startDate: CampaignDateSchema.nullish(),
    endDate: CampaignDateSchema.nullish(),
    costMinor: CampaignCostMinorSchema.nullish(),
    currencyCode: CampaignCurrencyCodeSchema.nullish(),
    ownerId: z.string().uuid(),
  })
  .refine((v) => !v.startDate || !v.endDate || v.endDate >= v.startDate, {
    message: "endDate must be on or after startDate",
  })
export type CreateCampaignInput = z.infer<typeof CreateCampaignSchema>

/* ---------- update campaign ---------- */

/**
 * UpdateCampaignSchema — PATCH body (CAM-R5).
 * Deliberately has NO status field: status changes only through the
 * lifecycle methods (activate / complete / cancel). The schema is not
 * `.strict()` — a status key is stripped by Zod — so CAM-R5 enforcement
 * (reject with CRM_INVALID_TRANSITION, 409) lives in the campaign service,
 * which sees the raw body before parsing (lead precedent, LEAD-R7).
 *
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 * Cost and currency are cleared together: clearing one without the other
 * is rejected by the service with CRM_CAMPAIGN_COST_INVALID, evaluated
 * against the merged (existing + patch) values.
 */
export const UpdateCampaignSchema = z
  .object({
    name: z
      .string()
      .trim()
      .min(CAMPAIGN_NAME_MIN_LENGTH)
      .max(CAMPAIGN_NAME_MAX_LENGTH)
      .optional(),
    channel: CampaignChannelSchema.optional(),
    startDate: CampaignDateSchema.nullable().optional(),
    endDate: CampaignDateSchema.nullable().optional(),
    costMinor: CampaignCostMinorSchema.nullable().optional(),
    currencyCode: CampaignCurrencyCodeSchema.nullable().optional(),
    ownerId: z.string().uuid().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateCampaignInput = z.infer<typeof UpdateCampaignSchema>

/* ---------- params ---------- */

export const CampaignParamSchema = z.object({
  campaignId: z.string().uuid(),
})
export type CampaignParam = z.infer<typeof CampaignParamSchema>

export const CampaignRecipientParamSchema = z.object({
  campaignId: z.string().uuid(),
  recipientId: z.string().uuid(),
})
export type CampaignRecipientParam = z.infer<
  typeof CampaignRecipientParamSchema
>

/* ---------- recipients ---------- */

/**
 * AddRecipientSchema — POST .../recipients body (CAM-R3).
 * Exactly one of leadId / partyId: the XOR is enforced by the service
 * (CRM_CAMPAIGN_RECIPIENT_REQUIRED, 422), not by a schema refine, so the
 * code — not a generic validation error — is what the client sees.
 */
export const AddRecipientSchema = z.object({
  leadId: z.string().uuid().optional(),
  partyId: z.string().uuid().optional(),
})
export type AddRecipientInput = z.infer<typeof AddRecipientSchema>

export const CampaignRecipientDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  campaignId: z.string().uuid(),
  leadId: z.string().uuid().nullable(),
  partyId: z.string().uuid().nullable(),
  /** "lead" when leadId is set, "party" when partyId is set. */
  addresseeKind: z.enum(["lead", "party"]),
  /** Display name of the addressee at read time; null when unresolvable. */
  addresseeName: z.string().nullable(),
  createdAt: z.string().datetime(),
})
export type CampaignRecipientDto = z.infer<typeof CampaignRecipientDtoSchema>

export const CampaignRecipientOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(CAMPAIGN_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(CAMPAIGN_MAX_PAGE_SIZE)
    .default(CAMPAIGN_DEFAULT_PAGE_SIZE),
})
export type CampaignRecipientOffsetListQuery = z.infer<
  typeof CampaignRecipientOffsetListQuerySchema
>

export const CampaignRecipientOffsetListResponseSchema = z.object({
  items: z.array(CampaignRecipientDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type CampaignRecipientOffsetListResponse = z.infer<
  typeof CampaignRecipientOffsetListResponseSchema
>

/* ---------- list queries ---------- */

export const CampaignOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(CAMPAIGN_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(CAMPAIGN_MAX_PAGE_SIZE)
    .default(CAMPAIGN_DEFAULT_PAGE_SIZE),
  status: CampaignStatusSchema.optional(),
  channel: CampaignChannelSchema.optional(),
  search: z
    .string()
    .trim()
    .max(CAMPAIGN_SEARCH_MAX_LENGTH)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
})
export type CampaignOffsetListQuery = z.infer<
  typeof CampaignOffsetListQuerySchema
>

/** Cursor-paginated `{ id, name }` options for reusable selectors. */
export const CampaignOptionsSchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(CAMPAIGN_OPTION_MAX_LIMIT)
    .default(CAMPAIGN_OPTION_DEFAULT_LIMIT),
  cursor: z.string().optional(),
  search: z
    .string()
    .trim()
    .max(CAMPAIGN_SEARCH_MAX_LENGTH)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
})
export type CampaignOptionsQuery = z.infer<typeof CampaignOptionsSchema>

export const CampaignOptionCursorSchema = z.object({
  name: z.string(),
  id: z.string().uuid(),
})
export type CampaignOptionCursor = z.infer<typeof CampaignOptionCursorSchema>

/* ---------- DTOs ---------- */

export const CampaignDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  name: z.string(),
  channel: CampaignChannelSchema,
  status: CampaignStatusSchema,
  startDate: z.string().nullable(),
  endDate: z.string().nullable(),
  costMinor: z.string().nullable(),
  currencyCode: z.string().nullable(),
  ownerId: z.string().uuid(),
  recipientCount: z.number().int().min(0),
  attributedLeadCount: z.number().int().min(0),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type CampaignDto = z.infer<typeof CampaignDtoSchema>

/** List rows carry the same fields as the detail DTO (counts included). */
export const CampaignListItemDtoSchema = CampaignDtoSchema
export type CampaignListItemDto = z.infer<typeof CampaignListItemDtoSchema>

export const CampaignOffsetListResponseSchema = z.object({
  items: z.array(CampaignListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type CampaignOffsetListResponse = z.infer<
  typeof CampaignOffsetListResponseSchema
>

export const CampaignOptionDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
})
export type CampaignOptionDto = z.infer<typeof CampaignOptionDtoSchema>

/* ---------- delete campaign ---------- */

/** Soft-delete response: the id of the soft-deleted campaign. */
export const DeleteCampaignResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteCampaignResponse = z.infer<
  typeof DeleteCampaignResponseSchema
>

/* ---------- report ---------- */

/**
 * CampaignReportSchema — GET .../campaigns/{id}/report (SPEC §10).
 * Live aggregates, no reporting table: leads sourced (first-touch
 * CAM-R2), converted leads, won opportunities, revenue grouped by
 * currency (never summed across currencies, CAM-R8), cost side by side.
 * No ROI is computed in v1.
 */
export const CampaignRevenueRowSchema = z.object({
  currencyCode: z.string(),
  amountMinor: z.string(),
})
export type CampaignRevenueRow = z.infer<typeof CampaignRevenueRowSchema>

export const CampaignReportSchema = z.object({
  campaignId: z.string().uuid(),
  leadsSourced: z.number().int().min(0),
  convertedLeads: z.number().int().min(0),
  opportunitiesWon: z.number().int().min(0),
  revenueByCurrency: z.array(CampaignRevenueRowSchema),
  costMinor: z.string().nullable(),
  currencyCode: z.string().nullable(),
})
export type CampaignReport = z.infer<typeof CampaignReportSchema>
