import type { Localized } from "../modules/registry.js"
import type { ModuleKey } from "../modules/derive.js"
import type { ProductModuleKey } from "../modules/product-modules.js"
import type { PermissionKey } from "../role/permission-catalog.js"
import type { DashboardWidgetSize } from "../dashboard/constants.js"
import type { AppModuleLayout, AppModuleStatus } from "./constants.js"

/** Explicit per platform. Omission is a type error: nothing is ready by default. */
export interface AppCatalogReadiness {
  web: boolean
  mobile: boolean
}

/**
 * One code-owned application module (SPEC 5.1). Serializable: plain JSON data
 * plus keys into the code-owned registries. Product ownership is DERIVED from
 * `MODULES[*].product` through `appModuleProducts`; it is never stored here
 * unless a genuinely multi-product page must declare the full set, and the
 * validator then checks the declaration equals the derived set.
 */
export interface AppModuleCatalogEntry {
  /** Stable, namespaced, never reused (general.items). See APP_MODULE_KEY_PATTERN. */
  key: string
  label: Localized
  description: Localized
  /** Icon key understood by both clients (lucide names). */
  icon: string
  /** Org-relative canonical route. The business route never depends on the active mode. */
  route: string
  /** One or more owning resource modules. A combined workflow lists every resource it composes. */
  modules: readonly ModuleKey[]
  /** Page-opening permission keys, OR semantics. Each key must belong to a listed module. */
  permissionKeys: readonly PermissionKey[]
  /**
   * Only for a genuinely multi-product page: the full required product set.
   * Must equal the set derived from `modules`; omit otherwise.
   */
  products?: readonly ProductModuleKey[]
  /** Existing `feature.*` keys the page needs, enforced as a navigation filter only. */
  requiredFeatures?: readonly string[]
  /** True only when the page, its data and its tests exist for that platform. */
  ready: AppCatalogReadiness
  status: AppModuleStatus
  /** Layouts the destination supports. Default (absent): standard only. */
  layouts?: readonly AppModuleLayout[]
}

/**
 * How a caller qualifies for a widget (SPEC 5.2, AND/OR semantics).
 * - `all`: every key must pass.
 * - `any`: at least one key must pass; the handler then returns only the parts
 *   the caller may see. A total never includes parts the caller cannot see.
 */
export type AppWidgetAccess =
  | { mode: "all"; keys: readonly PermissionKey[]; extra?: readonly PermissionKey[] }
  | { mode: "any"; keys: readonly PermissionKey[]; extra?: readonly PermissionKey[] }

/**
 * One code-owned widget (SPEC 5.2). The platform admin assigns widgets and
 * configures placement/size/order; it cannot create a handler, an arbitrary
 * query or a permission rule. Every widget endpoint re-checks membership,
 * entitlement and each required permission server-side.
 */
export interface AppWidgetCatalogEntry {
  /** Stable, namespaced, never reused. See APP_WIDGET_KEY_PATTERN. */
  key: string
  label: Localized
  /** Accessible description, read by assistive technology. */
  description: Localized
  /** Code-owned server data handler that produces this widget's payload. */
  handler: string
  access: AppWidgetAccess
  /** Existing `feature.*` keys the widget needs. */
  requiredFeatures?: readonly string[]
  /** True only when the renderer and handler exist and are tested for that platform. */
  ready: AppCatalogReadiness
  /** Sizes the widget supports; the admin picks one when placing it. */
  sizes: readonly DashboardWidgetSize[]
  status: AppModuleStatus
}
