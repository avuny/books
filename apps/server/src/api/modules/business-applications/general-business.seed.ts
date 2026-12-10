import { asc, eq } from "drizzle-orm"
import { APP_MODULE_KEY_BY_DESTINATION } from "@avuny/contracts/app-catalog"
import { APP_MODES } from "@avuny/contracts/modes"
import {
  BA_GENERAL_BUSINESS_KEY,
  type BaModeLayout,
} from "@avuny/contracts/platform-admin"
import {
  appCatalogSnapshots,
  businessApplicationModes,
  businessApplicationVersionModuleAssignments,
  businessApplicationVersionModules,
  businessApplicationVersionModes,
  businessApplicationVersionSections,
  businessApplicationVersions,
  businessApplications,
  type DB,
  type Tx,
} from "@avuny/db"

/** One sidebar section of the seeded composition, with its modules in order. */
export interface GeneralBusinessSection {
  key: string
  labelEn: string
  labelAr: string
  icon: string
  sortOrder: number
  moduleKeys: readonly string[]
}

/** One app mode of the seeded composition, with its sections in order. */
export interface GeneralBusinessMode {
  key: string
  labelEn: string
  labelAr: string
  icon: string
  sortOrder: number
  layout: BaModeLayout
  isDefault: boolean
  sections: readonly GeneralBusinessSection[]
}

export interface GeneralBusinessSeedSummary {
  /**
   * `created` on the run that wrote version 1.
   * `unchanged` when the stored composition already equals the derived one.
   * `skipped` when the application exists with different content (an admin
   * edited it, or a catalog change moved the derivation): the seed never
   * overwrites admin-owned data, and a catalog change becomes a new version
   * rather than a silent edit (BA-D3, BA-D11, SPEC 5.3 rule 5).
   */
  status: "created" | "unchanged" | "skipped"
  applicationId: string | null
  versionId: string | null
  versionNumber: number | null
  catalogSnapshotId: string | null
  modes: number
  sections: number
  modules: number
  reason?: string
}

/**
 * The composition General Business version 1 means, derived from the code-owned
 * catalog instead of a hand-typed list: every `ga` mode whose web surface is
 * ready, its sections in registry order, and the ready web destination in each
 * section as the assigned module (BA-D7). A destination that is not ready for
 * web, or a mode that is not `ga`, is not part of the default composition; the
 * catalog and the resolver still decide availability at read time.
 */
export function deriveGeneralBusinessComposition(): GeneralBusinessMode[] {
  const modes = [...APP_MODES]
    .filter((mode) => mode.status === "ga" && mode.ready.web)
    .sort((a, b) => a.order - b.order)

  return modes.map((mode, modeIndex) => {
    const sections = mode.sections.flatMap((section, sectionIndex) => {
      const destinations = mode.destinations.filter(
        (destination) =>
          destination.section === section.id && destination.ready.web
      )
      // The catalog key is not the destination id (`inventory.items` ships as
      // `general.items`); the catalog owns that mapping, so join through it and
      // drop a destination the catalog does not ship.
      const moduleKeys = destinations
        .map((destination) => APP_MODULE_KEY_BY_DESTINATION[destination.id])
        .filter((key): key is string => Boolean(key))
      if (!moduleKeys.length) return []
      return [
        {
          key: section.id,
          labelEn: section.label.en,
          labelAr: section.label.ar,
          icon: destinations[0]!.icon,
          sortOrder: sectionIndex + 1,
          moduleKeys,
        },
      ]
    })

    return {
      key: mode.id,
      labelEn: mode.label.en,
      labelAr: mode.label.ar,
      icon: mode.icon,
      sortOrder: mode.order,
      layout: mode.layout,
      isDefault: modeIndex === 0,
      sections,
    }
  })
}

const countSections = (composition: readonly GeneralBusinessMode[]) =>
  composition.reduce((total, mode) => total + mode.sections.length, 0)

const countModules = (composition: readonly GeneralBusinessMode[]) =>
  composition.reduce(
    (total, mode) =>
      total +
      mode.sections.reduce(
        (inner, section) => inner + section.moduleKeys.length,
        0
      ),
    0
  )

const emptySummary = (
  status: GeneralBusinessSeedSummary["status"],
  reason: string
): GeneralBusinessSeedSummary => ({
  status,
  applicationId: null,
  versionId: null,
  versionNumber: null,
  catalogSnapshotId: null,
  modes: 0,
  sections: 0,
  modules: 0,
  reason,
})

