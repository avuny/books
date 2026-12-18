import { and, desc, eq, isNull } from "drizzle-orm"

import type { Tx } from "./client.js"
import {
  businessApplicationModes,
  businessApplicationVersionModes,
  businessApplicationVersions,
  businessApplications,
  organizationBusinessApplications,
  organizations,
} from "./schema/index.js"

/**
 * The one place that decides whether a business application may be assigned to an organization,
 * and the one place that writes a *first* assignment (#1526).
 *
 * The platform-admin path (`apps/platform-server`, `setOrganizationAssignment`) and the
 * organization-creation path (`apps/server`) live in different applications and cannot import each
 * other, so the rule lives here beside the schema both already depend on. The admin path adds its
 * `PlatformAdmin`, its `RequestContext` and its platform audit row on top; the creation path has
 * none of those and must not be given them, so nothing here requires them.
 */

/** The transaction type both callers already pass around. */
export type AssignmentTx = Tx

/**
 * Why a write was refused, in terms the schema can state. Each caller maps these to its own error
 * codes; the reasons are deliberately not HTTP codes or contract strings, so this module stays
 * usable from a request handler, a seed and a test alike.
 */
export type AssignmentRefusal =
  | "ORGANIZATION_NOT_FOUND"
  | "APPLICATION_NOT_FOUND"
  | "APPLICATION_NOT_ASSIGNABLE"
  | "VERSION_NOT_FOUND"
  | "VERSION_NOT_PUBLISHED"
  | "MODE_NOT_PUBLISHED"
  | "APPLICATION_NOT_PUBLISHED"

export type AssignmentStep<T> =
  | { ok: true; value: T }
  | { ok: false; reason: AssignmentRefusal }

type ApplicationRow = typeof businessApplications.$inferSelect
type VersionRow = typeof businessApplicationVersions.$inferSelect

/**
 * Locks the organization row for the rest of the transaction, so two callers changing the same
 * organization serialize. False when it does not exist or is deleted.
 */
export async function lockOrganization(
  tx: AssignmentTx,
  organizationId: string
): Promise<boolean> {
  const rows = await tx
    .select({ id: organizations.id })
    .from(organizations)
    .where(
      and(eq(organizations.id, organizationId), isNull(organizations.deletedAt))
    )
    .for("update")
  return rows.length > 0
}

/** The application, refused when it is not active. */
export async function activeApplication(
  tx: AssignmentTx,
  applicationId: string
): Promise<AssignmentStep<ApplicationRow>> {
  const [app] = await tx
    .select()
    .from(businessApplications)
    .where(eq(businessApplications.id, applicationId))
  if (!app) return { ok: false, reason: "APPLICATION_NOT_FOUND" }
  if (app.status !== "active")
    return { ok: false, reason: "APPLICATION_NOT_ASSIGNABLE" }
  return { ok: true, value: app }
}

/** The version, refused when it is not this application's or not published. */
export async function publishedVersion(
  tx: AssignmentTx,
  applicationId: string,
  versionId: string
): Promise<AssignmentStep<VersionRow>> {
  const [version] = await tx
    .select()
    .from(businessApplicationVersions)
    .where(eq(businessApplicationVersions.id, versionId))
  if (!version || version.applicationId !== applicationId)
    return { ok: false, reason: "VERSION_NOT_FOUND" }
  if (version.status !== "published")
    return { ok: false, reason: "VERSION_NOT_PUBLISHED" }
  return { ok: true, value: version }
}

/**
 * The application and published version that carry a given app mode, newest version first.
 *
 * This is what turns the configured default mode into something assignable (#1089's third
 * Done-when clause): the mode is what the product names, the application and version are what the
 * assignment table stores.
 */
