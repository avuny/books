import { and, eq, sql } from "drizzle-orm"
import { sidebarHeadings, sidebarOptions, sidebarOverrides, type DB, type Tx } from "@avuny/db"
import type {
  SidebarHeadingType,
  SidebarOptionName,
  SidebarOverride,
} from "@avuny/contracts"

/** One row per active option, joined with its active heading. JSON-safe (cacheable). */
export interface SidebarCatalogRow {
  headingId: string
  headingName: SidebarHeadingType
  headingIcon: string
  optionId: string
  optionName: SidebarOptionName
  optionIcon: string | null
  optionPath: string
}

export function createSidebarRepository({ db }: { db: DB }) {
  const exec = (tx?: Tx): DB | Tx => tx ?? db

  /**
   * Active headings x active options, in no particular order: the service orders them by
   * the module registry.
   */
  async function listActiveCatalog(tx?: Tx): Promise<SidebarCatalogRow[]> {
    return exec(tx)
      .select({
        // Both tables carry `id`, `name` and `icon`, and a result set with two columns of the same
        // name collapses in the driver: the last one wins, so every `heading*` field silently held
        // the option's value and the service grouped one section per option (#1051). Alias the
        // heading side so the two can never collide.
        headingId: sql<string>`${sidebarHeadings.id}`.as("heading_id"),
        headingName: sql<SidebarHeadingType>`${sidebarHeadings.name}`.as("heading_name"),
        headingIcon: sql<string>`${sidebarHeadings.icon}`.as("heading_icon"),
        optionId: sidebarOptions.id,
        optionName: sidebarOptions.name,
        optionIcon: sidebarOptions.icon,
        optionPath: sidebarOptions.path,
      })
      .from(sidebarOptions)
      .innerJoin(
        sidebarHeadings,
        eq(sidebarOptions.sidebarHeadingId, sidebarHeadings.id)
      )
      .where(and(eq(sidebarHeadings.isActive, true), eq(sidebarOptions.isActive, true)))
  }

  /** Admin overrides (A3-02). Small table, read with the catalog. */
  async function listOverrides(tx?: Tx): Promise<SidebarOverride[]> {
    return exec(tx)
      .select({
        kind: sidebarOverrides.kind,
        name: sidebarOverrides.name,
        labelEn: sidebarOverrides.labelEn,
        labelAr: sidebarOverrides.labelAr,
        labelTranslations: sidebarOverrides.labelTranslations,
        icon: sidebarOverrides.icon,
        sortOrder: sidebarOverrides.sortOrder,
        hidden: sidebarOverrides.hidden,
        groupName: sidebarOverrides.groupName,
      })
      .from(sidebarOverrides)
  }

  return { listActiveCatalog, listOverrides }
}

export type SidebarRepository = ReturnType<typeof createSidebarRepository>