/** The composition as stored on the application's newest published version. */
async function storedComposition(tx: Tx, applicationId: string) {
  const [version] = await tx
    .select()
    .from(businessApplicationVersions)
    .where(eq(businessApplicationVersions.applicationId, applicationId))
    .orderBy(asc(businessApplicationVersions.versionNumber))
    .limit(1)

  const published = (
    await tx
      .select()
      .from(businessApplicationVersions)
      .where(eq(businessApplicationVersions.applicationId, applicationId))
  )
    .filter((row) => row.status === "published")
    .sort((a, b) => (b.versionNumber ?? 0) - (a.versionNumber ?? 0))[0]

  const versionRow = published ?? version
  if (!versionRow) return { version: null, modes: [], sections: 0, modules: 0 }

  const versionModes = await tx
    .select()
    .from(businessApplicationVersionModes)
    .where(eq(businessApplicationVersionModes.versionId, versionRow.id))
    .orderBy(asc(businessApplicationVersionModes.sortOrder))

  let sections = 0
  let modules = 0
  const modes: GeneralBusinessMode[] = []
  for (const versionMode of versionModes) {
    const [identity] = await tx
      .select()
      .from(businessApplicationModes)
      .where(eq(businessApplicationModes.id, versionMode.modeId))
      .limit(1)
    const versionSections = await tx
      .select()
      .from(businessApplicationVersionSections)
      .where(
        eq(businessApplicationVersionSections.versionModeId, versionMode.id)
      )
      .orderBy(asc(businessApplicationVersionSections.sortOrder))
    const composedSections: GeneralBusinessSection[] = []
    for (const section of versionSections) {
      const assignments = await tx
        .select()
        .from(businessApplicationVersionModuleAssignments)
        .where(
          eq(
            businessApplicationVersionModuleAssignments.versionSectionId,
            section.id
          )
        )
        .orderBy(asc(businessApplicationVersionModuleAssignments.sortOrder))
      sections += 1
      modules += assignments.length
      composedSections.push({
        key: section.key,
        labelEn: section.labelEn,
        labelAr: section.labelAr,
        icon: section.icon,
        sortOrder: section.sortOrder,
        moduleKeys: assignments.map((assignment) => assignment.moduleKey),
      })
    }
    modes.push({
      key: identity?.key ?? "",
      labelEn: versionMode.labelEn,
      labelAr: versionMode.labelAr,
      icon: versionMode.icon,
      sortOrder: versionMode.sortOrder,
      layout: versionMode.layout,
      isDefault: versionMode.isDefault,
      sections: composedSections,
    })
  }

  return { version: versionRow, modes, sections, modules }
}

const sameComposition = (
  stored: readonly GeneralBusinessMode[],
  derived: readonly GeneralBusinessMode[]
) => {
  // Every field the seed writes is compared, labels included: an admin who
  // renames a section has changed the composition, and reporting `unchanged`
  // for it would hide that from the deploy that ran the seed.
  const shape = (composition: readonly GeneralBusinessMode[]) =>
    composition.map((mode) => ({
      key: mode.key,
      labelEn: mode.labelEn,
      labelAr: mode.labelAr,
      icon: mode.icon,
      sortOrder: mode.sortOrder,
      isDefault: mode.isDefault,
      layout: mode.layout,
      sections: mode.sections.map((section) => ({
        key: section.key,
        labelEn: section.labelEn,
        labelAr: section.labelAr,
        icon: section.icon,
        sortOrder: section.sortOrder,
        moduleKeys: [...section.moduleKeys],
      })),
    }))
  return JSON.stringify(shape(stored)) === JSON.stringify(shape(derived))
}

/**
 * Seeds the one default Business Application composition as product data
 * (BA-D3, #1184). Idempotent and safe on every deploy:
 * - Absent: creates the application, its modes, sections and module
 *   assignments, and publishes them as version 1 pinned to the current catalog
 *   snapshot.
 * - Present with the same composition: no writes, `unchanged`.
 * - Present with different content: no writes, `skipped`. An admin-edited row
 *   and a later catalog change both land here; the seed never overwrites
 *   either, and a catalog change becomes a new version rather than a silent
 *   edit (BA-D11).
 * It never touches organization assignments, tenant-created applications or
 * their published versions.
 */
