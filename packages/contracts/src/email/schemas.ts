import { z } from "@avuny/zod"
import {
  EMAIL_ADDRESS_MAX_LENGTH,
  EMAIL_BODY_HTML_MAX_LENGTH,
  EMAIL_BODY_TEXT_MAX_LENGTH,
  EMAIL_BODY_TEXT_MIN_LENGTH,
  EMAIL_CONSENT_EVIDENCE_MAX_LENGTH,
  EMAIL_CONSENT_SOURCES,
  EMAIL_CONSENT_STATUSES,
  EMAIL_DEFAULT_PAGE,
  EMAIL_DEFAULT_PAGE_SIZE,
  EMAIL_DELIVERY_EVENT_TYPES,
  EMAIL_DISPLAY_NAME_MAX_LENGTH,
  EMAIL_FOOTER_LINE_MAX_LENGTH,
  EMAIL_FROM_NAME_MAX_LENGTH,
  EMAIL_MAX_PAGE_SIZE,
  EMAIL_RECIPIENT_SKIP_REASONS,
  EMAIL_RECIPIENT_STATUSES,
  EMAIL_SEARCH_MAX_LENGTH,
  EMAIL_SEND_STATUSES,
  EMAIL_SOURCE_MODULES,
  EMAIL_SUBJECT_MAX_LENGTH,
  EMAIL_SUBJECT_MIN_LENGTH,
  EMAIL_SUPPRESSION_REASONS,
  EMAIL_SUPPRESSION_SCOPES,
  EMAIL_SUPPRESSION_SOURCES,
} from "./constants.js"

/* ---------- enums & primitives ---------- */

export const EmailSendStatusSchema = z.enum(EMAIL_SEND_STATUSES)
export const EmailRecipientStatusSchema = z.enum(EMAIL_RECIPIENT_STATUSES)
export const EmailRecipientSkipReasonSchema = z.enum(
  EMAIL_RECIPIENT_SKIP_REASONS
)
export const EmailConsentStatusSchema = z.enum(EMAIL_CONSENT_STATUSES)
export const EmailConsentSourceSchema = z.enum(EMAIL_CONSENT_SOURCES)
export const EmailSuppressionReasonSchema = z.enum(EMAIL_SUPPRESSION_REASONS)
export const EmailSuppressionSourceSchema = z.enum(EMAIL_SUPPRESSION_SOURCES)
export const EmailSuppressionScopeSchema = z.enum(EMAIL_SUPPRESSION_SCOPES)
export const EmailDeliveryEventTypeSchema = z.enum(EMAIL_DELIVERY_EVENT_TYPES)
export const EmailSourceModuleSchema = z.enum(EMAIL_SOURCE_MODULES)

/**
 * An email address on the wire. Normalized once at write time — trim and
 * lowercase (SPEC §2.4) — so suppression/consent/dedupe lookups always
 * use the normalized form. Malformed addresses in manual writes are
 * refused by the service with EMAIL_INVALID_ADDRESS where the route
 * needs that code rather than a generic validation error.
 */
export const EmailAddressSchema = z
  .string()
  .trim()
  .toLowerCase()
  .email()
  .max(EMAIL_ADDRESS_MAX_LENGTH)

const EmailOffsetListQueryBase = {
  page: z.coerce.number().int().min(1).default(EMAIL_DEFAULT_PAGE),
  pageSize: z.coerce
    .number()
    .int()
    .min(1)
    .max(EMAIL_MAX_PAGE_SIZE)
    .default(EMAIL_DEFAULT_PAGE_SIZE),
}

const EmailSearchSchema = z
  .string()
  .trim()
  .max(EMAIL_SEARCH_MAX_LENGTH)
  .optional()
  .transform((v) => (v && v.length > 0 ? v : undefined))

/* ---------- send campaign email ---------- */

/**
 * SendCampaignEmailSchema — POST .../crm/campaigns/{id}/send body
 * (SPEC §6.3, §6.4; D-EMAIL-9). Content only: recipients are the
 * campaign's enrolled list, resolved and snapshotted by the service.
 * Unknown merge fields and unsanitizable HTML are refused by the
 * service with EMAIL_INVALID_CONTENT, not here, so the code — not a
 * generic validation error — is what the client sees.
 *
 * `testSendTo` delivers one clearly-marked test copy to a single typed
 * address, bypassing recipient resolution, consent and quota, and
 * creates no batch row (SPEC §6.3).
 */
export const SendCampaignEmailSchema = z.object({
  subject: z
    .string()
    .trim()
    .min(EMAIL_SUBJECT_MIN_LENGTH)
    .max(EMAIL_SUBJECT_MAX_LENGTH),
  bodyText: z
    .string()
    .trim()
    .min(EMAIL_BODY_TEXT_MIN_LENGTH)
    .max(EMAIL_BODY_TEXT_MAX_LENGTH),
  bodyHtml: z.string().trim().max(EMAIL_BODY_HTML_MAX_LENGTH).nullish(),
  testSendTo: EmailAddressSchema.optional(),
})
export type SendCampaignEmailInput = z.infer<typeof SendCampaignEmailSchema>

