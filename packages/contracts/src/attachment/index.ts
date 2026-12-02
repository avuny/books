import { z } from "@avuny/zod"

/**
 * Attachments (docs/modules/attachments/SPEC.md). Files on documents and records, kept private and
 * checked before anything is stored. Limits are plan data (limit.attachment_max_bytes and
 * limit.storage_bytes), never code.
 */

export const ATTACHMENT_STATUSES = ["active", "deleted"] as const
export type AttachmentStatus = (typeof ATTACHMENT_STATUSES)[number]

/** What a file can be attached to. A new target type needs its own permission and existence check. */
export const ATTACHMENT_TARGET_TYPES = [
  "sales_invoice",
  "vendor_bill",
  "item",
  "party",
] as const
export type AttachmentTargetType = (typeof ATTACHMENT_TARGET_TYPES)[number]

/** Placeholder defaults (owner decision A2). Plans override them through entitlements. */
export const ATTACHMENT_DEFAULT_MAX_BYTES_FREE = 10 * 1024 * 1024
export const ATTACHMENT_DEFAULT_MAX_BYTES_PAID = 25 * 1024 * 1024
/** Days a deleted file can be recovered before its bytes are removed (A5). */
export const ATTACHMENT_RECOVERY_DAYS = 30
export const ATTACHMENT_FILE_NAME_MAX_LENGTH = 200

/** The only types accepted. The type comes from the file bytes, never from the client. */
export const ATTACHMENT_ALLOWED_TYPES = [
  "application/pdf",
  "image/png",
  "image/jpeg",
  "image/gif",
  "image/webp",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "text/csv",
  "text/plain",
] as const
export type AttachmentContentType = (typeof ATTACHMENT_ALLOWED_TYPES)[number]

export const AttachmentErrorCode = {
  ATTACHMENT_NOT_FOUND: "ATTACHMENT_NOT_FOUND",
  ATTACHMENT_TARGET_INVALID: "ATTACHMENT_TARGET_INVALID",
  ATTACHMENT_TYPE_NOT_ALLOWED: "ATTACHMENT_TYPE_NOT_ALLOWED",
  ATTACHMENT_TOO_LARGE: "ATTACHMENT_TOO_LARGE",
  ATTACHMENT_EMPTY: "ATTACHMENT_EMPTY",
} as const
export type AttachmentErrorCode =
  (typeof AttachmentErrorCode)[keyof typeof AttachmentErrorCode]

export const AttachmentDtoSchema = z.object({
  id: z.string().uuid(),
  targetType: z.enum(ATTACHMENT_TARGET_TYPES),
  targetId: z.string().uuid(),
  fileName: z.string(),
  contentType: z.string(),
  sizeBytes: z.number().int().nonnegative(),
  uploadedBy: z.string().uuid().nullable(),
  uploadedAt: z.string(),
})
export type AttachmentDto = z.infer<typeof AttachmentDtoSchema>

export const AttachmentListResponseSchema = z.object({
  items: z.array(AttachmentDtoSchema),
})
export type AttachmentListResponse = z.infer<
  typeof AttachmentListResponseSchema
>
