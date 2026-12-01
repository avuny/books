import { and, desc, eq, lt } from "@avuny/db"
import { platformAdmins, platformAuditEvents, type DB } from "@avuny/db"
import {
  maskGatewayConfig,
  type PlatformAuditList,
  type PlatformAuditListQuery,
} from "@avuny/contracts/platform-admin"
import { ok, type Result } from "@avuny/utils"

const mask = (v: Record<string, unknown> | null) =>
  v ? (maskGatewayConfig(v) as Record<string, unknown>) : null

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
    .where(
      and(
        query.resource
          ? eq(platformAuditEvents.resource, query.resource)
          : undefined,
        query.action ? eq(platformAuditEvents.action, query.action) : undefined,
        query.adminId
          ? eq(platformAuditEvents.adminId, query.adminId)
          : undefined,
        query.before
          ? lt(platformAuditEvents.occurredAt, new Date(query.before))
          : undefined
      )
    )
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
        before: mask(e.before),
        after: mask(e.after),
        ipAddress: e.ipAddress,
      })),
      nextBefore:
        rows.length > query.limit && last
          ? last.e.occurredAt.toISOString()
          : null,
    },
  })
}
