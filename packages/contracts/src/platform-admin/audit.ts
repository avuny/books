import { z } from "@avuny/zod"

/** Platform audit log viewer (A7-01, PA-R6). Read only; the log is append-only in the database. */
export const PlatformAuditEventSchema = z.object({
  id: z.string().uuid(),
  occurredAt: z.string(),
  adminId: z.string().uuid().nullable(),
  /** Null for the bootstrap CLI and anonymous events such as a failed login for an unknown email. */
  adminEmail: z.string().nullable(),
  action: z.string(),
  resource: z.string(),
  resourceId: z.string().nullable(),
  /** Values under credential-looking keys are masked. */
  before: z.record(z.string(), z.unknown()).nullable(),
  after: z.record(z.string(), z.unknown()).nullable(),
  ipAddress: z.string().nullable(),
})
export type PlatformAuditEvent = z.infer<typeof PlatformAuditEventSchema>

export const PlatformAuditListQuerySchema = z.object({
  resource: z.string().max(64).optional(),
  action: z.string().max(64).optional(),
  adminId: z.string().uuid().optional(),
  /** Page back in time: only events older than this ISO time (the previous page's `nextBefore`). */
  before: z.string().datetime().optional(),
  /** Inclusive lower bound on when the event happened. */
  from: z.string().datetime().optional(),
  /** Inclusive upper bound on when the event happened. */
  to: z.string().datetime().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
})
export type PlatformAuditListQuery = z.infer<
  typeof PlatformAuditListQuerySchema
>

export const PlatformAuditListSchema = z.object({
  items: z.array(PlatformAuditEventSchema),
  /** Pass as `before` for the next page; null when this is the last page. */
  nextBefore: z.string().nullable(),
})
export type PlatformAuditList = z.infer<typeof PlatformAuditListSchema>

/**
 * The list's filters without paging (A7-01b). `before` is a cursor, not a filter, so a download must
 * not take one: the export is the whole filtered range, not the page on screen.
 */
export const PlatformAuditExportQuerySchema = PlatformAuditListQuerySchema.omit({
  before: true,
  limit: true,
})
export type PlatformAuditExportQuery = z.infer<
  typeof PlatformAuditExportQuerySchema
>

/** CSV of the audit log with the same filters as the list (A7-01b, `export:platform-audit`). */
export const PlatformAuditExportSchema = z.object({
  fileName: z.string(),
  contentType: z.string(),
  rowCount: z.number().int(),
  content: z.string(),
})
export type PlatformAuditExport = z.infer<typeof PlatformAuditExportSchema>
