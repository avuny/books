import {
  APP_MODES,
  APP_MODULE_CATALOG,
  GLOBAL_DESTINATIONS,
  APP_WIDGET_CATALOG,
  DASHBOARD_WIDGETS,
  MODULE_LIST,
  PRODUCT_MODULES,
  SYSTEM_PLANS,
  type AppModuleCatalogEntry,
  type AppWidgetCatalogEntry,
} from "@avuny/contracts"
import type { AssignedApplicationInput } from "@avuny/contracts"
import type { FeatureState, ModuleState, ProductModuleKey } from "@avuny/contracts"

/**
 * Turns the rows of one organization's active Business Application assignments into the input the
 * per-mode workspace resolver takes (Business Applications P5, #736).
 *
 * Three things happen here, and only here, so the resolver stays pure:
 *
 * - The code-owned catalog is the authority on what a destination or widget *is*. A module key the
 *   catalog no longer declares is kept with `catalogReady: false` rather than dropped, so a retired
 *   key is visible as a divergence instead of quietly shrinking the navigation.
 * - Entitlement comes from the resolved snapshot, per product module. A destination that composes
 *   two modules needs both; the application assignment itself entitles nothing.
 * - Rows arrive unordered. Ordering is left to the resolver, which sorts widgets by position and
 *   keeps the stored section order, so this module never has to guess a sort key.
 */

export interface AssignmentRow {
  applicationKey: string
  applicationLabelEn: string
  applicationLabelAr: string
  applicationIcon?: string
  versionId: string
  versionNumber?: number | null
  catalogSnapshotVersion?: string | null
  isPrimary: boolean
}

export interface ModeRow {
  id: string
  versionId: string
  modeId: string
  labelEn: string
  labelAr: string
  icon?: string
  layout?: string
  isDefault: boolean
  sortOrder: number
}

export interface SectionRow {
  id: string
  versionModeId: string
  key: string
  labelEn: string
  labelAr: string
  icon?: string
  sortOrder: number
}

export interface ModuleRow {
  versionSectionId: string
  moduleKey: string
  sortOrder: number
}

export interface WidgetRow {
  versionModeId: string
  widgetKey: string
  /** Stored layout size; validated against the catalog's supported sizes on read. */
  size: string
  sortOrder: number
}

export interface AssembleWorkspaceInput {
  assignments: AssignmentRow[]
  modes: ModeRow[]
  sections: SectionRow[]
  modules: ModuleRow[]
  widgets: WidgetRow[]
  /** Module state from the entitlement snapshot; a missing key is treated as not entitled. */
  moduleStates: Partial<Record<ProductModuleKey, ModuleState>>
  /** Feature state from the same snapshot, which requiredFeatures are checked against. */
  featureStates?: Record<string, FeatureState>
  /**
   * The organization's access state from the same snapshot (`full` or `restricted`). While it is
   * `restricted`, #1973 keeps a module that was live in `winding_down` so its data stays readable,
   * and a readable module must stay reachable (#1986).
   */
  accessState?: string
  /** Readiness is per platform: a destination not ready on mobile must not resolve there. */
  platform?: "web" | "mobile"
  lang: "en" | "ar"
  moduleCatalog?: readonly AppModuleCatalogEntry[]
  widgetCatalog?: readonly AppWidgetCatalogEntry[]
}

/**
 * The catalog names resource modules (`item`, `sales_order`); entitlement is per product module
 * (`inventory`, `sales`). This is the same mapping `productOfDestination` uses, read once here.
 */
const productOfModuleKey = new Map<string, ProductModuleKey>(
  MODULE_LIST.map((module) => [module.key as string, module.spec.product] as [string, ProductModuleKey])
)

/**
 * The product modules a destination needs. A genuinely multi-product page declares them in
 * `products`; otherwise they follow from the resource modules the catalog entry composes.
 */
const productsOf = (entry: AppModuleCatalogEntry): ProductModuleKey[] =>
  entry.products && entry.products.length > 0
    ? [...entry.products]
    : [
        ...new Set(
          entry.modules
            .map((module) => productOfModuleKey.get(module))
            .filter((product): product is ProductModuleKey => Boolean(product))
        ),
      ]

const bySortOrder = <T extends { sortOrder: number }>(a: T, b: T) => a.sortOrder - b.sortOrder

const moduleEntitled = (
  modules: readonly ProductModuleKey[],
  states: Partial<Record<ProductModuleKey, ModuleState>>
) => modules.every((key) => states[key] === "enabled")

/**
 * Whether a destination's modules let the member open it (#1986, with #1973).
 *
 * `enabled` is the ordinary case. A `winding_down` module is one that was live and is still
 * readable: #1973 keeps it that way while an organization is `restricted`, and `windDownDone`
 * ends the wind-down. Readable has to mean reachable, because the alternative is worse than a
 * signpost - a module that is neither `enabled` nor `locked` gets no signpost from `lockedState`,
 * so `destinationVisible` drops its destinations, the mode is left with no sections, and
 * `resolveModeWorkspace` drops the mode. That is how a lapsed organization lost the Sales mode
 * while `/customers` still rendered by URL, and with it the sidebar's only way to the list.
 *
 * Only during a restriction: outside one, a module the customer switched off keeps its existing
 * behaviour and does not reappear in navigation.
 */
