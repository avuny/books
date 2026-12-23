import {
  activeApplication,
  adoptApplicationType,
  and,
  asc,
  businessApplicationVersions,
  businessApplications,
  eq,
  isNull,
  lockOrganization as lockOrganizationRow,
  ne,
  organizationBusinessApplications,
  organizations,
  publishedVersion,
  type AssignmentRefusal,
  type DB,
  type PlatformAdmin,
} from "@avuny/db"
import {
  PLATFORM_AUDIT_ACTIONS,
  PlatformBusinessApplicationErrorCode as Code,
  type BaOrgAssignmentList,
  type BaOrgAssignmentSummary,
  type PlatformBaOrgAssignmentUpsert,
} from "@avuny/contracts/platform-admin"
import { BusinessApplicationAssignmentSourceSchema } from "@avuny/contracts/business-application"
import { fail, ok, type Result } from "@avuny/utils"
import { writePlatformAudit } from "../platform-auth/platform-auth.audit.js"
import type { RequestContext } from "../platform-auth/platform-auth.service.js"

/**
 * Organization assignments (#734, SPEC section 6.4). Platform admins assign
 * published Business Application versions to organizations; tenant admins cannot
 * (V1). Entitlements and RBAC are separate and never touched here.
 *
 * Every write runs in one transaction that first locks the organization row, so
 * two admins changing the same organization are serialized. Inside that lock the
 * service checks what SQL cannot express (the pinned version is `published`, and
 * an organization with active assignments keeps exactly one primary); the partial
 * unique index in the schema still guarantees "at most one primary" on its own.
 */

type R<T> = Result<T, Code>
const Resource = "organization-business-application"
type Row = typeof organizationBusinessApplications.$inferSelect
type Tx = Parameters<Parameters<DB["transaction"]>[0]>[0]

const toSummary = (
  r: Row,
  applicationKey: string,
  pinnedVersionNumber: number | null
): BaOrgAssignmentSummary => ({
  id: r.id,
  organizationId: r.organizationId,
  applicationId: r.applicationId,
  applicationKey,
  pinnedVersionId: r.pinnedVersionId,
  pinnedVersionNumber,
  previousPinnedVersionId: r.previousPinnedVersionId,
  status: r.status,
  isPrimary: r.isPrimary,
  // Report the stored origin instead of casting it to the two values the console used to know:
  // a row written by the configured default (#1551) is not an administrator's choice (#1568).
  source: BusinessApplicationAssignmentSourceSchema.parse(r.source),
  createdAt: r.createdAt.toISOString(),
  updatedAt: r.updatedAt.toISOString(),
})

const snapshotOf = (r: Row) => ({
  applicationId: r.applicationId,
  pinnedVersionId: r.pinnedVersionId,
  status: r.status,
  isPrimary: r.isPrimary,
})

/**
 * Locks the organization row through the shared helper in `@avuny/db` (#1526), so the admin path
 * and the creation path cannot drift on what "the organization exists" means.
 */
async function lockOrganization(tx: Tx, organizationId: string) {
  return (await lockOrganizationRow(tx, organizationId)) ? { id: organizationId } : null
}

/** The shared refusal reasons, in this file's error codes and messages. */
const refused = (reason: AssignmentRefusal) => {
  switch (reason) {
    case "APPLICATION_NOT_FOUND":
      return fail({ error: Code.APPLICATION_NOT_FOUND, msg: "Business Application not found" })
    case "APPLICATION_NOT_ASSIGNABLE":
      return fail({ error: Code.APPLICATION_NOT_ASSIGNABLE, msg: "Only an active application can be assigned" })
    case "VERSION_NOT_FOUND":
      return fail({ error: Code.VERSION_NOT_FOUND, msg: "Version not found" })
    case "VERSION_NOT_PUBLISHED":
    case "MODE_NOT_PUBLISHED":
    case "APPLICATION_NOT_PUBLISHED":
      return fail({ error: Code.VERSION_NOT_PUBLISHED, msg: "Only a published version can be assigned" })
    case "ORGANIZATION_NOT_FOUND":
      return fail({ error: Code.ORGANIZATION_NOT_FOUND, msg: "Organization not found" })
  }
}

const rowsOf = (tx: Tx | DB, organizationId: string) =>
  tx
    .select()
    .from(organizationBusinessApplications)
    .where(eq(organizationBusinessApplications.organizationId, organizationId))

const summarize = async (db: Tx | DB, r: Row) => {
  const [app] = await db
    .select({ key: businessApplications.key })
    .from(businessApplications)
    .where(eq(businessApplications.id, r.applicationId))
  const [ver] = await db
    .select({ n: businessApplicationVersions.versionNumber })
    .from(businessApplicationVersions)
    .where(eq(businessApplicationVersions.id, r.pinnedVersionId))
  return toSummary(r, app?.key ?? "", ver?.n ?? null)
}

