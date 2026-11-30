import { and, eq } from "drizzle-orm"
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
        headingId: sidebarHeadings.id,
        headingName: sidebarHeadings.name,
        headingIcon: sidebarHeadings.icon,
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
