// UI + validation only. No i18n, API, auth or navigation knowledge.
import type { ModeWorkspaceResponse, WorkspaceDestination } from "../types"
import type { RouteModeState } from "./mode-route"
import { POS_MODE_ID } from "./mode-preference"

export type ModeSidebarItem = {
  key: string
  label: string
  route: string
  locked?: { module: string; plan?: string }
}

export type ModeSidebarSection = {
  key: string
  label: string
  items: ModeSidebarItem[]
}

export type ModeSidebarState =
  | { source: "legacy" }
  | { source: "mode"; selectedModeId: string; sections: ModeSidebarSection[] }
  /** A shell route (#1866): the global destinations, and no mode's sections. */
  | { source: "shell"; items: ModeSidebarItem[] }
  /** A route in no mode and no global (#1866): nothing mode-shaped to show. */
  | { source: "none" }

const toItem = (destination: WorkspaceDestination): ModeSidebarItem => ({
  key: destination.key,
  label: destination.label,
  route: destination.route,
  ...(destination.locked ? { locked: destination.locked } : {}),
})

/**
 * Which navigation source the organization sidebar renders (#622 slice 2).
 *
 * The workspace response is already filtered server-side by published assignment, catalog
 * readiness, entitlement and permission, and its composition order is deterministic, so this
 * mapper never re-filters or re-sorts: the selected mode's sections render in response order,
 * exactly as sent. A locked destination is carried as signpost data; the component decides
 * where a signpost leads, and it never opens the destination.
 *
 * The current route can move the sidebar off the server-selected mode (#1809, #1866): a route
 * another mode owns shows that mode's sections, a shell route shows the global destinations
 * instead of any mode's, and a route in no mode shows nothing mode-shaped rather than the
 * remembered mode's sections for a page they do not contain. No route state keeps the server
 * selection.
 *
 * No response (still loading is the component's skeleton, an error is passed as undefined) or
 * a response with no available mode — an organization with no published assignment, or a member
 * with no mode access — falls back to the legacy sidebar source, because a sidebar cannot hide
 * the way the mode switcher can: navigation must keep working. `fallbackApplied` changes
 * nothing here; the sidebar shows the mode the server selected, and the workspace page already
 * carries the explanatory copy.
 */
export function modeSidebarState(
  data: ModeWorkspaceResponse | undefined,
  routeState?: RouteModeState
): ModeSidebarState {
  if (!data || data.availableModes.length === 0) return { source: "legacy" }

  if (routeState?.kind === "shell")
    return { source: "shell", items: data.globals.map(toItem) }
  if (routeState?.kind === "none") return { source: "none" }

  // Server selection wins, explicit POS included. The client-side pick for a selected id
  // that is not offered never lands in POS while another mode exists (#622 slice 4,
  // mirroring the server resolver); POS-only still renders its sections.
  // Same route-ownership override as the switcher (#1809): a deep link into another
  // mode's page shows that mode's sections, so the page is findable in the sidebar
  // being shown. One derivation, so control and sidebar cannot disagree.
  const routeModeId =
    routeState?.kind === "mode" ? routeState.modeId : undefined
  const selected =
    data.availableModes.find((mode) => mode.modeId === routeModeId) ??
    data.availableModes.find((mode) => mode.modeId === data.selectedModeId) ??
    data.availableModes.find((mode) => mode.modeId !== POS_MODE_ID) ??
    data.availableModes[0]

  return {
    source: "mode",
    selectedModeId: selected.modeId,
    sections: selected.sections.map((section) => ({
      key: section.key,
      label: section.label,
      items: section.destinations.map(toItem),
    })),
  }
}