const moduleOpens = (
  modules: readonly ProductModuleKey[],
  states: Partial<Record<ProductModuleKey, ModuleState>>,
  restricted: boolean
) =>
  modules.every(
    (key) =>
      states[key] === "enabled" || (restricted && states[key] === "winding_down")
  )

const featuresEntitled = (
  features: readonly string[] | undefined,
  states: Record<string, FeatureState>
) => (features ?? []).every((key) => states[key] === "enabled")

/** The cheapest public system plan that includes a module, for the upgrade prompt. */
const planIncluding = (module: ProductModuleKey): string | undefined =>
  [...SYSTEM_PLANS]
    .filter(
      (plan) =>
        plan.isPublic &&
        (plan.modules as readonly ProductModuleKey[]).includes(module)
    )
    .sort((a, b) => a.tier - b.tier)[0]?.name

/**
 * A destination the plan excludes is shown locked only when every product module it needs is
 * either enabled or locked-and-shown-locked, mirroring the navigation resolver: the member sees
 * the suite exists, and the signpost names the first locked module and the plan that opens it.
 * Any other state (off, frozen, missing) hides it outright.
 */
const lockedState = (
  products: readonly ProductModuleKey[],
  states: Partial<Record<ProductModuleKey, ModuleState>>
): { module: string; plan?: string } | undefined => {
  const locked = products.filter((key) => states[key] !== "enabled")
  if (locked.length === 0) return undefined
  if (!locked.every((key) => states[key] === "locked" && PRODUCT_MODULES[key]?.showLocked))
    return undefined
  const module = locked[0]!
  const plan = planIncluding(module)
  return { module, ...(plan ? { plan } : {}) }
}