/** Per-state recipient counts for one send, derived live (SPEC §10). */
export const EmailSendCountsSchema = z.object({
  queued: z.number().int().min(0),
  sent: z.number().int().min(0),
  delivered: z.number().int().min(0),
  bounced: z.number().int().min(0),
  complained: z.number().int().min(0),
  unsubscribed: z.number().int().min(0),
  suppressed: z.number().int().min(0),
  skipped: z.number().int().min(0),
  failed: z.number().int().min(0),
})
export type EmailSendCounts = z.infer<typeof EmailSendCountsSchema>

export const EmailSendDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  sourceModule: EmailSourceModuleSchema,
  sourceId: z.string().uuid(),
  subject: z.string(),
  bodyText: z.string(),
  bodyHtml: z.string().nullable(),
  fromName: z.string(),
  replyTo: z.string().nullable(),
  status: EmailSendStatusSchema,
  recipientCount: z.number().int().min(0),
  deliverableCount: z.number().int().min(0),
  counts: EmailSendCountsSchema,
  createdBy: z.string().uuid().nullable(),
  queuedAt: z.string().datetime().nullable(),
  sentAt: z.string().datetime().nullable(),
  cancelledAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})
export type EmailSendDto = z.infer<typeof EmailSendDtoSchema>

/** Send-history rows carry the same fields as the detail DTO. */
export const EmailSendListItemDtoSchema = EmailSendDtoSchema
export type EmailSendListItemDto = z.infer<typeof EmailSendListItemDtoSchema>

export const EmailSendOffsetListQuerySchema = z.object({
  ...EmailOffsetListQueryBase,
  status: EmailSendStatusSchema.optional(),
})
export type EmailSendOffsetListQuery = z.infer<
  typeof EmailSendOffsetListQuerySchema
>

