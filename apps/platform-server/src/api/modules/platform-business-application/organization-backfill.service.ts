import { and, desc, eq, inArray, isNull } from "@avuny/db"
import {
  adoptApplicationType,
  businessApplicationVersions,
  businessApplications,
  organizationBusinessApplications,
  organizations,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  BA_GENERAL_BUSINESS_KEY,
  PLATFORM_AUDIT_ACTIONS,
  PlatformBusinessApplicationErrorCode as Code,
  type BaBackfillReport,
  type BaBackfillRollbackReport,
} from "@avuny/contracts/platform-admin"
import { fail, ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * General Business backfill for existing organizations (#734, owner decision
 * BA-D1): idempotent, reversible, dry-run first, and it never overwrites
 * configuration. It only INSERTS an assignment row for an organization that has
 * no assignment row at all, and it touches nothing else (not subscriptions,
 * entitlements, users, roles or business records).
 *
 * There is deliberately no route, CLI or job calling this yet. A production run
 * needs the owner's explicit go (BA-OPEN-4), the dry-run report and a rehearsed
 * rollback; the entry point is added with that approval.
 */

type R<T> = Result<T, Code>
const Resource = "organization-business-application"

async function generalBusinessTarget(db: DB, applicationKey: string) {
  const [app] = await db
    .select()
    .from(businessApplications)
    .where(eq(businessApplications.key, applicationKey))
  if (!app || app.status !== "active") return null
  const [version] = await db
    .select()
    .from(businessApplicationVersions)
    .where(
      and(
        eq(businessApplicationVersions.applicationId, app.id),
        eq(businessApplicationVersions.status, "published")
      )
    )
    .orderBy(desc(businessApplicationVersions.versionNumber))
    .limit(1)
  return version ? { app, version } : null
}

/** Live organizations and how many assignment rows each has. */
async function organizationsWithAssignmentCounts(db: DB) {
  const orgs = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(isNull(organizations.deletedAt))
  const rows = await db
    .select({ organizationId: organizationBusinessApplications.organizationId })
    .from(organizationBusinessApplications)
  const counts = new Map<string, number>()
  for (const r of rows)
    counts.set(r.organizationId, (counts.get(r.organizationId) ?? 0) + 1)
  return orgs.map((o) => ({ id: o.id, rows: counts.get(o.id) ?? 0 }))
}

/**
 * Pins every organization that has no assignment to the latest published
 * General Business version, as its primary. `dryRun` reports the same list and
 * writes nothing. Running it again changes nothing.
 */
export async function backfillGeneralBusiness(
  db: DB,
  admin: PlatformAdmin,
  input: {
    dryRun: boolean
    applicationKey?: string
    /** Limit the run to these organizations (a staged or pilot run). Omit for all. */
    organizationIds?: string[]
  },
  ctx: RequestContext
): Promise<R<BaBackfillReport>> {
  const key = input.applicationKey ?? BA_GENERAL_BUSINESS_KEY
  const target = await generalBusinessTarget(db, key)
  if (!target)
    return fail({
      error: Code.GENERAL_BUSINESS_NOT_PUBLISHED,
      msg: "The General Business application has no published version",
    })
  const all = await organizationsWithAssignmentCounts(db)
  const scope = input.organizationIds ? new Set(input.organizationIds) : null
  const inScope = scope ? all.filter((o) => scope.has(o.id)) : all
  const eligible = inScope.filter((o) => o.rows === 0).map((o) => o.id)
  let assigned = 0
  if (!input.dryRun) {
    for (const organizationId of eligible) {
      const done = await db.transaction(async (tx) => {
        const locked = await tx
          .select({ id: organizations.id })
          .from(organizations)
          .where(
            and(
              eq(organizations.id, organizationId),
              isNull(organizations.deletedAt)
            )
          )
          .for("update")
        if (!locked[0]) return false
        // Re-check inside the lock: an admin may have assigned in the meantime.
        const existing = await tx
          .select({ id: organizationBusinessApplications.id })
          .from(organizationBusinessApplications)
          .where(
            eq(organizationBusinessApplications.organizationId, organizationId)
          )
          .limit(1)
        if (existing[0]) return false
        const [row] = await tx
          .insert(organizationBusinessApplications)
          .values({
            organizationId,
            applicationId: target.app.id,
            pinnedVersionId: target.version.id,
            status: "active",
            isPrimary: true,
            source: "backfill",
            assignedBy: admin.id,
          })
          .returning()
        // The same guard as creation (#1772): this is a second way an organization gets an
        // application without an admin choosing a type, so it is a second way to produce the state
        // the type-change refusal exists to prevent. It fills a null type and never overwrites a
        // classification an admin made.
        await adoptApplicationType(tx, organizationId, target.app.appTypeId)
        await writePlatformAudit(tx, {
          adminId: admin.id,
          action: PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_BACKFILLED,
          resource: Resource,
          resourceId: row!.id,
          after: {
            organizationId,
            applicationId: target.app.id,
            pinnedVersionId: target.version.id,
            source: "backfill",
          },
          ipAddress: ctx.ipAddress,
        })
        return true
      })
      if (done) assigned += 1
    }
  }
  return ok({
    data: {
      dryRun: input.dryRun,
      applicationKey: key,
      versionId: target.version.id,
      versionNumber: target.version.versionNumber,
      eligibleOrganizationIds: eligible,
      assigned,
      skippedWithAssignments: inScope.length - eligible.length,
    },
  })
}

/**
 * Undoes the backfill: removes backfill rows that are still exactly as written
 * (active, primary, never re-pinned, the organization's only assignment).
 * A row an admin changed since is kept and counted. `dryRun` writes nothing.
 */
export async function rollbackGeneralBusinessBackfill(
  db: DB,
  admin: PlatformAdmin,
  input: { dryRun: boolean; organizationIds?: string[] },
  ctx: RequestContext
): Promise<R<BaBackfillRollbackReport>> {
  const scope = input.organizationIds ? new Set(input.organizationIds) : null
  const rows = (
    await db
      .select()
      .from(organizationBusinessApplications)
      .where(eq(organizationBusinessApplications.source, "backfill"))
  ).filter((r) => !scope || scope.has(r.organizationId))
  const orgIds = [...new Set(rows.map((r) => r.organizationId))]
  const perOrg = new Map<string, number>()
  if (orgIds.length > 0) {
    const all = await db
      .select({
        organizationId: organizationBusinessApplications.organizationId,
      })
      .from(organizationBusinessApplications)
      .where(inArray(organizationBusinessApplications.organizationId, orgIds))
    for (const r of all)
      perOrg.set(r.organizationId, (perOrg.get(r.organizationId) ?? 0) + 1)
  }
  const untouched = (r: (typeof rows)[number]) =>
    r.status === "active" &&
    r.isPrimary &&
    r.previousPinnedVersionId === null &&
    perOrg.get(r.organizationId) === 1
  const removable = rows.filter(untouched)
  let removed = 0
  if (!input.dryRun) {
    for (const r of removable) {
      const done = await db.transaction(async (tx) => {
        await tx
          .select({ id: organizations.id })
          .from(organizations)
          .where(eq(organizations.id, r.organizationId))
          .for("update")
        // Re-read inside the lock; delete only if it is still untouched.
        const current = await tx
          .select()
          .from(organizationBusinessApplications)
          .where(
            eq(
              organizationBusinessApplications.organizationId,
              r.organizationId
            )
          )
        const mine = current.find((c) => c.id === r.id)
        if (!mine || current.length !== 1 || !untouched(mine)) return false
        if (mine.pinnedVersionId !== r.pinnedVersionId) return false
        await tx
          .delete(organizationBusinessApplications)
          .where(eq(organizationBusinessApplications.id, r.id))
        await writePlatformAudit(tx, {
          adminId: admin.id,
          action: PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_BACKFILL_ROLLED_BACK,
          resource: Resource,
          resourceId: r.id,
          before: {
            organizationId: r.organizationId,
            applicationId: r.applicationId,
            pinnedVersionId: r.pinnedVersionId,
            source: "backfill",
          },
          ipAddress: ctx.ipAddress,
        })
        return true
      })
      if (done) removed += 1
    }
  }
  return ok({
    data: {
      dryRun: input.dryRun,
      removableOrganizationIds: removable.map((r) => r.organizationId),
      removed,
      keptModified: rows.length - removable.length,
    },
  })
}
