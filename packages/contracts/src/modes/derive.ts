import { MODULES } from "../modules/registry.js"
import type { ProductModuleKey } from "../modules/product-modules.js"
import { PERMISSION_CATALOG } from "../role/permission-catalog.js"
import {
  MODE_ICON_PATTERN,
  MODE_MOBILE_PRIMARY_MAX,
  MODE_PLATFORMS,
  type ModeId,
  type ModePlatform,
} from "./constants.js"
import { APP_MODES, GLOBAL_DESTINATIONS } from "./registry.js"
import type {
  AppModeDef,
  GlobalDestinationDef,
  ModeDestinationDef,
} from "./types.js"

/**
 * Pure helpers over the mode registry. No database, HTTP, React or platform imports: web, mobile
 * and the server read the same functions. Availability here is about the registry (status and
 * readiness). Whether a given member or organization may open a destination is decided by the
 * navigation resolver (P3) from permissions and the entitlement snapshot, never here.
 */

export type AnyDestination = ModeDestinationDef | GlobalDestinationDef

export function findMode(id: string): AppModeDef | undefined {
  return APP_MODES.find((m) => m.id === id)
}

export function findDestination(id: string): ModeDestinationDef | undefined {
  for (const m of APP_MODES) {
    const d = m.destinations.find((x) => x.id === id)
    if (d) return d
  }
  return undefined
}

export function findGlobalDestination(
  id: string
): GlobalDestinationDef | undefined {
  return GLOBAL_DESTINATIONS.find((d) => d.id === id)
}

/** The product (suite) that owns a destination, from `MODULES`. Never stored on the destination. */
export function productOfDestination(d: AnyDestination): ProductModuleKey {
  return MODULES[d.module].product
}

export function isDestinationReleased(
  d: AnyDestination,
  platform: ModePlatform
): boolean {
  return d.ready[platform]
}

/** Registry-level release rule for a mode: not planned or retired, platform ready, one released destination. */
export function isModeSelectable(
  mode: AppModeDef,
  platform: ModePlatform
): boolean {
  if (mode.status === "planned" || mode.status === "retired") return false
  if (!mode.ready[platform]) return false
  return mode.destinations.some((d) => isDestinationReleased(d, platform))
}

/** Selectable modes for a platform, in display order. */
export function selectableModes(platform: ModePlatform): AppModeDef[] {
  return APP_MODES.filter((m) => isModeSelectable(m, platform)).sort(
    (a, b) => a.order - b.order
  )
}

export function releasedDestinations(
  mode: AppModeDef,
  platform: ModePlatform
): ModeDestinationDef[] {
  return mode.destinations.filter((d) => isDestinationReleased(d, platform))
}

/** Home destination if released, else the first released one, else undefined. */
export function resolveHome(
  mode: AppModeDef,
  platform: ModePlatform
): ModeDestinationDef | undefined {
  const released = releasedDestinations(mode, platform)
  return released.find((d) => d.id === mode.home) ?? released[0]
}

/** The mode and destination a link to a business resource lands on (SPEC 8.2). */
export function primaryDestinationFor(
  module: string
): { mode: AppModeDef; destination: ModeDestinationDef } | undefined {
  for (const mode of APP_MODES) {
    const destination = mode.destinations.find(
      (d) => d.module === module && d.primaryForModule
    )
    if (destination) return { mode, destination }
  }
  return undefined
}

/** Phone bottom navigation: the declared primaries that are released, capped at five. */
export function mobilePrimaryDestinations(
  mode: AppModeDef
): ModeDestinationDef[] {
  return mode.mobilePrimaryDestinationIds
    .map((id) => mode.destinations.find((d) => d.id === id))
    .filter((d): d is ModeDestinationDef => !!d && d.ready.mobile)
    .slice(0, MODE_MOBILE_PRIMARY_MAX)
}

/** Stable IDs of every mode, in display order (what `access:mode` statements reference in P2). */
export function modeIdsInOrder(): ModeId[] {
  return [...APP_MODES].sort((a, b) => a.order - b.order).map((m) => m.id)
}

export type ModeRegistryProblem = { path: string; problem: string }

const permissionActionsByResource = new Map<string, readonly string[]>(
  PERMISSION_CATALOG.map((e) => [e.resource, e.actions])
)
const isPlatform = (p: string): p is ModePlatform =>
  (MODE_PLATFORMS as readonly string[]).includes(p)

/**
 * Structural checks over a registry. Returns every problem instead of throwing, so tests can show
 * all of them and a future admin tool can reuse it. An empty list means the registry is valid.
 */
