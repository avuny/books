import type { Localized } from "../modules/registry.js"
import type { ModuleKey } from "../modules/derive.js"
import type { PermissionKey } from "../role/permission-catalog.js"
import type {
  GlobalDestinationId,
  ModeId,
  ModeLayout,
  ModeOfflineKind,
  ModeStatus,
} from "./constants.js"

/** Explicit per platform. Omission is a type error: nothing is ready by default. */
export interface ModePlatformReadiness {
  web: boolean
  mobile: boolean
}

export interface ModeSectionDef {
  /** Unique inside the mode. */
  id: string
  label: Localized
}

interface DestinationBase {
  label: Localized
  icon: string
  /** Org-relative canonical route. The business route never depends on the active mode. */
  route: string
  /** Owning business resource. The product suite is derived from `MODULES[module].product`. */
  module: ModuleKey
  /** Page-opening permission keys, OR semantics. Each key must belong to `module`. */
  permissionKeys: readonly PermissionKey[]
  /** True only when the page, its data and its tests exist for that platform. */
  ready: ModePlatformReadiness
  /** Existing `feature.*` keys the destination needs, enforced as a navigation filter only. */
  requiredFeatures?: readonly string[]
  offline?: ModeOfflineKind
}

export interface ModeDestinationDef extends DestinationBase {
  /** Unique across all modes, `<mode>.<name>`. */
  id: string
  section: string
  /** The automatic landing target when a link points at this resource. One per resource. */
  primaryForModule?: boolean
}

export interface GlobalDestinationDef extends DestinationBase {
  id: GlobalDestinationId
}

export interface AppModeDef {
  id: ModeId
  label: Localized
  description: Localized
  icon: string
  order: number
  status: ModeStatus
  layout: ModeLayout
  ready: ModePlatformReadiness
  /** Destination ID opened first. Falls back to the first released destination. */
  home: string
  sections: readonly ModeSectionDef[]
  destinations: readonly ModeDestinationDef[]
  /** Phone bottom navigation, at most five, each a destination of this mode. */
  mobilePrimaryDestinationIds: readonly string[]
  /** Viewer role gets access to this mode by default (POS: false). */
  viewerDefaultAccess: boolean
}
