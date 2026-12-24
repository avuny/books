import { and, eq, inArray } from "drizzle-orm"
import {
  appCatalogSnapshots,
  businessApplicationModes,
  businessApplicationVersionModuleAssignments,
  businessApplicationVersionModes,
  businessApplicationVersionSections,
  businessApplicationVersionWidgetAssignments,
  businessApplicationVersions,
  businessApplications,
  organizationBusinessApplications,
  type DB,
} from "@avuny/db"
import type {
  AssignmentRow,
  ModeRow,
  ModuleRow,
  SectionRow,
  WidgetRow,
} from "./workspace.assemble.js"

/**
 * Reads one organization's active Business Application assignments and the published version each
 * one is pinned to (Business Applications P5, #736). Reads only: the workspace response is derived,
 * never stored.
 *
 * `removed` assignments are excluded, so unassigning an application takes its modes away on the next
 * request. `isPrimary` comes from the assignment row, which the database keeps unique per
 * organization through a partial index, so the fallback mode has exactly one source of truth.
 */
export function createWorkspaceRepository({ db }: { db: DB }) {
  async function listAssignments(orgId: string): Promise<AssignmentRow[]> {
    return db
      .select({
        applicationKey: businessApplications.key,
        applicationLabelEn: businessApplications.labelEn,
        applicationLabelAr: businessApplications.labelAr,
        applicationIcon: businessApplications.icon,
        versionId: organizationBusinessApplications.pinnedVersionId,
        versionNumber: businessApplicationVersions.versionNumber,
        catalogSnapshotVersion: appCatalogSnapshots.version,
        isPrimary: organizationBusinessApplications.isPrimary,
      })
      .from(organizationBusinessApplications)
      .innerJoin(
        businessApplications,
        eq(businessApplications.id, organizationBusinessApplications.applicationId)
      )
      // The pin is written against a published version; verify it on read too, so a draft or
      // retired version pinned by data corruption serves nothing rather than a workspace.
      .innerJoin(
        businessApplicationVersions,
        eq(businessApplicationVersions.id, organizationBusinessApplications.pinnedVersionId)
      )
      .leftJoin(
        appCatalogSnapshots,
        eq(appCatalogSnapshots.id, businessApplicationVersions.catalogSnapshotId)
      )
      .where(
        and(
          eq(organizationBusinessApplications.organizationId, orgId),
          eq(organizationBusinessApplications.status, "active"),
          eq(businessApplications.status, "active"),
          eq(businessApplicationVersions.status, "published")
        )
      )
  }

  async function listModes(versionIds: string[]): Promise<ModeRow[]> {
    if (versionIds.length === 0) return []
    const rows = await db
      .select({
        id: businessApplicationVersionModes.id,
        versionId: businessApplicationVersionModes.versionId,
        // The stable mode key, not the row id: access:mode grants, the role editor and the
        // organization mode catalog all name modes by key, so the workspace must too.
        modeId: businessApplicationModes.key,
        labelEn: businessApplicationVersionModes.labelEn,
        labelAr: businessApplicationVersionModes.labelAr,
        labelTranslations:
          businessApplicationVersionModes.labelTranslations,
        icon: businessApplicationVersionModes.icon,
        layout: businessApplicationVersionModes.layout,
        isDefault: businessApplicationVersionModes.isDefault,
        sortOrder: businessApplicationVersionModes.sortOrder,
      })
      .from(businessApplicationVersionModes)
      .innerJoin(
        businessApplicationModes,
        eq(businessApplicationModes.id, businessApplicationVersionModes.modeId)
      )
      .where(
        and(
          inArray(businessApplicationVersionModes.versionId, versionIds),
          // A retired mode identity is never offered again, whatever a pinned version composes.
          eq(businessApplicationModes.status, "active")
        )
      )
    // Map first, legacy column as fallback through the switch (#2073).
    return rows.map(({ labelTranslations, ...row }) => ({
      ...row,
      labelAr: labelTranslations?.ar ?? row.labelAr,
    }))
  }

  async function listSections(versionModeIds: string[]): Promise<SectionRow[]> {
    if (versionModeIds.length === 0) return []
    const rows = await db
      .select({
        id: businessApplicationVersionSections.id,
        versionModeId: businessApplicationVersionSections.versionModeId,
        key: businessApplicationVersionSections.key,
        labelEn: businessApplicationVersionSections.labelEn,
        labelAr: businessApplicationVersionSections.labelAr,
        labelTranslations:
          businessApplicationVersionSections.labelTranslations,
        icon: businessApplicationVersionSections.icon,
        sortOrder: businessApplicationVersionSections.sortOrder,
      })
      .from(businessApplicationVersionSections)
      .where(inArray(businessApplicationVersionSections.versionModeId, versionModeIds))
    return rows.map(({ labelTranslations, ...row }) => ({
      ...row,
      labelAr: labelTranslations?.ar ?? row.labelAr,
    }))
  }

  async function listModules(versionSectionIds: string[]): Promise<ModuleRow[]> {
    if (versionSectionIds.length === 0) return []
    return db
      .select({
        versionSectionId: businessApplicationVersionModuleAssignments.versionSectionId,
        moduleKey: businessApplicationVersionModuleAssignments.moduleKey,
        sortOrder: businessApplicationVersionModuleAssignments.sortOrder,
      })
      .from(businessApplicationVersionModuleAssignments)
      .where(
        inArray(
          businessApplicationVersionModuleAssignments.versionSectionId,
          versionSectionIds
        )
      )
  }

  async function listWidgets(versionModeIds: string[]): Promise<WidgetRow[]> {
    if (versionModeIds.length === 0) return []
    return db
      .select({
        versionModeId: businessApplicationVersionWidgetAssignments.versionModeId,
        widgetKey: businessApplicationVersionWidgetAssignments.widgetKey,
        size: businessApplicationVersionWidgetAssignments.size,
        sortOrder: businessApplicationVersionWidgetAssignments.sortOrder,
      })
      .from(businessApplicationVersionWidgetAssignments)
      .where(
        inArray(
          businessApplicationVersionWidgetAssignments.versionModeId,
          versionModeIds
        )
      )
  }

  /**
   * Everything the assembler needs for one organization, in five reads rather than a join per mode:
   * the row counts are small (a handful of applications, a dozen modes) and this keeps the shape the
   * assembler tests use.
   */
  async function loadWorkspaceRows(orgId: string): Promise<{
    assignments: AssignmentRow[]
    modes: ModeRow[]
    sections: SectionRow[]
    modules: ModuleRow[]
    widgets: WidgetRow[]
  }> {
    const assignments = await listAssignments(orgId)
    const modes = await listModes(assignments.map((a) => a.versionId))
    const modeIds = modes.map((m) => m.id)
    const sections = await listSections(modeIds)
    const modules = await listModules(sections.map((s) => s.id))
    const widgets = await listWidgets(modeIds)
    return { assignments, modes, sections, modules, widgets }
  }

  return { listAssignments, listModes, listSections, listModules, listWidgets, loadWorkspaceRows }
}

export type WorkspaceRepository = ReturnType<typeof createWorkspaceRepository>