export const EmailSendOffsetListResponseSchema = z.object({
  items: z.array(EmailSendListItemDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type EmailSendOffsetListResponse = z.infer<
  typeof EmailSendOffsetListResponseSchema
>

/** Test-send response: no batch exists, so only the target echoes back. */
export const EmailTestSendResponseSchema = z.object({
  testSendTo: z.string().email(),
  subject: z.string(),
})
export type EmailTestSendResponse = z.infer<typeof EmailTestSendResponseSchema>

/* ---------- send recipients ---------- */

export const EmailSendRecipientDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  sendId: z.string().uuid(),
  address: z.string(),
  displayName: z.string().max(EMAIL_DISPLAY_NAME_MAX_LENGTH).nullable(),
  leadId: z.string().uuid().nullable(),
  partyId: z.string().uuid().nullable(),
  status: EmailRecipientStatusSchema,
  skipReason: EmailRecipientSkipReasonSchema.nullable(),
  attemptCount: z.number().int().min(0),
  sentAt: z.string().datetime().nullable(),
  deliveredAt: z.string().datetime().nullable(),
  bouncedAt: z.string().datetime().nullable(),
  complainedAt: z.string().datetime().nullable(),
  unsubscribedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})
export type EmailSendRecipientDto = z.infer<
  typeof EmailSendRecipientDtoSchema
>

export const EmailSendRecipientOffsetListQuerySchema = z.object({
  ...EmailOffsetListQueryBase,
  status: EmailRecipientStatusSchema.optional(),
})
export type EmailSendRecipientOffsetListQuery = z.infer<
  typeof EmailSendRecipientOffsetListQuerySchema
>

export const EmailSendRecipientOffsetListResponseSchema = z.object({
  items: z.array(EmailSendRecipientDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type EmailSendRecipientOffsetListResponse = z.infer<
  typeof EmailSendRecipientOffsetListResponseSchema
>

/* ---------- params ---------- */

export const EmailSendParamSchema = z.object({
  campaignId: z.string().uuid(),
  sendId: z.string().uuid(),
})
export type EmailSendParam = z.infer<typeof EmailSendParamSchema>

export const EmailSuppressionParamSchema = z.object({
  suppressionId: z.string().uuid(),
})
export type EmailSuppressionParam = z.infer<typeof EmailSuppressionParamSchema>

/* ---------- suppressions ---------- */

/**
 * CreateEmailSuppressionSchema — POST .../email/suppressions body.
 * A tenant write is always organization-scoped with reason/source
 * MANUAL, set by the service; platform-global entries are created only
 * by the webhook path or a platform admin (SPEC §5.7), never here.
 */
export const CreateEmailSuppressionSchema = z.object({
  address: EmailAddressSchema,
})
export type CreateEmailSuppressionInput = z.infer<
  typeof CreateEmailSuppressionSchema
>

export const EmailSuppressionDtoSchema = z.object({
  id: z.string().uuid(),
  /** Null = platform-global entry, shown read-only (SPEC §6.1). */
  orgId: z.string().uuid().nullable(),
  scope: EmailSuppressionScopeSchema,
  address: z.string(),
  reason: EmailSuppressionReasonSchema,
  source: EmailSuppressionSourceSchema,
  sourceSendId: z.string().uuid().nullable(),
  removedAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
})
export type EmailSuppressionDto = z.infer<typeof EmailSuppressionDtoSchema>

export const EmailSuppressionOffsetListQuerySchema = z.object({
  ...EmailOffsetListQueryBase,
  reason: EmailSuppressionReasonSchema.optional(),
  scope: EmailSuppressionScopeSchema.optional(),
  search: EmailSearchSchema,
})
export type EmailSuppressionOffsetListQuery = z.infer<
  typeof EmailSuppressionOffsetListQuerySchema
>

export const EmailSuppressionOffsetListResponseSchema = z.object({
  items: z.array(EmailSuppressionDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type EmailSuppressionOffsetListResponse = z.infer<
  typeof EmailSuppressionOffsetListResponseSchema
>

/** Removal response: the id of the soft-removed entry. */
export const DeleteEmailSuppressionResponseSchema = z.object({
  id: z.string().uuid(),
})
export type DeleteEmailSuppressionResponse = z.infer<
  typeof DeleteEmailSuppressionResponseSchema
>

/* ---------- consents ---------- */

/**
 * RecordEmailConsentSchema — POST .../email/consents body (SPEC §3.3,
 * D-EMAIL-5). Explicit consent with source recorded; no grandfathered
 * lists, no double opt-in in v1. Source UNSUBSCRIBE arrives only via
 * the unsubscribe path, which also writes the suppression entry in the
 * same transaction (EMAIL-R5) — the service refuses it here.
 */
export const RecordEmailConsentSchema = z.object({
  address: EmailAddressSchema,
  status: EmailConsentStatusSchema,
  source: EmailConsentSourceSchema,
  evidence: z
    .string()
    .trim()
    .max(EMAIL_CONSENT_EVIDENCE_MAX_LENGTH)
    .nullish(),
})
export type RecordEmailConsentInput = z.infer<
  typeof RecordEmailConsentSchema
>

export const EmailConsentDtoSchema = z.object({
  id: z.string().uuid(),
  orgId: z.string().uuid(),
  address: z.string(),
  status: EmailConsentStatusSchema,
  source: EmailConsentSourceSchema,
  evidence: z.string().nullable(),
  grantedAt: z.string().datetime().nullable(),
  withdrawnAt: z.string().datetime().nullable(),
  createdAt: z.string().datetime(),
  updatedAt: z.string().datetime(),
})
export type EmailConsentDto = z.infer<typeof EmailConsentDtoSchema>

export const EmailConsentOffsetListQuerySchema = z.object({
  ...EmailOffsetListQueryBase,
  status: EmailConsentStatusSchema.optional(),
  search: EmailSearchSchema,
})
export type EmailConsentOffsetListQuery = z.infer<
  typeof EmailConsentOffsetListQuerySchema
>

export const EmailConsentOffsetListResponseSchema = z.object({
  items: z.array(EmailConsentDtoSchema),
  page: z.number().int(),
  pageSize: z.number().int(),
  total: z.number().int(),
})
export type EmailConsentOffsetListResponse = z.infer<
  typeof EmailConsentOffsetListResponseSchema
>

/* ---------- organization email settings ---------- */

/**
 * EmailOrgSettingsDto — GET .../email/settings (SPEC §5.6, D-EMAIL-3).
 * One row per organization, created on first save; before that the
 * service returns nulls (from-name defaults to the organization name,
 * reply-to to the platform no-reply) and updatedAt null.
 */
export const EmailOrgSettingsDtoSchema = z.object({
  orgId: z.string().uuid(),
  fromName: z.string().nullable(),
  replyTo: z.string().nullable(),
  footerLine: z.string().nullable(),
  updatedAt: z.string().datetime().nullable(),
})
export type EmailOrgSettingsDto = z.infer<typeof EmailOrgSettingsDtoSchema>

/**
 * UpdateEmailOrgSettingsSchema — PUT .../email/settings body.
 * Scalars: omitted = unchanged · null = clear to the platform default ·
 * value = set.
 */
export const UpdateEmailOrgSettingsSchema = z
  .object({
    fromName: z
      .string()
      .trim()
      .min(1)
      .max(EMAIL_FROM_NAME_MAX_LENGTH)
      .nullable()
      .optional(),
    replyTo: EmailAddressSchema.nullable().optional(),
    footerLine: z
      .string()
      .trim()
      .max(EMAIL_FOOTER_LINE_MAX_LENGTH)
      .nullable()
      .optional(),
  })
  .refine((v) => Object.values(v).some((x) => x !== undefined), {
    message: "Send at least one field to update",
  })
export type UpdateEmailOrgSettingsInput = z.infer<
  typeof UpdateEmailOrgSettingsSchema
>
