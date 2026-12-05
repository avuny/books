import { MODULES } from "../modules/registry.js"
import type { ModuleKey } from "../modules/derive.js"
import type { ProductModuleKey } from "../modules/product-modules.js"
import { PERMISSION_CATALOG } from "../role/permission-catalog.js"
import { DASHBOARD_WIDGET_SIZES } from "../dashboard/constants.js"
import {
  APP_CATALOG_ICON_PATTERN,
  APP_CATALOG_PLATFORMS,
  APP_MODULE_KEY_MAX_LENGTH,
  APP_MODULE_KEY_PATTERN,
  APP_MODULE_LABEL_MAX_LENGTH,
  APP_MODULE_DESCRIPTION_MAX_LENGTH,
  APP_MODULE_LAYOUTS,
  APP_MODULE_STATUSES,
  APP_WIDGET_HANDLER_PATTERN,
  APP_WIDGET_KEY_MAX_LENGTH,
  APP_WIDGET_KEY_PATTERN,
} from "./constants.js"
import type {
  AppCatalogReadiness,
  AppModuleCatalogEntry,
  AppWidgetCatalogEntry,
} from "./types.js"

/**
 * THE code-owned application-module catalog (SPEC 5.1). Add, retire or change
 * entries HERE; the seed synchronizes the database snapshot from this list and
 * never hard-deletes a removed key (SPEC 5.3).
 *
 * EMPTY until the P0 audit (#618) confirms the mapping between resource
 * modules, destinations and catalog entries. The validators below already
 * enforce every rule the seed relies on, and tests exercise them with fixtures.
 */
export const APP_MODULE_CATALOG: readonly AppModuleCatalogEntry[] = []

/** THE code-owned widget catalog (SPEC 5.2). Same seed and retirement rules. */
export const APP_WIDGET_CATALOG: readonly AppWidgetCatalogEntry[] = []

/* ---------- derivation: ownership is computed, never copied ---------- */

const uniqueSorted = <T extends string>(values: Iterable<T>): T[] =>
  [...new Set(values)].sort()

/** Products an application module requires, derived from `MODULES[*].product`. */
export function appModuleProducts(
  entry: Pick<AppModuleCatalogEntry, "modules">
): ProductModuleKey[] {
  return uniqueSorted(
    entry.modules.map((m) => MODULES[m].product)
  ) as ProductModuleKey[]
}

const resourceOfPermissionKey = (key: string): string | undefined =>
  key.split(":")[1]?.replace(/-/g, "_")

const productOfResource = (resource: string): ProductModuleKey | undefined =>
  resource in MODULES
    ? MODULES[resource as ModuleKey].product
    : undefined

/** Products a widget requires, derived from the resources its access keys compose. */
export function appWidgetProducts(
  entry: Pick<AppWidgetCatalogEntry, "access">
): ProductModuleKey[] {
  const keys = [...entry.access.keys, ...(entry.access.extra ?? [])]
  return uniqueSorted(
    keys.flatMap((key) => {
      const product = productOfResource(resourceOfPermissionKey(key) ?? "")
      return product ? [product] : []
    })
  ) as ProductModuleKey[]
}

/* ---------- validation ---------- */

export interface AppCatalogProblem {
  /** Which entry is wrong, e.g. `app-module:general.items`. */
  path: string
  problem: string
}

const permissionActionsByResource = new Map<string, readonly string[]>(
  PERMISSION_CATALOG.map((e) => [e.resource, e.actions])
)

const isPlatform = (p: string): p is (typeof APP_CATALOG_PLATFORMS)[number] =>
  (APP_CATALOG_PLATFORMS as readonly string[]).includes(p)

const checkReadiness = (
  add: (problem: string) => void,
  ready: AppCatalogReadiness
): void => {
  const record: Record<string, unknown> = { ...ready }
  for (const p of Object.keys(record)) {
    if (!isPlatform(p)) add(`unknown platform ${p}`)
    else if (typeof record[p] !== "boolean") add(`readiness for ${p} must be boolean`)
  }
  for (const p of APP_CATALOG_PLATFORMS) {
    if (!(p in record)) add(`readiness for ${p} is missing`)
  }
}

const checkLocalized = (
  add: (problem: string) => void,
  field: string,
  value: { en: string; ar: string },
  max: number
): void => {
  if (!value.en.trim() || !value.ar.trim()) add(`${field} needs en and ar`)
  if (value.en.length > max || value.ar.length > max)
    add(`${field} is over ${max} characters`)
}

const checkGrantable = (
  add: (problem: string) => void,
  key: string
): string | undefined => {
  const [action, rawResource] = key.split(":")
  const resource = rawResource?.replace(/-/g, "_")
  const actions = resource ? permissionActionsByResource.get(resource) : undefined
  if (!actions) {
    add(`permission ${key} names an unknown resource`)
    return undefined
  }
  if (!actions.includes(action ?? "")) add(`permission ${key} is not grantable`)
  return resource
}