export async function seedGeneralBusiness(
  db: DB,
  {
    composition = deriveGeneralBusinessComposition(),
    key = BA_GENERAL_BUSINESS_KEY,
    label = { en: "General Business", ar: "الأعمال العامة" },
    description = {
      en: "The general ERP experience: items, sales, purchasing, stock and accounting.",
      ar: "تجربة تخطيط الموارد العامة: الأصناف والمبيعات والمشتريات والمخزون والمحاسبة.",
    },
    icon = "briefcase",
  }: {
    composition?: readonly GeneralBusinessMode[]
    key?: string
    label?: { en: string; ar: string }
    description?: { en: string; ar: string }
    icon?: string
  } = {}
): Promise<GeneralBusinessSeedSummary> {
  return db.transaction(async (tx: Tx) => {
    const [existing] = await tx
      .select()
      .from(businessApplications)
      .where(eq(businessApplications.key, key))
      .limit(1)

    if (existing) {
      const stored = await storedComposition(tx, existing.id)
      const same = sameComposition(stored.modes, composition)
      return {
        status: same ? "unchanged" : "skipped",
        applicationId: existing.id,
        versionId: stored.version?.id ?? null,
        versionNumber: stored.version?.versionNumber ?? null,
        catalogSnapshotId: stored.version?.catalogSnapshotId ?? null,
        modes: stored.modes.length,
        sections: stored.sections,
        modules: stored.modules,
        reason: same
          ? undefined
          : "The application exists with different content; the seed never overwrites an admin-edited or published composition.",
      }
    }

    const [snapshot] = await tx
      .select()
      .from(appCatalogSnapshots)
      .where(eq(appCatalogSnapshots.isCurrent, true))
      .limit(1)
    if (!snapshot) {
      return emptySummary(
        "skipped",
        "No current catalog snapshot to pin at publish; run the catalog seed first."
      )
    }

    const [application] = await tx
      .insert(businessApplications)
      .values({
        key,
        labelEn: label.en,
        labelAr: label.ar,
        descriptionEn: description.en,
        descriptionAr: description.ar,
        icon,
        status: "active",
      })
      .returning()

    const [draft] = await tx
      .insert(businessApplicationVersions)
      .values({ applicationId: application!.id, status: "draft" })
      .returning()

    const allowList = new Set<string>()
    for (const mode of composition) {
      const [identity] = await tx
        .insert(businessApplicationModes)
        .values({ applicationId: application!.id, key: mode.key })
        .returning()
      const [versionMode] = await tx
        .insert(businessApplicationVersionModes)
        .values({
          versionId: draft!.id,
          modeId: identity!.id,
          labelEn: mode.labelEn,
          labelAr: mode.labelAr,
          icon: mode.icon,
          sortOrder: mode.sortOrder,
          layout: mode.layout,
          isDefault: mode.isDefault,
        })
        .returning()

      for (const section of mode.sections) {
        const [versionSection] = await tx
          .insert(businessApplicationVersionSections)
          .values({
            versionModeId: versionMode!.id,
            key: section.key,
            labelEn: section.labelEn,
            labelAr: section.labelAr,
            icon: section.icon,
            sortOrder: section.sortOrder,
          })
          .returning()

        await tx.insert(businessApplicationVersionModuleAssignments).values(
          section.moduleKeys.map((moduleKey, index) => ({
            versionSectionId: versionSection!.id,
            moduleKey,
            sortOrder: index + 1,
          }))
        )
        for (const moduleKey of section.moduleKeys) allowList.add(moduleKey)
      }
    }

    // The version's allow-list is the set of catalog modules it composes
    // (SPEC 6.2): publish validates every assignment against it.
    await tx
      .insert(businessApplicationVersionModules)
      .values(
        [...allowList].map((moduleKey) => ({ versionId: draft!.id, moduleKey }))
      )

    const [published] = await tx
      .update(businessApplicationVersions)
      .set({
        status: "published",
        versionNumber: 1,
        publishedAt: new Date(),
        catalogSnapshotId: snapshot.id,
        publishReason: "Seeded default composition (BA-D3, #1184)",
      })
      .where(eq(businessApplicationVersions.id, draft!.id))
      .returning()

    return {
      status: "created" as const,
      applicationId: application!.id,
      versionId: published!.id,
      versionNumber: published!.versionNumber,
      catalogSnapshotId: published!.catalogSnapshotId,
      modes: composition.length,
      sections: countSections(composition),
      modules: countModules(composition),
    }
  })
}
