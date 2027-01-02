import { and, desc, eq, gte, lt, lte } from "@avuny/db"
import { platformAdmins, platformAuditEvents, type DB } from "@avuny/db"
import {
  auditReferenceFieldsFor,
  maskAuditPayload,
  type PlatformAuditExport,
  type PlatformAuditExportQuery,
  type PlatformAuditList,
  type PlatformAuditListQuery,
} from "@avuny/contracts/platform-admin"
import { ok, type Result } from "@avuny/utils"
import { buildCsv } from "../../../lib/csv.js"

/**
 * Masking on the way out (#2236). The write path declares which snapshot fields are references to a
 * secret rather than secrets; this asks the same question for the same resource, so a reference the
 * table holds open is shown and a credential-shaped value is still masked wherever it sits.
 */
const mask = (v: Record<string, unknown> | null, resource: string) =>
  v
    ? (maskAuditPayload(
        v,
        auditReferenceFieldsFor(resource)
      ) as Record<string, unknown>)
    : null

/** The filters the list and the export share, so a download matches what the screen shows. */
type AuditFilters = Omit<PlatformAuditListQuery, "limit">

const where = (query: AuditFilters) =>
  and(
    query.resource ? eq(platformAuditEvents.resource, query.resource) : undefined,
    query.action ? eq(platformAuditEvents.action, query.action) : undefined,
    query.adminId ? eq(platformAuditEvents.adminId, query.adminId) : undefined,
    query.before
      ? lt(platformAuditEvents.occurredAt, new Date(query.before))
      : undefined,
    query.from
      ? gte(platformAuditEvents.occurredAt, new Date(query.from))
      : undefined,
    query.to
      ? lte(platformAuditEvents.occurredAt, new Date(query.to))
      : undefined
  )

/** The export is a file, not a page: it stops at this many rows and says so through rowCount. */
const EXPORT_LIMIT = 5000
const stamp = (d: Date) => d.toISOString().slice(0, 10)

/** Newest first, filtered, paged by time. Credential-looking values are masked even though writers avoid them. */
export async function listPlatformAudit(
  db: DB,
  query: PlatformAuditListQuery
): Promise<Result<PlatformAuditList>> {
  const rows = await db
    .select({
      e: platformAuditEvents,
      adminEmail: platformAdmins.email,
    })
    .from(platformAuditEvents)
    .leftJoin(
      platformAdmins,
      eq(platformAdmins.id, platformAuditEvents.adminId)
    )
    .where(where(query))
    .orderBy(desc(platformAuditEvents.occurredAt), desc(platformAuditEvents.id))
    .limit(query.limit + 1)
  const page = rows.slice(0, query.limit)
  const last = page[page.length - 1]
  return ok({
    data: {
      items: page.map(({ e, adminEmail }) => ({
        id: e.id,
        occurredAt: e.occurredAt.toISOString(),
        adminId: e.adminId,
        adminEmail,
        action: e.action,
        resource: e.resource,
        resourceId: e.resourceId,
        before: mask(e.before, e.resource),
        after: mask(e.after, e.resource),
        ipAddress: e.ipAddress,
      })),
      nextBefore:
        rows.length > query.limit && last
          ? last.e.occurredAt.toISOString()
          : null,
    },
  })
}

/**
 * CSV of the audit log under the same filters as the list (A7-01b). The payloads are masked the
 * same way the viewer masks them and capped per cell, because a before/after can be large and the
 * point of the file is the trail, not the documents.
 */
export async function exportPlatformAudit(
  db: DB,
  query: PlatformAuditExportQuery
): Promise<Result<PlatformAuditExport>> {
  const rows = await db
    .select({ e: platformAuditEvents, adminEmail: platformAdmins.email })
    .from(platformAuditEvents)
    .leftJoin(platformAdmins, eq(platformAdmins.id, platformAuditEvents.adminId))
    .where(where(query))
    .orderBy(desc(platformAuditEvents.occurredAt), desc(platformAuditEvents.id))
    .limit(EXPORT_LIMIT)
  const cell = (v: Record<string, unknown> | null, resource: string) => {
    const masked = mask(v, resource)
    if (!masked) return ""
    const text = JSON.stringify(masked)
    return text.length > 1000 ? `${text.slice(0, 1000)}…` : text
  }
  const content = buildCsv(
    [
      "id",
      "occurred_at",
      "admin_email",
      "action",
      "resource",
      "resource_id",
      "ip_address",
      "before",
      "after",
    ],
    rows.map(({ e, adminEmail }) => [
      e.id,
      e.occurredAt,
      adminEmail,
      e.action,
      e.resource,
      e.resourceId,
      e.ipAddress,
      cell(e.before, e.resource),
      cell(e.after, e.resource),
    ])
  )
  return ok({
    data: {
      fileName: `platform-audit-${stamp(new Date())}.csv`,
      contentType: "text/csv",
      rowCount: rows.length,
      content,
    },
  })
}
