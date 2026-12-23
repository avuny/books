import type { FeatureState, ModuleState } from "../entitlement/constants.js"
import type { ProductModuleKey } from "../modules/product-modules.js"
import { PRODUCT_MODULES } from "../modules/product-modules.js"
import { SYSTEM_PLANS } from "../entitlement/system-plans.js"
import type { Localized } from "../modules/registry.js"
import type { PermissionKey } from "../role/permission-catalog.js"
import {
  isDestinationReleased,
  productOfDestination,
  type AnyDestination,
  type AppModeDef,
  type GlobalDestinationDef,
  type ModePlatform,
} from "../modes/index.js"
import type {
  NavigationDestinationDto,
  NavigationModeDto,
  NavigationResolution,
  NavigationSectionDto,
} from "./schemas.js"

/**
 * The pure navigation resolver (SPEC 7.3, plan P3-02). No I/O: the server loads the membership,
 * the effective permissions and the entitlement snapshot, then hands them in. Web and mobile get
 * the same answer for the same input, so the response is deterministic by construction.
 *
 * Four independent gates per destination, never collapsed (SPEC 4.1):
 *   1. registry release: status/readiness for the platform (planned and retired never resolve);
 *   2. suite entitlement: the destination's product module is "enabled" in the snapshot
 *      (Core is always on: global Settings/Overview must survive any snapshot);
 *   3. required features: every `feature.*` key is "enabled" ("frozen" is read-only, so it hides);
 *   4. RBAC: `access:mode` on the mode id for modes, plus one of the destination's
 *      navigation permission keys (OR semantics, deny-wins already applied by the caller).
 */

export type NavigationLang = keyof Localized

export interface NavigationResolverInput {
  platform: ModePlatform
  /** Locale the labels are resolved to, like the sidebar service resolves by request lang. */
  lang: NavigationLang
  /** `snapshot.modules` states. A missing key is treated as not enabled, except Core (always on). */
  moduleStates: Partial<Record<ProductModuleKey, ModuleState>>
  /** `snapshot.featureStates` (`feature.*` -> enabled/off/locked/frozen). Missing = not enabled. */
  featureStates?: Record<string, FeatureState>
  /**
   * Effective permission lookup for the member in the organization. Deny-wins, wildcards, owner
   * and membership semantics are the caller's job (the role permission checker on the server).
   * `resourceId` carries the mode id for `access:mode`.
   */
  hasPermission: (key: PermissionKey, resourceId?: string) => boolean
}

const labelOf = (l: Localized, lang: NavigationLang): string => l[lang] || l.en

function destinationDto(
  d: AnyDestination,
  lang: NavigationLang,
  input?: NavigationResolverInput
): NavigationDestinationDto {
  const product = productOfDestination(d)
  const locked =
    input !== undefined &&
    entitlementOf(d, input) === "locked" &&
    product !== "core"
      ? { module: product, plan: planIncluding(product) }
      : undefined
  return {
    id: d.id,
    module: d.module,
    product,
    route: d.route,
    label: labelOf(d.label, lang),
    icon: d.icon,
    ...(d.offline ? { offline: d.offline } : {}),
    ...(locked ? { locked } : {}),
  }
}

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
 * Gates 1-3 shared by mode and global destinations. Gate 4 (RBAC) is checked by the callers.
 * Returns `locked` for a destination whose module the plan excludes but the catalog asks to show
 * locked (Q9), so an owner sees the suite exists; every other failed gate hides it.
 */
function entitlementOf(
  d: AnyDestination,
  input: NavigationResolverInput
): "ok" | "locked" | "hidden" {
  if (!isDestinationReleased(d, input.platform)) return "hidden"
  const product = productOfDestination(d)
  if (product !== "core" && input.moduleStates[product] !== "enabled") {
    const showLocked = PRODUCT_MODULES[product]?.showLocked === true
    return input.moduleStates[product] === "locked" && showLocked
      ? "locked"
      : "hidden"
  }
  const featureStates = input.featureStates ?? {}
  for (const f of d.requiredFeatures ?? []) {
    if (featureStates[f] !== "enabled") return "hidden"
  }
  return "ok"
}