export async function publishedApplicationForMode(
  tx: AssignmentTx,
  modeKey: string
): Promise<AssignmentStep<{ applicationId: string; versionId: string }>> {
  // The configured default is a mode *key* (the contract's ModeId), while a version carries the
  // mode's row id, so the join goes through `business_application_modes` and matches on `key`.
  const [row] = await tx
    .select({
      applicationId: businessApplications.id,
      versionId: businessApplicationVersions.id,
    })
    .from(businessApplicationVersionModes)
    .innerJoin(
      businessApplicationModes,
      eq(businessApplicationModes.id, businessApplicationVersionModes.modeId)
    )
    .innerJoin(
      businessApplicationVersions,
      eq(
        businessApplicationVersions.id,
        businessApplicationVersionModes.versionId
      )
    )
    .innerJoin(
      businessApplications,
      eq(businessApplications.id, businessApplicationVersions.applicationId)
    )
    .where(
      and(
        eq(businessApplicationModes.key, modeKey),
        eq(businessApplicationVersions.status, "published"),
        eq(businessApplications.status, "active")
      )
    )
    .orderBy(desc(businessApplicationVersions.versionNumber))
    .limit(1)
  if (!row) return { ok: false, reason: "MODE_NOT_PUBLISHED" }
  return { ok: true, value: row }
}

/**
 * The row and published version a given key names, newest version first.
 *
 * The sibling of `publishedApplicationForMode`, for the shipped default (#1785): the default names
 * an app type rather than a mode, so the creation path resolves that type's own published version
 * instead of looking for a mode string. The row lives in `business_applications`, which the owner's
 * model of 18 December names the **app type** - one concept, not two (#1772). A key that is not
 * published, or whose row is not active, is refused the same way: creation skips the assignment
 * rather than failing.
 */
export async function publishedApplicationForKey(
  tx: AssignmentTx,
  applicationKey: string
): Promise<AssignmentStep<{ applicationId: string; versionId: string }>> {
  const [row] = await tx
    .select({
      applicationId: businessApplications.id,
      versionId: businessApplicationVersions.id,
    })
    .from(businessApplications)
    .innerJoin(
      businessApplicationVersions,
      eq(businessApplicationVersions.applicationId, businessApplications.id)
    )
    .where(
      and(
        eq(businessApplications.key, applicationKey),
        eq(businessApplications.status, "active"),
        eq(businessApplicationVersions.status, "published")
      )
    )
    .orderBy(desc(businessApplicationVersions.versionNumber))
    .limit(1)
  if (!row) return { ok: false, reason: "APPLICATION_NOT_PUBLISHED" }
  return { ok: true, value: row }
}

/**
 * Assigns the application to the organization as its first, primary assignment.
 *
 * `assignedBy` stays null: no platform admin made this decision, the configured default did, and
 * `source` records that so the row is never mistaken for an admin write or for a backfill row.
 * The caller must already hold the organization lock, so a second caller cannot interleave.
 */
export async function assignFirstOrganizationApplication(
  tx: AssignmentTx,
  input: { organizationId: string; applicationId: string; versionId: string }
): Promise<{ id: string }> {
  // Idempotent on (organization, application) (#1785): a second creation pass, or a backfill that
  // got there first, finds the row and leaves it alone rather than failing on the unique index or
  // writing a second assignment. The caller holds the organization lock, so this read cannot race.
  const [existing] = await tx
    .select({ id: organizationBusinessApplications.id })
    .from(organizationBusinessApplications)
    .where(
      and(
        eq(organizationBusinessApplications.organizationId, input.organizationId),
        eq(organizationBusinessApplications.applicationId, input.applicationId)
      )
    )
  if (existing) return existing
  const [row] = await tx
    .insert(organizationBusinessApplications)
    .values({
      organizationId: input.organizationId,
      applicationId: input.applicationId,
      pinnedVersionId: input.versionId,
      status: "active",
      isPrimary: true,
      source: "creation",
      assignedBy: null,
    })
    .returning({ id: organizationBusinessApplications.id })
  return row!
}
