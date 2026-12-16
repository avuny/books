import { and, eq, inArray, isNull } from "@avuny/db"
import {
  businessApplicationModes,
  businessApplicationVersionModes,
  businessApplicationVersions,
  businessApplications,
  organizationBusinessApplications,
  organizations,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformBusinessApplicationErrorCode as Code,
  type BaMigrateResult,
  type BaOrgAssignmentSummary,
  type BaRolloutPreview,
  type PlatformBaMigrate,
} from "@avuny/contracts/platform-admin"
import { BusinessApplicationAssignmentSourceSchema } from "@avuny/contracts/business-application"
import { fail, ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * Rollout of new published versions to organizations (#734, SPEC 6.4): preview
 * who would change, migrate pins explicitly (nothing moves when a version is
 * published), and roll one assignment back to its previous pin. Platform-admin
 * only. Organizations are changed one transaction each, under the same
 * organization row lock the assignment service uses, so a rollout never races a
 * manual pin change.
 */

type R<T> = Result<T, Code>
const Resource = "organization-business-application"

const modeKeysOf = async (db: DB, versionIds: string[]) => {
  const out = new Map<string, Set<string>>()
  if (versionIds.length === 0) return out
  const rows = await db
    .select({
      versionId: businessApplicationVersionModes.versionId,
      key: businessApplicationModes.key,
    })
    .from(businessApplicationVersionModes)
    .innerJoin(
      businessApplicationModes,
      eq(businessApplicationVersionModes.modeId, businessApplicationModes.id)
    )
    .where(inArray(businessApplicationVersionModes.versionId, versionIds))
  for (const r of rows) {
    if (!out.has(r.versionId)) out.set(r.versionId, new Set())
    out.get(r.versionId)!.add(r.key)
  }
  return out
}

async function loadTarget(db: DB, applicationId: string, versionId: string) {
  const [app] = await db
    .select({
      id: businessApplications.id,
      status: businessApplications.status,
    })
    .from(businessApplications)
    .where(eq(businessApplications.id, applicationId))
  if (!app)
    return fail({
      error: Code.APPLICATION_NOT_FOUND,
      msg: "Business Application not found",
    })
  const [version] = await db
    .select()
    .from(businessApplicationVersions)
    .where(eq(businessApplicationVersions.id, versionId))
  if (!version || version.applicationId !== applicationId)
    return fail({ error: Code.VERSION_NOT_FOUND, msg: "Version not found" })
  if (version.status !== "published")
    return fail({
      error: Code.VERSION_NOT_PUBLISHED,
      msg: "Only a published version can be rolled out",
    })
  return ok({ data: version })
}

/** Read-only: who would move to the target version, and what they would lose. */
export async function previewRollout(
  db: DB,
  applicationId: string,
  versionId: string
): Promise<R<BaRolloutPreview>> {
  const target = await loadTarget(db, applicationId, versionId)
  if (!target.success) return target
  const rows = await db
    .select({
      a: organizationBusinessApplications,
      orgCode: organizations.code,
      orgName: organizations.name,
      curNumber: businessApplicationVersions.versionNumber,
      curStatus: businessApplicationVersions.status,
    })
    .from(organizationBusinessApplications)
    .innerJoin(
      organizations,
      eq(organizationBusinessApplications.organizationId, organizations.id)
    )
    .innerJoin(
      businessApplicationVersions,
      eq(
        organizationBusinessApplications.pinnedVersionId,
        businessApplicationVersions.id
      )
    )
    .where(
      and(
        eq(organizationBusinessApplications.applicationId, applicationId),
        eq(organizationBusinessApplications.status, "active"),
        isNull(organizations.deletedAt)
      )
    )
  const moving = rows.filter((r) => r.a.pinnedVersionId !== versionId)
  const modeKeys = await modeKeysOf(db, [
    versionId,
    ...new Set(moving.map((r) => r.a.pinnedVersionId)),
  ])
  const targetKeys = modeKeys.get(versionId) ?? new Set<string>()
  return ok({
    data: {
      applicationId,
      targetVersionId: versionId,
      targetVersionNumber: target.data.versionNumber,
      alreadyOnTarget: rows.length - moving.length,
      affected: moving.map((r) => ({
        organizationId: r.a.organizationId,
        organizationCode: r.orgCode,
        organizationName: r.orgName,
        isPrimary: r.a.isPrimary,
        currentVersionId: r.a.pinnedVersionId,
        currentVersionNumber: r.curNumber,
        currentVersionStatus: r.curStatus,
        stale: r.curStatus === "retired",
        removedModeKeys: [...(modeKeys.get(r.a.pinnedVersionId) ?? [])]
          .filter((k) => !targetKeys.has(k))
          .sort(),
      })),
    },
  })
}

/**
 * Moves active assignments of the application to the target published version.
 * `dryRun` reports the same result without writing. The old pin is kept as the
 * previous pin so each organization can roll back.
 */
export async function migrateRollout(
  db: DB,
  admin: PlatformAdmin,
  applicationId: string,
  versionId: string,
  input: PlatformBaMigrate,
  ctx: RequestContext
): Promise<R<BaMigrateResult>> {
  const target = await loadTarget(db, applicationId, versionId)
  if (!target.success) return target
  const candidates = await db
    .select({ organizationId: organizationBusinessApplications.organizationId })
    .from(organizationBusinessApplications)
    .innerJoin(
      organizations,
      eq(organizationBusinessApplications.organizationId, organizations.id)
    )
    .where(
      and(
        eq(organizationBusinessApplications.applicationId, applicationId),
        eq(organizationBusinessApplications.status, "active"),
        isNull(organizations.deletedAt)
      )
    )
  const activeOrgIds = new Set(candidates.map((c) => c.organizationId))
  const wanted = input.organizationIds ?? [...activeOrgIds]
  const result: BaMigrateResult = {
    dryRun: input.dryRun,
    targetVersionId: versionId,
    migrated: [],
    skipped: [],
  }
  for (const organizationId of [...new Set(wanted)]) {
    if (!activeOrgIds.has(organizationId)) {
      result.skipped.push({
        organizationId,
        reason:
          "no active assignment for this application, or the organization is deleted",
      })
      continue
    }
    const outcome = await db.transaction(async (tx) => {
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
      if (!locked[0]) return { skip: "organization not found or deleted" }
      const [row] = await tx
        .select()
        .from(organizationBusinessApplications)
        .where(
          and(
            eq(organizationBusinessApplications.organizationId, organizationId),
            eq(organizationBusinessApplications.applicationId, applicationId)
          )
        )
      if (!row || row.status !== "active")
        return { skip: "no active assignment for this application" }
      if (row.pinnedVersionId === versionId)
        return { skip: "already on the target version" }
      // The target must still be published inside the lock.
      const [v] = await tx
        .select({ status: businessApplicationVersions.status })
        .from(businessApplicationVersions)
        .where(eq(businessApplicationVersions.id, versionId))
      if (v?.status !== "published")
        return { skip: "target version is no longer published" }
      if (!input.dryRun) {
        await tx
          .update(organizationBusinessApplications)
          .set({
            pinnedVersionId: versionId,
            previousPinnedVersionId: row.pinnedVersionId,
            assignedBy: admin.id,
          })
          .where(eq(organizationBusinessApplications.id, row.id))
        await writePlatformAudit(tx, {
          adminId: admin.id,
          action: PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_MIGRATED,
          resource: Resource,
          resourceId: row.id,
          before: { organizationId, pinnedVersionId: row.pinnedVersionId },
          after: { organizationId, pinnedVersionId: versionId },
          ipAddress: ctx.ipAddress,
        })
      }
      return { from: row.pinnedVersionId }
    })
    if ("skip" in outcome)
      result.skipped.push({ organizationId, reason: outcome.skip! })
    else
      result.migrated.push({
        organizationId,
        fromVersionId: outcome.from!,
        toVersionId: versionId,
      })
  }
  return ok({ data: result })
}

/**
 * Re-pins one assignment to its previous pin and swaps the two, so a second
 * rollback goes forward again. The previous version must still be published.
 */
export async function rollbackOrganizationPin(
  db: DB,
  admin: PlatformAdmin,
  organizationId: string,
  applicationId: string,
  ctx: RequestContext
): Promise<R<{ assignment: BaOrgAssignmentSummary }>> {
  return db.transaction(async (tx) => {
    const lockedOrg = await tx
      .select({ id: organizations.id })
      .from(organizations)
      .where(
        and(
          eq(organizations.id, organizationId),
          isNull(organizations.deletedAt)
        )
      )
      .for("update")
    if (!lockedOrg[0])
      return fail({
        error: Code.ORGANIZATION_NOT_FOUND,
        msg: "Organization not found",
      })
    const [row] = await tx
      .select()
      .from(organizationBusinessApplications)
      .where(
        and(
          eq(organizationBusinessApplications.organizationId, organizationId),
          eq(organizationBusinessApplications.applicationId, applicationId),
          eq(organizationBusinessApplications.status, "active")
        )
      )
    if (!row)
      return fail({
        error: Code.ORG_ASSIGNMENT_NOT_FOUND,
        msg: "The organization has no active assignment for this application",
      })
    if (!row.previousPinnedVersionId)
      return fail({
        error: Code.NO_PREVIOUS_PIN,
        msg: "The assignment has no previous version to roll back to",
      })
    const [prev] = await tx
      .select()
      .from(businessApplicationVersions)
      .where(eq(businessApplicationVersions.id, row.previousPinnedVersionId))
    if (!prev || prev.status !== "published")
      return fail({
        error: Code.VERSION_NOT_PUBLISHED,
        msg: "The previous version is no longer published",
      })
    const [saved] = await tx
      .update(organizationBusinessApplications)
      .set({
        pinnedVersionId: prev.id,
        previousPinnedVersionId: row.pinnedVersionId,
        assignedBy: admin.id,
      })
      .where(eq(organizationBusinessApplications.id, row.id))
      .returning()
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_ROLLED_BACK,
      resource: Resource,
      resourceId: row.id,
      before: { organizationId, pinnedVersionId: row.pinnedVersionId },
      after: { organizationId, pinnedVersionId: prev.id },
      ipAddress: ctx.ipAddress,
    })
    const [app] = await tx
      .select({ key: businessApplications.key })
      .from(businessApplications)
      .where(eq(businessApplications.id, applicationId))
    const s = saved!
    return ok({
      data: {
        assignment: {
          id: s.id,
          organizationId: s.organizationId,
          applicationId: s.applicationId,
          applicationKey: app?.key ?? "",
          pinnedVersionId: s.pinnedVersionId,
          pinnedVersionNumber: prev.versionNumber,
          previousPinnedVersionId: s.previousPinnedVersionId,
          status: s.status,
          isPrimary: s.isPrimary,
          source: BusinessApplicationAssignmentSourceSchema.parse(s.source),
          createdAt: s.createdAt.toISOString(),
          updatedAt: s.updatedAt.toISOString(),
        },
      },
    })
  })
}