export function validateModeRegistry(
  modes: readonly AppModeDef[] = APP_MODES,
  globals: readonly GlobalDestinationDef[] = GLOBAL_DESTINATIONS
): ModeRegistryProblem[] {
  const out: ModeRegistryProblem[] = []
  const add = (path: string, problem: string) => out.push({ path, problem })

  const seenModes = new Set<string>()
  const seenDest = new Set<string>()
  const primaryByModule = new Map<string, string>()

  const checkDestination = (path: string, d: AnyDestination) => {
    if (seenDest.has(d.id)) add(path, `duplicate destination id ${d.id}`)
    seenDest.add(d.id)
    if (!(d.module in MODULES)) {
      add(path, `unknown module ${d.module}`)
      return
    }
    if (!d.route.startsWith("/")) add(path, "route must start with /")
    if (!MODE_ICON_PATTERN.test(d.icon)) add(path, `bad icon ${d.icon}`)
    if (!d.label.en.trim() || !d.label.ar.trim())
      add(path, "label needs en and ar")
    if (d.permissionKeys.length === 0) add(path, "needs a permission key")
    const actions = permissionActionsByResource.get(d.module)
    for (const key of d.permissionKeys) {
      const [action, resource] = key.split(":")
      if (resource?.replace(/-/g, "_") !== d.module)
        add(path, `permission ${key} does not belong to ${d.module}`)
      else if (!actions?.includes(action ?? ""))
        add(path, `permission ${key} is not grantable`)
    }
    for (const p of Object.keys(d.ready))
      if (!isPlatform(p)) add(path, `unknown platform ${p}`)
  }

  for (const mode of modes) {
    const mp = `mode:${mode.id}`
    if (seenModes.has(mode.id)) add(mp, "duplicate mode id")
    seenModes.add(mode.id)
    if (!/^[a-z][a-z0-9]*(-[a-z0-9]+)*$/.test(mode.id))
      add(mp, "mode id must be lower-kebab")
    if (!mode.label.en.trim() || !mode.label.ar.trim())
      add(mp, "label needs en and ar")
    if (!mode.description.en.trim() || !mode.description.ar.trim())
      add(mp, "description needs en and ar")
    if (!MODE_ICON_PATTERN.test(mode.icon)) add(mp, `bad icon ${mode.icon}`)

    const sectionIds = new Set<string>()
    for (const s of mode.sections) {
      if (sectionIds.has(s.id)) add(mp, `duplicate section ${s.id}`)
      sectionIds.add(s.id)
      if (!s.label.en.trim() || !s.label.ar.trim())
        add(`${mp}/section:${s.id}`, "label needs en and ar")
    }
    const localIds = new Set<string>()
    for (const d of mode.destinations) {
      const dp = `${mp}/${d.id}`
      checkDestination(dp, d)
      localIds.add(d.id)
      if (!d.id.startsWith(`${mode.id}.`))
        add(dp, `destination id must start with ${mode.id}.`)
      if (!sectionIds.has(d.section)) add(dp, `unknown section ${d.section}`)
      if (d.primaryForModule) {
        const prev = primaryByModule.get(d.module)
        if (prev) add(dp, `${d.module} already has primary ${prev}`)
        primaryByModule.set(d.module, d.id)
      }
      if (d.ready.web && !mode.ready.web)
        add(dp, "destination is web-ready but the mode is not")
      if (d.ready.mobile && !mode.ready.mobile)
        add(dp, "destination is mobile-ready but the mode is not")
    }
    if (!localIds.has(mode.home))
      add(mp, `home ${mode.home} is not a destination`)
    if (mode.mobilePrimaryDestinationIds.length > MODE_MOBILE_PRIMARY_MAX)
      add(mp, `more than ${MODE_MOBILE_PRIMARY_MAX} mobile primaries`)
    const primaries = new Set<string>()
    for (const id of mode.mobilePrimaryDestinationIds) {
      if (!localIds.has(id))
        add(mp, `mobile primary ${id} is not a destination`)
      if (primaries.has(id)) add(mp, `duplicate mobile primary ${id}`)
      primaries.add(id)
    }
    if (mode.status === "planned" || mode.status === "retired") {
      if (mode.ready.web || mode.ready.mobile)
        add(mp, `${mode.status} mode cannot be platform-ready`)
    }
    if (mode.layout === "pos" && mode.viewerDefaultAccess)
      add(mp, "a pos layout mode must not default to Viewer access")
  }
  for (const g of globals) checkDestination(`global:${g.id}`, g)
  return out
}
