import { and, eq, inArray } from "drizzle-orm"
import {
  businessApplicationModes,
  businessApplicationVersionModes,
  businessApplicationVersions,
  businessApplications,
  organizationBusinessApplications,
  type DB,
} from "@avuny/db"
import {
  resolveOrganizationModeCatalog,
  retiredModeIds,
  type OrganizationModeCatalogEntry,
  type OrganizationModeCatalogMode,
} from "@avuny/contracts"

/**
 * Reads one organization's active Business Application assignments and resolves them into the
 * organization mode catalog (#1192) through the one shared resolver in
 * `@avuny/contracts/navigation`.
 *
 * Two paths use it and neither keeps its own copy of the ordering: the navigation service (which
 * modes the workspace offers, and in what order) and the role service (which mode ids a role
 * statement may name). The resolver itself is pure; all I/O is here.
 *
 * `removed` assignments are excluded, so unassigning an application takes its modes away on the
 * next request.
 *
 * An organization with no active assignment resolves to an empty catalog, and that is a real answer
 * rather than a failure. A read that fails rejects, so callers can tell the two apart; the role
 * service treats an empty catalog as "no mode id is nameable" and a rejection as a fallback case. A mode's stable key lives on `business_application_modes`, not on the per-version
 * row, so the join is what turns a version row into a mode id a permission statement can name.
 */
/** The offered modes, and the retired ids that must stay nameable but must not be offered. */
export interface OrganizationModeCatalog {
  entries: readonly OrganizationModeCatalogEntry[]
  retiredModeIds: readonly string[]
}

export interface OrganizationModeCatalogSource {
  catalog(orgId: string): Promise<OrganizationModeCatalog>
}

/** No assignment data available (tests, local): callers decide what an empty catalog means. */
export const emptyOrganizationModeCatalogSource: OrganizationModeCatalogSource = {
  catalog: async () => ({ entries: [], retiredModeIds: [] }),
}

export function createOrganizationModeCatalogSource({
  db,
}: {
  db: DB
}): OrganizationModeCatalogSource {
  return {
    async catalog(orgId) {
      const assignments = await db
        .select({
          applicationKey: businessApplications.key,
          applicationLabelEn: businessApplications.labelEn,
          applicationLabelAr: businessApplications.labelAr,
          versionId: organizationBusinessApplications.pinnedVersionId,
          versionNumber: businessApplicationVersions.versionNumber,
          isPrimary: organizationBusinessApplications.isPrimary,
        })
        .from(organizationBusinessApplications)
        .innerJoin(
          businessApplications,
          eq(businessApplications.id, organizationBusinessApplications.applicationId)
        )
        .innerJoin(
          businessApplicationVersions,
          eq(
            businessApplicationVersions.id,
            organizationBusinessApplications.pinnedVersionId
          )
        )
        .where(
          and(
            eq(organizationBusinessApplications.organizationId, orgId),
            eq(organizationBusinessApplications.status, "active"),
            eq(businessApplications.status, "active")
          )
        )
      if (assignments.length === 0) return { entries: [], retiredModeIds: [] }

      const modeRows = await db
        .select({
          versionId: businessApplicationVersionModes.versionId,
          modeId: businessApplicationModes.key,
          status: businessApplicationModes.status,
          labelEn: businessApplicationVersionModes.labelEn,
          labelAr: businessApplicationVersionModes.labelAr,
          labelTranslations:
            businessApplicationVersionModes.labelTranslations,
          isDefault: businessApplicationVersionModes.isDefault,
          sortOrder: businessApplicationVersionModes.sortOrder,
        })
        .from(businessApplicationVersionModes)
        .innerJoin(
          businessApplicationModes,
          eq(businessApplicationModes.id, businessApplicationVersionModes.modeId)
        )
        .where(
          inArray(
            businessApplicationVersionModes.versionId,
            assignments.map((a) => a.versionId)
          )
        )

      const applications = assignments.map((assignment) => ({
          applicationKey: assignment.applicationKey,
          labelEn: assignment.applicationLabelEn,
          labelAr: assignment.applicationLabelAr,
          versionId: assignment.versionId,
          versionNumber: assignment.versionNumber,
          isPrimary: assignment.isPrimary,
          modes: modeRows
            .filter((row) => row.versionId === assignment.versionId)
            .map(
              (row): OrganizationModeCatalogMode => ({
                modeId: row.modeId,
                labelEn: row.labelEn,
                // Map first, legacy fallback through the switch (#2073).
                labelAr: row.labelTranslations?.ar ?? row.labelAr,
                isDefault: row.isDefault,
                sortOrder: row.sortOrder,
                status: row.status === "retired" ? "retired" : "active",
              })
            ),
        }))

      return {
        entries: resolveOrganizationModeCatalog(applications),
        retiredModeIds: retiredModeIds(applications),
      }
    },
  }
}
