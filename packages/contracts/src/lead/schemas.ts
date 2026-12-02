import { z } from "@avuny/zod"
import {
  LEAD_COMPANY_NAME_MAX_LENGTH,
  LEAD_CONTACT_NAME_MAX_LENGTH,
  LEAD_CONTACT_NAME_MIN_LENGTH,
  LEAD_DEFAULT_PAGE,
  LEAD_DEFAULT_PAGE_SIZE,
  LEAD_DISQUALIFIED_REASON_MAX_LENGTH,
  LEAD_EMAIL_MAX_LENGTH,
  LEAD_MAX_PAGE_SIZE,
  LEAD_OPTION_DEFAULT_LIMIT,
  LEAD_OPTION_MAX_LIMIT,
  LEAD_PHONE_MAX_LENGTH,
  LEAD_PHONE_MIN_DIGITS,
  LEAD_SEARCH_MAX_LENGTH,
  LEAD_SOURCES,
  LEAD_STATUSES,
} from "./constants.js"

/* ---------- enums & primitives ---------- */

export const LeadStatusSchema = z.enum(LEAD_STATUSES)
export const LeadSourceSchema = z.enum(LEAD_SOURCES)

const LeadEmailSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email()
  .max(LEAD_EMAIL_MAX_LENGTH)

const LeadPhoneSchema = z
  .string()
  .trim()
  .max(LEAD_PHONE_MAX_LENGTH)
  .refine((val) => /^[\d\s+()./-]+$/.test(val), {
    message: "Phone number contains invalid characters",
  })
  .refine(
    (val) => (val.match(/\d/g) ?? []).length >= LEAD_PHONE_MIN_DIGITS,
    {
      message: `Phone number must contain at least ${LEAD_PHONE_MIN_DIGITS} digits`,
    }
  )

/* ---------- create lead ---------- */

/**
 * CreateLeadSchema — POST body (LEAD-R2, LEAD-R3).
 * Initial status is always NEW (set by the service, never by the client).
 * No contact channel is required at creation; the qualification bar
 * (LEAD-R4: name + email or phone) is enforced by qualifyLead, not here.
 * `campaignId` is first-touch attribution (CAM-R2): the campaign that
 * sourced this lead, set only here, never overwritten. The lead service
 * validates it (same org, DRAFT / ACTIVE) and rejects anything else with
 * CRM_CAMPAIGN_NOT_ATTRIBUTABLE.
 */
export const CreateLeadSchema = z.object({
  ownerId: z.string().uuid(),
  companyName: z
    .string()
    .trim()
    .min(1)
    .max(LEAD_COMPANY_NAME_MAX_LENGTH)
    .nullish(),
  contactName: z
    .string()
    .trim()
    .min(LEAD_CONTACT_NAME_MIN_LENGTH)
    .max(LEAD_CONTACT_NAME_MAX_LENGTH),
  email: LeadEmailSchema.nullish(),
  phone: LeadPhoneSchema.nullish(),
  source: LeadSourceSchema.nullish(),
  campaignId: z.string().uuid().nullish(),
})
export type CreateLeadInput = z.infer<typeof CreateLeadSchema>

/* ---------- update lead ---------- */

/**
 * UpdateLeadSchema — PATCH body (LEAD-R7).
 * Deliberately has NO status field: status changes only through the lifecycle
 * methods (qualify / disqualify / convert / reopen). The schema is not
 * `.strict()` — a status key is stripped by Zod — so LEAD-R7 enforcement
 * (reject with CRM_INVALID_TRANSITION, 409) lives in the lead service (P2),
 * which sees the raw body before parsing.
 *
 * Scalars: omitted = unchanged · null = clear (nullable fields only) · value = set.
 */
