/**
 * The organization mode catalog (#1192): the one place that turns an organization's Business
 * Application assignments into the ordered modes it may offer, each carrying the application and
 * published version it came from.
 *
 * It exists so the two paths that need the answer do not each invent one: the role editor's mode
 * rows (#735) and the workspace/navigation resolution (#736) both import this function, and neither
 * reads a compiled list of mode ids. A mode id is a string here; the valid set is the organization's
 * own data.
 *
 * The function is pure: rows in, catalog out. It reads no roles, entitlements or navigation, and it
 * never grants anything. `resolveBaMode` (`platform-admin/business-application-fallback.ts`) answers
 * the different question of which mode a member should land in; this one answers what the catalog
 * contains and in what order.
 */

/** A mode row as the caller read it. Only `active` rows are offered. */
export interface OrganizationModeCatalogMode {
  modeId: string
  /** Stored labels, both locales: the catalog is language-free so one resolution serves every client. */
  labelEn: string
  labelAr: string
  isDefault: boolean
  /** Stored display order inside the version. Arrival order is used when absent. */
  sortOrder?: number
  /** A retired mode keeps its row so stored references stay recognisable; it is not offered. */
  status?: "active" | "retired"
}

export interface OrganizationModeCatalogApplication {
  applicationKey: string
  /**
   * The application's own stored name, both locales. The role editor shows it above a group of rows
   * when the organization has more than one application: two applications can each offer a mode
   * whose label reads the same, and without the application's name the editor cannot tell them
   * apart (#735 item 9).
   */
  labelEn?: string
  labelAr?: string
  versionId: string
  /** The published version number, when the caller has it. */
  versionNumber?: number | null
  isPrimary: boolean
  modes: readonly OrganizationModeCatalogMode[]
}

/** One offerable mode, with the application and version that carry it. */
export interface OrganizationModeCatalogEntry {
  applicationKey: string
  /** The application's stored name, both locales; undefined when the caller did not read it. */
  applicationLabelEn?: string
  applicationLabelAr?: string
  versionId: string
  versionNumber: number | null
  /** True for the application the catalog treats as primary, including the derived one. */
  isPrimary: boolean
  /** 1-based position of the application in the catalog. */
  applicationOrder: number
  modeId: string
  labelEn: string
  labelAr: string
  isDefault: boolean
  /**
   * 1-based position of the mode across the whole catalog. 1 is the fallback mode: the primary
   * application's default mode, or the first mode of the derived primary.
   */
  order: number
}

const isActive = (mode: OrganizationModeCatalogMode) => mode.status !== "retired"

/** The default mode leads, then the stored order, then the id so the result never depends on arrival. */
const byModeOrder = (
  a: { mode: OrganizationModeCatalogMode; index: number },
  b: { mode: OrganizationModeCatalogMode; index: number }
) =>
  Number(b.mode.isDefault) - Number(a.mode.isDefault) ||
  (a.mode.sortOrder ?? a.index) - (b.mode.sortOrder ?? b.index) ||
  a.mode.modeId.localeCompare(b.mode.modeId)

/**
 * Resolve the catalog for one organization.
 *
 * Ordering rules, all deterministic and independent of row arrival order:
 *  - the primary application comes first, then the rest by application key;
 *  - inside an application the default mode comes first, then the stored order;
 *  - an application with no active mode contributes nothing;
 *  - the same mode id offered by two applications is kept once, from the application that comes
 *    first in this order, because a mode id is one workspace;
 *  - when no assignment is marked primary, the first application in that order is treated as
 *    primary, so a catalog always has exactly one fallback source;
 *  - no assignment at all resolves to an empty catalog, never to a code-owned default. The caller
 *    decides what an empty catalog means for its own surface.
 */
export function resolveOrganizationModeCatalog(
  applications: readonly OrganizationModeCatalogApplication[]
): OrganizationModeCatalogEntry[] {
  const usable = applications
    .map((application) => ({
      application,
      modes: application.modes
        .map((mode, index) => ({ mode, index }))
        .filter(({ mode }) => isActive(mode))
        .sort(byModeOrder)
        .map(({ mode }) => mode),
    }))
    .filter(({ modes }) => modes.length > 0)
    .sort(
      (a, b) =>
        Number(b.application.isPrimary) - Number(a.application.isPrimary) ||
        a.application.applicationKey.localeCompare(b.application.applicationKey)
    )

  const seen = new Set<string>()
  const catalog: OrganizationModeCatalogEntry[] = []
  for (const [applicationIndex, { application, modes }] of usable.entries()) {
    for (const mode of modes) {
      if (seen.has(mode.modeId)) continue
      seen.add(mode.modeId)
      catalog.push({
        applicationKey: application.applicationKey,
        applicationLabelEn: application.labelEn,
        applicationLabelAr: application.labelAr,
        versionId: application.versionId,
        versionNumber: application.versionNumber ?? null,
        isPrimary: applicationIndex === 0,
        applicationOrder: applicationIndex + 1,
        modeId: mode.modeId,
        labelEn: mode.labelEn,
        labelAr: mode.labelAr,
        isDefault: mode.isDefault,
        order: catalog.length + 1,
      })
    }
  }
  return catalog
}

/**
 * Mode ids the assignments carry as retired, from the same rows the catalog is resolved from.
 *
 * They are deliberately not in the catalog: a retired mode is not offered. They still have to be
 * nameable, because a stored `access:mode:<retired>` grant must stay valid after the retirement or
 * the next role save fails on a statement nobody touched (SPEC 4.2 rule 4). Callers add these to
 * their known set next to the offered ids.
 */
export function retiredModeIds(
  applications: readonly OrganizationModeCatalogApplication[]
): string[] {
  const retired = new Set<string>()
  for (const application of applications)
    for (const mode of application.modes)
      if (mode.status === "retired") retired.add(mode.modeId)
  return [...retired].sort()
}

/**
 * The catalog entry a client should land in when it has no usable stored preference.
 *
 * Never the POS register while another mode exists (#622 slice 4): fallback is not an explicit
 * choice to open a till. A POS-only catalog still returns its one entry rather than nothing.
 */
export function catalogFallbackMode(
  catalog: readonly OrganizationModeCatalogEntry[]
): OrganizationModeCatalogEntry | undefined {
  return catalog.find((entry) => entry.modeId !== "pos") ?? catalog[0]
}

/**
 * The mode ids of one catalog, in catalog order. This is the valid set a role statement may name
 * for this organization (`findInvalidStatement`'s `knownModeIds`).
 */
export function catalogModeIds(
  catalog: readonly OrganizationModeCatalogEntry[]
): string[] {
  return catalog.map((entry) => entry.modeId)
}
