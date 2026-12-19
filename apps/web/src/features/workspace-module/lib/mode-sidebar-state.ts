// UI + validation only. No i18n, API, auth or navigation knowledge.
import type { ModeWorkspaceResponse } from "../types"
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

/**
 * Which navigation source the organization sidebar renders (#622 slice 2).
 *
 * The workspace response is already filtered server-side by published assignment, catalog
 * readiness, entitlement and permission, and its composition order is deterministic, so this
 * mapper never re-filters or re-sorts: the selected mode's sections render in response order,
 * exactly as sent. A locked destination is carried as signpost data; the component decides
 * where a signpost leads, and it never opens the destination.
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
  routeModeId?: string
): ModeSidebarState {
  if (!data || data.availableModes.length === 0) return { source: "legacy" }

  // Server selection wins, explicit POS included. The client-side pick for a selected id
  // that is not offered never lands in POS while another mode exists (#622 slice 4,
  // mirroring the server resolver); POS-only still renders its sections.
  // Same route-ownership override as the switcher (#1809): a deep link into another
  // mode's page shows that mode's sections, so the page is findable in the sidebar
  // being shown. One derivation, so control and sidebar cannot disagree.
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
      items: section.destinations.map((destination) => ({
        key: destination.key,
        label: destination.label,
        route: destination.route,
        ...(destination.locked ? { locked: destination.locked } : {}),
      })),
    })),
  }
}
