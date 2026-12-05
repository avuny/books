/**
 * Business Applications: code-owned application-module and widget catalog
 * (docs/modules/business-applications/SPEC.md section 5). These entries are
 * presentation-level identities. They never replace MODULES (resource modules,
 * permissions, events) or PRODUCT_MODULES (commercial entitlements).
 */

/**
 * Application-module keys are stable, namespaced and never reused:
 * `<namespace>.<name>`, both lower-kebab (general.items, gym.members).
 */
export const APP_MODULE_KEY_PATTERN = /^[a-z][a-z0-9-]*\.[a-z][a-z0-9-]*$/
export const APP_MODULE_KEY_MAX_LENGTH = 100

/** Widget keys use the same namespaced shape as application-module keys. */
export const APP_WIDGET_KEY_PATTERN = APP_MODULE_KEY_PATTERN
export const APP_WIDGET_KEY_MAX_LENGTH = APP_MODULE_KEY_MAX_LENGTH

/** Server data-handler owner ids are dotted lower-kebab (dashboard.revenue-trend). */
export const APP_WIDGET_HANDLER_PATTERN = /^[a-z][a-z0-9-]*(\.[a-z][a-z0-9-]*)*$/

export const APP_MODULE_LABEL_MAX_LENGTH = 80
export const APP_MODULE_DESCRIPTION_MAX_LENGTH = 280

/** Icon keys both clients map (lucide names, same shape the sidebar uses). */
export const APP_CATALOG_ICON_PATTERN = /^[a-z][a-z0-9-]*$/

/**
 * Release/retirement status of a catalog entry.
 * - released: selectable for new drafts once entitlement, readiness and permission pass.
 * - retired: kept for historical snapshots; cannot be newly published (SPEC 5.3 rule 6).
 */
export const APP_MODULE_STATUSES = ["released", "retired"] as const
export type AppModuleStatus = (typeof APP_MODULE_STATUSES)[number]

/** Layouts a catalog entry may support. Independent of the legacy mode registry. */
export const APP_MODULE_LAYOUTS = ["standard", "pos"] as const
export type AppModuleLayout = (typeof APP_MODULE_LAYOUTS)[number]

/** Platforms an entry can be ready for. Explicit per platform, never by default. */
export const APP_CATALOG_PLATFORMS = ["web", "mobile"] as const
export type AppCatalogPlatform = (typeof APP_CATALOG_PLATFORMS)[number]
