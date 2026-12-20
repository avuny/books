// UI + validation only. No i18n, API, auth or navigation knowledge.
import type { ModeWorkspaceResponse } from "../types"
import { activeMode } from "./mode-route"
import type { RouteModeState } from "./mode-route"
import type { ModeSidebarSection } from "./mode-sidebar-state"

export type ModeFrameState =
  | { frame: "standard" }
  | {
      frame: "pos"
      modeId: string
      label: string
      sections: ModeSidebarSection[]
    }

/**
 * Which shell frame the organization layout renders (#624 shell slice 1).
 *
 * The workspace response already carries each mode's stored `layout`, filtered
 * server-side by assignment, readiness, entitlement and permission, so this
 * mapper never decides which modes exist: it only reads the active mode's
 * layout. The active mode is the same pick the switcher and sidebar make
 * (`activeMode`: route-owning mode, then the server selection, then the
 * never-POS client pick), so the frame can never disagree with the control
 * that names the mode — a deep link into a POS page gets the register frame,
 * a deep link out of POS to a standard page restores the standard shell, and
 * a shell or no-mode route (#1866) is standard even when POS is the
 * remembered selection, because that page belongs to no mode.
 *
 * `frame: "pos"` only when the active mode's layout is exactly `"pos"`. The
 * layout travels as a plain string, so a missing or unknown value (an older
 * server, a hand-built mock, a future layout this shell does not know) keeps
 * the standard frame rather than inventing a register. No response (still
 * loading, or an error passed as undefined) or no available mode is standard
 * too: the legacy shell keeps working, mirroring `modeSidebarState`.
 *
 * Sections keep the sidebar item shape and response order, locked
 * destinations carried as signpost data; the component decides where a
 * signpost leads, and it never opens the destination.
 */
export function modeFrameState(
  data: ModeWorkspaceResponse | undefined,
  routeState?: RouteModeState
): ModeFrameState {
  const selected = activeMode(data, routeState)
  if (!selected || selected.layout !== "pos") return { frame: "standard" }

  return {
    frame: "pos",
    modeId: selected.modeId,
    label: selected.label,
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