/** Validate application-module entries. Returns every problem; an empty list is clean. */
export function validateAppModuleCatalog(
  entries: readonly AppModuleCatalogEntry[] = APP_MODULE_CATALOG
): AppCatalogProblem[] {
  const out: AppCatalogProblem[] = []
  const seen = new Set<string>()

  for (const entry of entries) {
    const add = (problem: string) =>
      out.push({ path: `app-module:${entry.key}`, problem })

    if (seen.has(entry.key)) add(`duplicate key ${entry.key}`)
    seen.add(entry.key)
    if (!APP_MODULE_KEY_PATTERN.test(entry.key))
      add(`key must be namespaced lower-kebab (<namespace>.<name>)`)
    if (entry.key.length > APP_MODULE_KEY_MAX_LENGTH)
      add(`key is over ${APP_MODULE_KEY_MAX_LENGTH} characters`)

    checkLocalized((p) => add(p), "label", entry.label, APP_MODULE_LABEL_MAX_LENGTH)
    checkLocalized(
      (p) => add(p),
      "description",
      entry.description,
      APP_MODULE_DESCRIPTION_MAX_LENGTH
    )
    if (!APP_CATALOG_ICON_PATTERN.test(entry.icon)) add(`bad icon ${entry.icon}`)
    if (!entry.route.startsWith("/")) add("route must start with /")

    if (entry.modules.length === 0) add("needs at least one resource module")
    const ownedResources = new Set<string>()
    for (const m of entry.modules) {
      if (!(m in MODULES)) add(`unknown module ${m}`)
      else ownedResources.add(m)
    }

    if (entry.permissionKeys.length === 0) add("needs a permission key")
    for (const key of entry.permissionKeys) {
      const resource = checkGrantable((p) => add(p), key)
      if (resource && !ownedResources.has(resource))
        add(`permission ${key} does not belong to a listed module`)
    }

    if (entry.products !== undefined) {
      const derived = appModuleProducts(entry)
      const declared = uniqueSorted(entry.products)
      if (JSON.stringify(declared) !== JSON.stringify(derived))
        add(
          `declared products [${declared.join(", ")}] do not match the derived set [${derived.join(", ")}]`
        )
    }

    checkReadiness((p) => add(p), entry.ready)

    if (!(APP_MODULE_STATUSES as readonly string[]).includes(entry.status))
      add(`unknown status ${entry.status}`)
    for (const layout of entry.layouts ?? [])
      if (!(APP_MODULE_LAYOUTS as readonly string[]).includes(layout))
        add(`unknown layout ${layout}`)
  }
  return out
}

/** Validate widget entries. Returns every problem; an empty list is clean. */
export function validateAppWidgetCatalog(
  entries: readonly AppWidgetCatalogEntry[] = APP_WIDGET_CATALOG
): AppCatalogProblem[] {
  const out: AppCatalogProblem[] = []
  const seen = new Set<string>()

  for (const entry of entries) {
    const add = (problem: string) =>
      out.push({ path: `widget:${entry.key}`, problem })

    if (seen.has(entry.key)) add(`duplicate key ${entry.key}`)
    seen.add(entry.key)
    if (!APP_WIDGET_KEY_PATTERN.test(entry.key))
      add(`key must be namespaced lower-kebab (<namespace>.<name>)`)
    if (entry.key.length > APP_WIDGET_KEY_MAX_LENGTH)
      add(`key is over ${APP_WIDGET_KEY_MAX_LENGTH} characters`)

    checkLocalized((p) => add(p), "label", entry.label, APP_MODULE_LABEL_MAX_LENGTH)
    checkLocalized(
      (p) => add(p),
      "description",
      entry.description,
      APP_MODULE_DESCRIPTION_MAX_LENGTH
    )
    if (!APP_WIDGET_HANDLER_PATTERN.test(entry.handler))
      add(`bad handler ${entry.handler}`)

    if (entry.access.keys.length === 0) add("needs a permission key")
    for (const key of [...entry.access.keys, ...(entry.access.extra ?? [])])
      checkGrantable((p) => add(p), key)

    checkReadiness((p) => add(p), entry.ready)

    if (entry.sizes.length === 0) add("needs at least one size")
    for (const size of entry.sizes)
      if (!(DASHBOARD_WIDGET_SIZES as readonly string[]).includes(size))
        add(`unknown size ${size}`)

    if (!(APP_MODULE_STATUSES as readonly string[]).includes(entry.status))
      add(`unknown status ${entry.status}`)
  }
  return out
}

/* ---------- deterministic catalog version (SPEC 5.3 rule 1) ---------- */

/** JSON with object keys sorted, so the hash depends on content, not key order. */
const canonicalize = (value: unknown): string => {
  if (Array.isArray(value)) return `[${value.map(canonicalize).join(",")}]`
  if (value !== null && typeof value === "object") {
    const entries = Object.entries(value as Record<string, unknown>)
      .filter(([, v]) => v !== undefined)
      .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    return `{${entries
      .map(([k, v]) => `${JSON.stringify(k)}:${canonicalize(v)}`)
      .join(",")}}`
  }
  return JSON.stringify(value) ?? "undefined"
}

/** FNV-1a 64-bit: tiny, pure and identical in every runtime (no node:crypto in contracts). */
const fnv1a = (input: string): string => {
  let hash = 0xcbf29ce484222325n
  const prime = 0x100000001b3n
  const mask = 0xffffffffffffffffn
  for (let i = 0; i < input.length; i++) {
    hash ^= BigInt(input.charCodeAt(i))
    hash = (hash * prime) & mask
  }
  return hash.toString(16).padStart(16, "0")
}

/**
 * Deterministic version of the complete code-owned catalog (SPEC 5.3 rule 1).
 * Array order is the catalog order and IS hashed: reordering entries is a
 * catalog change. The seed stores this on each snapshot; an unchanged hash
 * makes a seed run idempotent.
 */
export function appCatalogVersion(
  modules: readonly AppModuleCatalogEntry[] = APP_MODULE_CATALOG,
  widgets: readonly AppWidgetCatalogEntry[] = APP_WIDGET_CATALOG
): string {
  return fnv1a(canonicalize({ modules, widgets }))
}
