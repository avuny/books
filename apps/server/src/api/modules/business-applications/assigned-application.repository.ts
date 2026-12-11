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
import type {
  BusinessApplicationMode,
  BusinessApplicationSection,
} from "@avuny/contracts/business-application"

/**
 * The tenant side of the assignment (#1269): what an organization is actually running.
 *
 * "Assigned" here means exactly what `organization-assignment.service.ts` means on the platform
 * side - `status = 'active' AND is_primary` - so a tenant screen and the platform editor can never
 * disagree about which row counts. There is no second definition and no fallback to a non-primary
 * row: an organization with no active primary assignment has no application, and says so.
 */
export interface AssignedApplicationRow {
  applicationId: string
  applicationKey: string
  applicationName: string
  versionId: string
  versionNumber: number
  assignedAt: Date
  source: "admin" | "backfill"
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
          applicationName: businessApplications.labelEn,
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
            eq(organizationBusinessApplications.status, "active")
          )
        )
        .limit(1)
      if (!row) return null
      return {
        ...row,
        versionNumber: row.versionNumber ?? 0,
        source: row.source === "backfill" ? "backfill" : "admin",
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
          icon: businessApplicationVersionModes.icon,
          sortOrder: businessApplicationVersionModes.sortOrder,
        })
        .from(businessApplicationVersionModes)
        .innerJoin(
          businessApplicationModes,
          eq(businessApplicationModes.id, businessApplicationVersionModes.modeId)
        )
        .where(eq(businessApplicationVersionModes.versionId, versionId))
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
            labelAr: section.labelAr,
            icon: section.icon,
            sortOrder: section.sortOrder,
            moduleKeys: assignments.map((a) => a.moduleKey),
          })
        }
        modes.push({
          key: versionMode.key,
          labelEn: versionMode.labelEn,
          labelAr: versionMode.labelAr,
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
