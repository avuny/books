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
  // HR expenses (issue #470): receipts attach to a claim via
  // target_type + target_id; no file bytes live in HR tables.
  "hr_expense_claim",
  // HR recruitment (issue #472): CVs attach to an applicant via
  // target_type + target_id; no file bytes live in HR tables.
  "hr_applicant",
  // HR training (issue #475): certificate documents attach to a
  // certification via target_type + target_id; no file bytes live in
  // HR tables. Read needs read:hr-certification, write needs
  // update:hr-certification (server target registry, D-TRN-7).
  "hr_certification",
] as const
export type AttachmentTargetType = (typeof ATTACHMENT_TARGET_TYPES)[number]

/** Placeholder defaults (owner decision A2). Plans override them through entitlements. */
export const ATTACHMENT_DEFAULT_MAX_BYTES_FREE = 10 * 1024 * 1024
export const ATTACHMENT_DEFAULT_MAX_BYTES_PAID = 25 * 1024 * 1024
export const ATTACHMENT_DEFAULT_MAX_BYTES_MAX = 50 * 1024 * 1024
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
  /** Uploads are off for this organization (plan, switch or frozen). Existing files stay readable. */
  ATTACHMENT_UPLOADS_UNAVAILABLE: "ATTACHMENT_UPLOADS_UNAVAILABLE",
  /** Downloading every file is for organization administrators only. */
  ATTACHMENT_ARCHIVE_FORBIDDEN: "ATTACHMENT_ARCHIVE_FORBIDDEN",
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

export const ATTACHMENT_FEATURE_KEY = "feature.attachments"
export const ATTACHMENT_MAX_BYTES_KEY = "limit.attachment_max_bytes"
export const ATTACHMENT_STORAGE_KEY = "limit.storage_bytes"

/**
 * Starter plan values (the owner confirmed these parameters by WhatsApp at 12:19 AM on 2026-12-02, per the coordinator): 10 MB per file on Free,
 * 100 MB storage on Free. Per-file size rises by plan (Free 10 MB, Pro 25 MB, Max and Legacy 50 MB). Paid storage starters (Pro 1 GB, Max 5 GB, Legacy 25 GB) follow the "each plan increases" direction; nothing starts unlimited. Plan data after the first seed, never code.
 */
export const ATTACHMENT_STARTER_LIMITS: readonly {
  key: string
  plan: "free" | "pro" | "max" | "legacy"
  value: number
}[] = [
  {
    key: ATTACHMENT_MAX_BYTES_KEY,
    plan: "free",
    value: ATTACHMENT_DEFAULT_MAX_BYTES_FREE,
  },
  {
    key: ATTACHMENT_MAX_BYTES_KEY,
    plan: "pro",
    value: ATTACHMENT_DEFAULT_MAX_BYTES_PAID,
  },
  {
    key: ATTACHMENT_MAX_BYTES_KEY,
    plan: "max",
    value: ATTACHMENT_DEFAULT_MAX_BYTES_MAX,
  },
  {
    key: ATTACHMENT_MAX_BYTES_KEY,
    plan: "legacy",
    value: ATTACHMENT_DEFAULT_MAX_BYTES_MAX,
  },
  { key: ATTACHMENT_STORAGE_KEY, plan: "free", value: 100 * 1024 * 1024 },
  { key: ATTACHMENT_STORAGE_KEY, plan: "pro", value: 1024 * 1024 * 1024 },
  { key: ATTACHMENT_STORAGE_KEY, plan: "max", value: 5 * 1024 * 1024 * 1024 },
  {
    key: ATTACHMENT_STORAGE_KEY,
    plan: "legacy",
    value: 25 * 1024 * 1024 * 1024,
  },
]
export * from "./locales/index.js"