export const UpdateLeadSchema = z
  .object({
    ownerId: z.string().uuid().optional(),
    companyName: z
      .string()
      .trim()
      .min(1)
      .max(LEAD_COMPANY_NAME_MAX_LENGTH)
      .nullable()
      .optional(),
    contactName: z
      .string()
      .trim()
      .min(LEAD_CONTACT_NAME_MIN_LENGTH)
      .max(LEAD_CONTACT_NAME_MAX_LENGTH)
      .optional(),
    email: LeadEmailSchema.nullable().optional(),
    phone: LeadPhoneSchema.nullable().optional(),
    source: LeadSourceSchema.nullable().optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateLeadInput = z.infer<typeof UpdateLeadSchema>

/* ---------- lifecycle inputs ---------- */

/** DisqualifyLeadSchema — POST .../disqualify body (LEAD-R6). */
export const DisqualifyLeadSchema = z.object({
  reason: z
    .string()
    .trim()
    .min(1, { message: "A reason is required to disqualify a lead" })
    .max(LEAD_DISQUALIFIED_REASON_MAX_LENGTH),
})
export type DisqualifyLeadInput = z.infer<typeof DisqualifyLeadSchema>

/* ---------- params ---------- */

export const LeadParamSchema = z.object({
  leadId: z.string().uuid(),
})
export type LeadParam = z.infer<typeof LeadParamSchema>

/* ---------- list queries ---------- */

export const LeadOffsetListQuerySchema = z.object({
  page: z.coerce.number().int().min(1).default(LEAD_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(LEAD_MAX_PAGE_SIZE)
    .default(LEAD_DEFAULT_PAGE_SIZE),
  status: LeadStatusSchema.optional(),
  ownerId: z.string().uuid().optional(),
  source: LeadSourceSchema.optional(),
  search: z
    .string()
    .trim()
    .max(LEAD_SEARCH_MAX_LENGTH)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
})
export type LeadOffsetListQuery = z.infer<typeof LeadOffsetListQuerySchema>

/** Cursor-paginated `{ id, name }` options for reusable selectors (Party A7 pattern). */
export const LeadOptionsSchema = z.object({
  limit: z.coerce
    .number()
    .int()
    .min(1)
    .max(LEAD_OPTION_MAX_LIMIT)
    .default(LEAD_OPTION_DEFAULT_LIMIT),
  cursor: z.string().optional(),
  search: z
    .string()
    .trim()
    .max(LEAD_SEARCH_MAX_LENGTH)
    .optional()
    .transform((v) => (v && v.length > 0 ? v : undefined)),
})
export type LeadOptionsQuery = z.infer<typeof LeadOptionsSchema>

export const LeadOptionCursorSchema = z.object({
  name: z.string(),
  id: z.string().uuid(),
})
export type LeadOptionCursor = z.infer<typeof LeadOptionCursorSchema>

/* ---------- DTOs ---------- */

export const LeadDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  ownerId: z.string().uuid(),
  companyName: z.string().nullable(),
  contactName: z.string(),
  email: z.string().nullable(),
  phone: z.string().nullable(),
  source: LeadSourceSchema.nullable(),
  status: LeadStatusSchema,
  disqualifiedReason: z.string().nullable(),
  convertedPartyId: z.string().uuid().nullable(),
  // First-touch attribution (CAM-R2): set at creation, never overwritten.
  campaignId: z.string().uuid().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
  deletedAt: z.string().datetime().nullable(),
})
export type LeadDto = z.infer<typeof LeadDtoSchema>

/** List rows are lighter than the detail DTO (no disqualify reason). */
export const LeadListItemDtoSchema = LeadDtoSchema.omit({
  disqualifiedReason: true,
})
export type LeadListItemDto = z.infer<typeof LeadListItemDtoSchema>

export const LeadOffsetListResponseSchema = z.object({
  items: z.array(LeadListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type LeadOffsetListResponse = z.infer<typeof LeadOffsetListResponseSchema>

export const LeadOptionDtoSchema = z.object({
  id: z.string().uuid(),
  name: z.string(),
})
export type LeadOptionDto = z.infer<typeof LeadOptionDtoSchema>

/* ---------- delete lead ---------- */

/** Soft-delete response: the id of the soft-deleted lead. */
export const DeleteLeadResponseSchema = z.object({ id: z.string().uuid() })
export type DeleteLeadResponse = z.infer<typeof DeleteLeadResponseSchema>

/* ---------- conversion report ---------- */

const isIsoDate = (s: string): boolean => {
  const d = new Date(`${s}T00:00:00Z`)
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === s
}

/**
 * LeadConversionReportQuerySchema — GET .../reports/conversion-rate query
 * (SPEC §10, LP4-01). The period is an inclusive whole-day window on
 * `created_at`; both dates are YYYY-MM-DD and `from` must be on or before
 * `to`. The rate is CONVERTED / (CONVERTED + DISQUALIFIED), derived live
 * from crm_leads — there is no separate reporting table.
 */
export const LeadConversionReportQuerySchema = z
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
    source: LeadSourceSchema.optional(),
  })
  .refine((v) => !v.from || !v.to || v.from <= v.to, {
    message: "from must be on or before to",
  })
export type LeadConversionReportQuery = z.infer<
  typeof LeadConversionReportQuerySchema
>

/** One conversion-rate row: a source, or null for leads with no source. */
export const LeadConversionRateRowSchema = z.object({
  source: LeadSourceSchema.nullable(),
  converted: z.number().int().min(0),
  disqualified: z.number().int().min(0),
  /** null when no lead reached a terminal outcome in the window. */
  rate: z.number().min(0).max(1).nullable(),
})
export type LeadConversionRateRow = z.infer<typeof LeadConversionRateRowSchema>

export const LeadConversionReportSchema = z.object({
  from: z.string().nullable(),
  to: z.string().nullable(),
  total: z.object({
    converted: z.number().int().min(0),
    disqualified: z.number().int().min(0),
    rate: z.number().min(0).max(1).nullable(),
  }),
  bySource: z.array(LeadConversionRateRowSchema),
})
export type LeadConversionReport = z.infer<typeof LeadConversionReportSchema>