export function assembleAssignedApplications(
  input: AssembleWorkspaceInput
): AssignedApplicationInput[] {
  const moduleCatalog = new Map(
    (input.moduleCatalog ?? APP_MODULE_CATALOG).map((entry) => [entry.key, entry])
  )
  const widgetCatalog = new Map(
    (input.widgetCatalog ?? APP_WIDGET_CATALOG).map((entry) => [entry.key, entry])
  )
  const label = (en: string, ar: string) => (input.lang === "ar" ? ar : en)

  const sectionsByMode = new Map<string, SectionRow[]>()
  for (const section of input.sections) {
    const list = sectionsByMode.get(section.versionModeId) ?? []
    list.push(section)
    sectionsByMode.set(section.versionModeId, list)
  }
  const modulesBySection = new Map<string, ModuleRow[]>()
  for (const row of input.modules) {
    const list = modulesBySection.get(row.versionSectionId) ?? []
    list.push(row)
    modulesBySection.set(row.versionSectionId, list)
  }
  const widgetsByMode = new Map<string, WidgetRow[]>()
  for (const row of input.widgets) {
    const list = widgetsByMode.get(row.versionModeId) ?? []
    list.push(row)
    widgetsByMode.set(row.versionModeId, list)
  }

  return input.assignments.map((assignment) => {
    const modes = input.modes
      .filter((mode) => mode.versionId === assignment.versionId)
      .sort(bySortOrder)
      .map((mode) => {
        const sections = (sectionsByMode.get(mode.id) ?? [])
          .sort(bySortOrder)
          .map((section) => ({
            key: section.key,
            label: label(section.labelEn, section.labelAr),
            icon: section.icon ?? "",
            destinations: (modulesBySection.get(section.id) ?? [])
              .sort(bySortOrder)
              .map((row) => {
                const entry = moduleCatalog.get(row.moduleKey)
                // A catalog entry that composes only modules no product claims maps to no product
                // module at all. That is not "no entitlement requirement", it is a catalog that has
                // not caught up, and `[].every(...)` would otherwise read as entitled for everyone.
                const products = entry ? productsOf(entry) : []
                // Readiness is the catalog's own word: a retired entry, or one not ready on this
                // platform, does not resolve however the version composes it (SPEC section 8).
                const catalogReady =
                  Boolean(entry) &&
                  products.length > 0 &&
                  entry!.status !== "retired" &&
                  entry!.ready[input.platform ?? "web"]
                const featuresOk =
                  entry !== undefined &&
                  featuresEntitled(entry.requiredFeatures, input.featureStates ?? {})
                const entitled =
                  catalogReady &&
                  featuresOk &&
                  (moduleEntitled(products, input.moduleStates) ||
                    moduleOpens(
                      products,
                      input.moduleStates,
                      input.accessState === "restricted"
                    ))
                const locked =
                  catalogReady && featuresOk && !entitled
                    ? lockedState(products, input.moduleStates)
                    : undefined
                return {
                  key: row.moduleKey,
                  label: entry ? label(entry.label.en, entry.label.ar) : row.moduleKey,
                  icon: entry?.icon ?? "",
                  route: entry?.route ?? "",
                  permissionKeys: [...(entry?.permissionKeys ?? [])],
                  catalogReady,
                  entitled,
                  ...(locked ? { locked } : {}),
                }
              })
              // A module the catalog retired has no route to open, so it is not a destination.
              .filter((destination) => destination.route.length > 0),
          }))
          // A section with nothing to open is not a section.
          .filter((section) => section.destinations.length > 0)

        const widgets = (widgetsByMode.get(mode.id) ?? [])
          .sort(bySortOrder)
          .map((row) => {
            const entry = widgetCatalog.get(row.widgetKey)
            // Product entitlement joins the dashboard registry — the same product + requires
            // the data endpoint enforces — so the layout never lists a widget whose endpoint
            // would refuse it. The catalog key is `dashboard.<id>`.
            const spec = DASHBOARD_WIDGETS.find(
              (widget) =>
                `dashboard.${widget.id.replaceAll("_", "-")}` === row.widgetKey
            )
            const products = spec ? [spec.product, ...(spec.requires ?? [])] : []
            return {
              key: row.widgetKey,
              label: entry ? label(entry.label.en, entry.label.ar) : row.widgetKey,
              description: entry ? label(entry.description.en, entry.description.ar) : "",
              // Never emit a size the catalog does not support: a stale or junk stored size
              // falls back to the catalog's first supported size.
              size:
                entry && (entry.sizes as readonly string[]).includes(row.size)
                  ? (row.size as (typeof entry.sizes)[number])
                  : (entry?.sizes[0] ?? "third"),
              handler: entry?.handler ?? "",
              position: row.sortOrder,
              access: {
                mode: entry?.access.mode ?? ("all" as const),
                keys: [...(entry?.access.keys ?? [])],
                extra: [...(entry?.access.extra ?? [])],
              },
              catalogReady:
                Boolean(entry) &&
                Boolean(spec) &&
                entry!.status !== "retired" &&
                entry!.ready[input.platform ?? "web"],
              entitled: entry
                ? featuresEntitled(entry.requiredFeatures, input.featureStates ?? {}) &&
                  moduleEntitled(products, input.moduleStates)
                : false,
            }
          })
          .filter((widget) => widget.handler.length > 0)

        return {
          modeId: mode.modeId,
          label: label(mode.labelEn, mode.labelAr),
          icon: mode.icon ?? "",
          // The stored layout as the version configures it (#736), falling back to the catalog
          // layout (#622 slice 4) so a POS-layout mode is never a fallback landing place even
          // when the stored row names no layout. An admin-composed mode the catalog does not
          // know carries no layout; the resolver still treats the well-known `pos` id as a
          // register by identity and defaults the response layout to `standard`.
          layout:
            mode.layout === "pos" || mode.layout === "standard"
              ? mode.layout
              : APP_MODES.find((entry) => entry.id === mode.modeId)?.layout,
          isDefault: mode.isDefault,
          sortOrder: mode.sortOrder,
          sections,
          widgets,
        }
      })
      // A mode whose sections were all filtered out cannot be offered.
      .filter((mode) => mode.sections.length > 0)

    return {
      applicationKey: assignment.applicationKey,
      label: label(assignment.applicationLabelEn, assignment.applicationLabelAr),
      icon: assignment.applicationIcon ?? "",
      versionId: assignment.versionId,
      versionNumber: assignment.versionNumber ?? null,
      catalogSnapshotVersion: assignment.catalogSnapshotVersion ?? null,
      isPrimary: assignment.isPrimary,
      modes,
    }
  })
}

/**
 * Global destinations are code-owned (overview, settings, ...), not composed by any
 * application version: readiness is per platform, the permission check in the resolver is
 * the member gate, and entitlement mirrors the navigation resolver (#625 criterion 2).
 * Most globals are core product and always entitled; a global owned by a product module
 * (`global.tax` -> `tax`) is entitled only when the snapshot enables that module, so a
 * tax-off organization is never offered the Tax destination. An unentitled global carries
 * no locked signpost and the resolver drops it.
 */
export function assembleGlobalDestinations(input: {
  lang: "en" | "ar"
  platform?: "web" | "mobile"
  /** Module state from the entitlement snapshot; a missing key is treated as not entitled. */
  moduleStates: Partial<Record<ProductModuleKey, ModuleState>>
}) {
  return GLOBAL_DESTINATIONS.filter((global) => global.ready[input.platform ?? "web"]).map(
    (global) => {
      const product = productOfModuleKey.get(global.module)
      return {
        key: global.id,
        label: input.lang === "ar" ? global.label.ar : global.label.en,
        icon: global.icon,
        route: global.route,
        permissionKeys: [...global.permissionKeys],
        catalogReady: true,
        entitled:
          product === "core" ||
          (product !== undefined && input.moduleStates[product] === "enabled"),
      }
    }
  )
}