/** Active and removed assignments of one organization, primary first. */
export async function listOrganizationAssignments(
  db: DB,
  organizationId: string
): Promise<R<BaOrgAssignmentList>> {
  const org = await db
    .select({ id: organizations.id })
    .from(organizations)
    .where(
      and(eq(organizations.id, organizationId), isNull(organizations.deletedAt))
    )
  if (!org[0])
    return fail({
      error: Code.ORGANIZATION_NOT_FOUND,
      msg: "Organization not found",
    })
  const rows = await rowsOf(db, organizationId).orderBy(
    asc(organizationBusinessApplications.createdAt)
  )
  const assignments = await Promise.all(rows.map((r) => summarize(db, r)))
  assignments.sort(
    (a, b) =>
      Number(b.isPrimary) - Number(a.isPrimary) ||
      Number(b.status === "active") - Number(a.status === "active")
  )
  return ok({ data: { assignments } })
}

/**
 * Assigns an application to an organization at a published version, or moves the
 * pin of an existing assignment (the old pin is kept as `previousPinnedVersionId`
 * so a rollback re-pins without guessing). The first active assignment becomes
 * primary; `makePrimary` moves the primary here.
 */
export async function setOrganizationAssignment(
  db: DB,
  admin: PlatformAdmin,
  organizationId: string,
  applicationId: string,
  input: PlatformBaOrgAssignmentUpsert,
  ctx: RequestContext
): Promise<R<{ assignment: BaOrgAssignmentSummary }>> {
  return db.transaction(async (tx) => {
    if (!(await lockOrganization(tx, organizationId)))
      return fail({
        error: Code.ORGANIZATION_NOT_FOUND,
        msg: "Organization not found",
      })
    const app = await activeApplication(tx, applicationId)
    if (!app.ok) return refused(app.reason)
    // The type constrains what an organisation may be given (#1772, owner's 18 Dec 2026 model). An
    // application of another type is refused rather than quietly allowed, because the admin screen
    // offers only the organisation's type and a refusal here is what keeps that promise true at the
    // API. Null on either side means "not classified yet" and is allowed: the type is a constraint on
    // a choice, not a gate on the product.
    const [typedOrg] = await tx
      .select({ appTypeId: organizations.appTypeId })
      .from(organizations)
      .where(eq(organizations.id, organizationId))
    if (
      typedOrg?.appTypeId &&
      app.value.appTypeId &&
      typedOrg.appTypeId !== app.value.appTypeId
    )
      return fail({
        error: Code.APPLICATION_TYPE_MISMATCH,
        msg: "The application belongs to another app type than the organisation",
      })
    const version = await publishedVersion(tx, applicationId, input.versionId)
    if (!version.ok) return refused(version.reason)

    const all = await rowsOf(tx, organizationId)
    const existing = all.find((r) => r.applicationId === applicationId)
    const activePrimary = all.find((r) => r.status === "active" && r.isPrimary)
    // The first active assignment is primary; an explicit request moves it here.
    const wantsPrimary =
      input.makePrimary === true ||
      (!activePrimary && !(existing?.isPrimary ?? false))
    if (
      wantsPrimary &&
      activePrimary &&
      activePrimary.applicationId !== applicationId
    )
      await tx
        .update(organizationBusinessApplications)
        .set({ isPrimary: false })
        .where(eq(organizationBusinessApplications.id, activePrimary.id))

    let saved: Row
    if (existing) {
      const [row] = await tx
        .update(organizationBusinessApplications)
        .set({
          pinnedVersionId: input.versionId,
          previousPinnedVersionId:
            existing.pinnedVersionId === input.versionId
              ? existing.previousPinnedVersionId
              : existing.pinnedVersionId,
          status: "active",
          isPrimary:
            wantsPrimary ||
            (existing.status === "active" && existing.isPrimary),
          assignedBy: admin.id,
        })
        .where(eq(organizationBusinessApplications.id, existing.id))
        .returning()
      saved = row!
    } else {
      const [row] = await tx
        .insert(organizationBusinessApplications)
        .values({
          organizationId,
          applicationId,
          pinnedVersionId: input.versionId,
          status: "active",
          isPrimary: wantsPrimary,
          source: "admin",
          assignedBy: admin.id,
        })
        .returning()
      saved = row!
    }
    // The type travels with the application here too (#2022). Creation, the assignment backfill,
    // the seed and this path are the ways an assignment is written without an admin choosing a
    // type, and an organisation holding an application with no type is the state the type-change
    // refusal exists to prevent. Only a null is filled, and only from an application that has a
    // type: when neither side is classified, null stays null and the comment above still describes
    // it correctly - this path fills from something, it never invents a classification.
    await adoptApplicationType(tx, organizationId, app.value.appTypeId)
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_SET,
      resource: Resource,
      resourceId: saved.id,
      before: existing
        ? { organizationId, ...snapshotOf(existing) }
        : undefined,
      after: { organizationId, ...snapshotOf(saved) },
      ipAddress: ctx.ipAddress,
    })
    return ok({ data: { assignment: await summarize(tx, saved) } })
  })
}