const passesEntitlementAndRelease = (
  d: AnyDestination,
  input: NavigationResolverInput
): boolean => entitlementOf(d, input) !== "hidden"

const destinationPermitted = (
  d: AnyDestination,
  input: NavigationResolverInput
): boolean => d.permissionKeys.some((key) => input.hasPermission(key))

function resolveMode(
  mode: AppModeDef,
  input: NavigationResolverInput
): NavigationModeDto | undefined {
  if (!input.hasPermission("access:mode", mode.id)) return undefined
  const destinations = mode.destinations.filter(
    (d) => passesEntitlementAndRelease(d, input) && destinationPermitted(d, input)
  )
  if (destinations.length === 0) return undefined
  // A locked destination is a signpost, not a home: prefer a usable one when the mode has any.
  const home =
    destinations.find(
      (d) => d.id === mode.home && entitlementOf(d, input) === "ok"
    ) ??
    destinations.find((d) => entitlementOf(d, input) === "ok") ??
    destinations.find((d) => d.id === mode.home) ??
    destinations[0]
  if (!home) return undefined
  const sections: NavigationSectionDto[] = mode.sections
    .map((s) => ({
      id: s.id,
      label: labelOf(s.label, input.lang),
      destinations: destinations
        .filter((d) => d.section === s.id)
        .map((d) => destinationDto(d, input.lang, input)),
    }))
    .filter((s) => s.destinations.length > 0)
  const surviving = new Set(destinations.map((d) => d.id))
  const mobilePrimaryDestinationIds = mode.mobilePrimaryDestinationIds.filter((id) =>
    surviving.has(id)
  )
  const mobileMoreDestinationIds = destinations
    .map((d) => d.id)
    .filter((id) => !mobilePrimaryDestinationIds.includes(id))
  return {
    id: mode.id,
    label: labelOf(mode.label, input.lang),
    description: labelOf(mode.description, input.lang),
    icon: mode.icon,
    layout: mode.layout,
    home: home.id,
    sections,
    mobilePrimaryDestinationIds,
    mobileMoreDestinationIds,
  }
}

/**
 * Resolve the authorized navigation for one member, organization and platform. Modes come out in
 * registry display order and destinations in registry order, so identical input gives identical
 * output (SPEC 7.3.10). Modes with no surviving destination and sections left empty are dropped.
 */
export function resolveNavigation(
  input: NavigationResolverInput,
  // No registry defaults (#625 slice 4): the caller names the modes this organization offers, so
  // no call site can silently resolve against this build's fixed list as a competing truth.
  modes: readonly AppModeDef[],
  globals: readonly GlobalDestinationDef[]
): NavigationResolution {
  // Registry-level selectability over the registry passed in (mirrors isModeSelectable, so tests
  // can run against a fake registry): not planned/retired, platform-ready, one released destination.
  const selectable = new Set(
    modes
      .filter(
        (m) =>
          m.status !== "planned" &&
          m.status !== "retired" &&
          m.ready[input.platform] &&
          m.destinations.some((d) => isDestinationReleased(d, input.platform))
      )
      .map((m) => m.id as string)
  )
  const resolvedModes = modes
    .filter((m) => selectable.has(m.id as string))
    .map((m) => resolveMode(m, input))
    .filter((m): m is NavigationModeDto => !!m)
    .sort((a, b) => {
      const order = (id: string) =>
        modes.find((m) => (m.id as string) === id)?.order ?? 0
      return order(a.id) - order(b.id)
    })
  const resolvedGlobals = globals
    .filter(
      (d) =>
        passesEntitlementAndRelease(d, input) && destinationPermitted(d, input)
    )
    .map((d) => destinationDto(d, input.lang, input))
  return { platform: input.platform, modes: resolvedModes, globals: resolvedGlobals }
}
