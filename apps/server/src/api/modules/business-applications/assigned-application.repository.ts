import { and, asc, eq } from "drizzle-orm"
import {
  businessApplicationModes,
  businessApplicationVersionModuleAssignments,
  businessApplicationVersionModes,
  businessApplicationVersionSections,
  businessApplicationVersions,
  businessApplications,
  organizationBusinessApplications,
  type DB,
} from "@avuny/db"
import {
  BusinessApplicationAssignmentSourceSchema,
  type BusinessApplicationAssignmentSource,
  type BusinessApplicationMode,
  type BusinessApplicationSection,
} from "@avuny/contracts/business-application"

/**
 * The tenant side of the assignment (#1269): what an organization is actually running.
 *
 * "Assigned" here means exactly what `organization-assignment.service.ts` means on the platform
 * side - `status = 'active' AND is_primary` - so a tenant screen and the platform editor can never
 * disagree about which row counts. There is no second definition and no fallback to a non-primary
 * row: an organization with no active primary assignment has no application, and says so.
 *
 * The pin is verified on read the way the workspace repository verifies it (#625 criterion 2):
 * the application must be active and the pinned version published, and a retired mode identity
 * is never listed. A draft or retired pin left by data corruption reads as not assigned rather
 * than serving a composition no workspace would offer.
 */
export interface AssignedApplicationRow {
  applicationId: string
  applicationKey: string
  applicationNameEn: string
  applicationNameAr: string
  applicationLabelTranslations: Record<string, string>
  versionId: string
  versionNumber: number
  assignedAt: Date
  source: BusinessApplicationAssignmentSource
}

export function createAssignedApplicationRepository({ db }: { db: DB }) {
  return {
    async findActivePrimary(
      orgId: string
    ): Promise<AssignedApplicationRow | null> {
      const [row] = await db
        .select({
          applicationId: businessApplications.id,
          applicationKey: businessApplications.key,
          applicationNameEn: businessApplications.labelEn,
          applicationNameAr: businessApplications.labelAr,
          applicationLabelTranslations:
            businessApplications.labelTranslations,
          versionId: businessApplicationVersions.id,
          versionNumber: businessApplicationVersions.versionNumber,
          assignedAt: organizationBusinessApplications.createdAt,
          source: organizationBusinessApplications.source,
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
            eq(organizationBusinessApplications.isPrimary, true),
            eq(organizationBusinessApplications.status, "active"),
            eq(businessApplications.status, "active"),
            eq(businessApplicationVersions.status, "published")
          )
        )
        .limit(1)
      if (!row) return null
      return {
        ...row,
        // Map first, legacy column as fallback through the switch (#2073).
        applicationNameAr:
          row.applicationLabelTranslations?.ar ?? row.applicationNameAr,
        applicationLabelTranslations: row.applicationLabelTranslations ?? {},
        versionNumber: row.versionNumber ?? 0,
        // Report the stored origin rather than collapsing it to `admin`: a row created by the
        // configured default (#1551) is not an administrator's choice, and a tenant screen that
        // said so would be stating a false provenance. The parse is a guard, not a branch - the
        // column's check constraint holds the same three values - so a value this contract cannot
        // name fails here instead of being reported as something it is not.
        source: BusinessApplicationAssignmentSourceSchema.parse(row.source),
      }
    },

    /**
     * The pinned version's composition, walked the way `general-business.seed.ts` walks it when it
     * compares a stored composition to the derived one: modes, then the sections inside a mode,
     * then the module keys a section assigns.
     */
    async composition(versionId: string): Promise<BusinessApplicationMode[]> {
      const versionModes = await db
        .select({
          id: businessApplicationVersionModes.id,
          key: businessApplicationModes.key,
          labelEn: businessApplicationVersionModes.labelEn,
          labelAr: businessApplicationVersionModes.labelAr,
          labelTranslations:
            businessApplicationVersionModes.labelTranslations,
          icon: businessApplicationVersionModes.icon,
          sortOrder: businessApplicationVersionModes.sortOrder,
        })
        .from(businessApplicationVersionModes)
        .innerJoin(
          businessApplicationModes,
          eq(businessApplicationModes.id, businessApplicationVersionModes.modeId)
        )
        .where(
          and(
            eq(businessApplicationVersionModes.versionId, versionId),
            eq(businessApplicationModes.status, "active")
          )
        )
        .orderBy(asc(businessApplicationVersionModes.sortOrder))

      const modes: BusinessApplicationMode[] = []
      for (const versionMode of versionModes) {
        const versionSections = await db
          .select()
          .from(businessApplicationVersionSections)
          .where(
            eq(businessApplicationVersionSections.versionModeId, versionMode.id)
          )
          .orderBy(asc(businessApplicationVersionSections.sortOrder))
        const sections: BusinessApplicationSection[] = []
        for (const section of versionSections) {
          const assignments = await db
            .select({
              moduleKey: businessApplicationVersionModuleAssignments.moduleKey,
            })
            .from(businessApplicationVersionModuleAssignments)
            .where(
              eq(
                businessApplicationVersionModuleAssignments.versionSectionId,
                section.id
              )
            )
            .orderBy(
              asc(businessApplicationVersionModuleAssignments.sortOrder)
            )
          sections.push({
            key: section.key,
            labelEn: section.labelEn,
            // Map first, legacy column as fallback through the switch (#2073).
            labelAr: section.labelTranslations?.ar ?? section.labelAr,
            labelTranslations: section.labelTranslations ?? {},
            icon: section.icon,
            sortOrder: section.sortOrder,
            moduleKeys: assignments.map((a) => a.moduleKey),
          })
        }
        modes.push({
          key: versionMode.key,
          labelEn: versionMode.labelEn,
          labelAr: versionMode.labelTranslations?.ar ?? versionMode.labelAr,
          labelTranslations: versionMode.labelTranslations ?? {},
          icon: versionMode.icon,
          sortOrder: versionMode.sortOrder,
          sections,
        })
      }
      return modes
    },
  }
}

export type AssignedApplicationRepository = ReturnType<
  typeof createAssignedApplicationRepository
>