/** Moves the organization's primary to another active assignment. */
export async function setOrganizationPrimary(
  db: DB,
  admin: PlatformAdmin,
  organizationId: string,
  applicationId: string,
  ctx: RequestContext
): Promise<R<{ assignment: BaOrgAssignmentSummary }>> {
  return db.transaction(async (tx) => {
    if (!(await lockOrganization(tx, organizationId)))
      return fail({
        error: Code.ORGANIZATION_NOT_FOUND,
        msg: "Organization not found",
      })
    const all = await rowsOf(tx, organizationId)
    const target = all.find(
      (r) => r.applicationId === applicationId && r.status === "active"
    )
    if (!target)
      return fail({
        error: Code.ORG_ASSIGNMENT_NOT_FOUND,
        msg: "The organization has no active assignment for this application",
      })
    const before = all.find((r) => r.isPrimary && r.status === "active")
    let saved = target
    if (!target.isPrimary) {
      if (before)
        await tx
          .update(organizationBusinessApplications)
          .set({ isPrimary: false })
          .where(eq(organizationBusinessApplications.id, before.id))
      const [row] = await tx
        .update(organizationBusinessApplications)
        .set({ isPrimary: true, assignedBy: admin.id })
        .where(eq(organizationBusinessApplications.id, target.id))
        .returning()
      saved = row!
      await writePlatformAudit(tx, {
        adminId: admin.id,
        action: PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_PRIMARY_CHANGED,
        resource: Resource,
        resourceId: saved.id,
        before: {
          organizationId,
          primaryApplicationId: before?.applicationId ?? null,
        },
        after: { organizationId, primaryApplicationId: applicationId },
        ipAddress: ctx.ipAddress,
      })
    }
    return ok({ data: { assignment: await summarize(tx, saved) } })
  })
}

/**
 * Ends an assignment (history is kept, the row becomes `removed`). The primary
 * cannot be removed while other active assignments exist: choose a new primary
 * first. Removing the only active assignment leaves the organization with none.
 */
export async function removeOrganizationAssignment(
  db: DB,
  admin: PlatformAdmin,
  organizationId: string,
  applicationId: string,
  ctx: RequestContext
): Promise<R<{ assignment: BaOrgAssignmentSummary }>> {
  return db.transaction(async (tx) => {
    if (!(await lockOrganization(tx, organizationId)))
      return fail({
        error: Code.ORGANIZATION_NOT_FOUND,
        msg: "Organization not found",
      })
    const all = await rowsOf(tx, organizationId)
    const target = all.find(
      (r) => r.applicationId === applicationId && r.status === "active"
    )
    if (!target)
      return fail({
        error: Code.ORG_ASSIGNMENT_NOT_FOUND,
        msg: "The organization has no active assignment for this application",
      })
    const othersActive = all.some(
      (r) => r.id !== target.id && r.status === "active"
    )
    if (target.isPrimary && othersActive)
      return fail({
        error: Code.PRIMARY_REQUIRED,
        msg: "Choose another primary application before removing the primary",
      })
    const [row] = await tx
      .update(organizationBusinessApplications)
      .set({ status: "removed", isPrimary: false, assignedBy: admin.id })
      .where(
        and(
          eq(organizationBusinessApplications.id, target.id),
          ne(organizationBusinessApplications.status, "removed")
        )
      )
      .returning()
    // A retry or concurrent removal matches nothing: a domain error, not a 500.
    if (!row)
      return fail({
        error: Code.ORG_ASSIGNMENT_NOT_FOUND,
        msg: "The organization has no active assignment for this application",
      })
    await writePlatformAudit(tx, {
      adminId: admin.id,
      action: PLATFORM_AUDIT_ACTIONS.BA_ASSIGNMENT_REMOVED,
      resource: Resource,
      resourceId: target.id,
      before: { organizationId, ...snapshotOf(target) },
      after: { organizationId, ...snapshotOf(row) },
      ipAddress: ctx.ipAddress,
    })
    return ok({ data: { assignment: await summarize(tx, row) } })
  })
}
