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
