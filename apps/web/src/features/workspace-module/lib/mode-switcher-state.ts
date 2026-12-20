// UI + validation only. No i18n, API, auth or navigation knowledge.
import type { ModeWorkspaceResponse } from "../types"
import type { RouteModeState } from "./mode-route"
import { POS_MODE_ID } from "./mode-preference"

export type ModeSwitcherOption = {
  modeId: string
  label: string
  applicationKey: string
  active: boolean
}

export type ModeSwitcherState =
  | { visible: false }
  | {
      visible: true
      /**
       * True on a shell route or a route in no mode (#1866): the page belongs
       * to no mode, so nothing is selected rather than the remembered mode
       * being named for a page it does not contain.
       */
      outsideMode: boolean
      selectedModeId: string | null
      selectedLabel: string | null
      options: ModeSwitcherOption[]
    }

/**
 * What the shell switcher may show, from the server's workspace response alone (#622 slice 1).
 *
 * The response is already filtered by assignment, readiness, entitlement and permission, so the
 * switcher never decides which modes exist: no response, or a response with no available mode,
 * renders nothing rather than an empty control that reads as a broken shell. The selected mode is
 * the one the server selected, never the one the client asked for — unless the current route
 * says otherwise (#1809, #1866): a route a mode owns selects that mode, and a shell or
 * no-mode route selects none. No route state (no response to derive one from, or a path
 * outside the organization shell) keeps the server selection.
 */
export function modeSwitcherState(
  data: ModeWorkspaceResponse | undefined,
  routeState?: RouteModeState
): ModeSwitcherState {
  if (!data || data.availableModes.length === 0) return { visible: false }

  const options = (activeModeId: string | null): ModeSwitcherOption[] =>
    data.availableModes.map((mode) => ({
      modeId: mode.modeId,
      label: mode.label,
      applicationKey: mode.applicationKey,
      active: mode.modeId === activeModeId,
    }))

  if (routeState && routeState.kind !== "mode") {
    return {
      visible: true,
      outsideMode: true,
      selectedModeId: null,
      selectedLabel: null,
      options: options(null),
    }
  }

  // The server's selection wins, including an explicit POS selection. Only when the selected
  // id is not offered at all does the client pick — and then never POS while another mode
  // exists (#622 slice 4, mirroring the server resolver): a malformed response must not
  // invent a register landing the server did not make. POS-only still shows, selected.
  // A deep link into another mode's route shows that mode (#1809): the route-owning
  // mode derived from this same response wins over the remembered selection, so the
  // control never names a mode that does not contain the page on screen.
  const routeModeId =
    routeState?.kind === "mode" ? routeState.modeId : undefined
  const selected =
    data.availableModes.find((mode) => mode.modeId === routeModeId) ??
    data.availableModes.find((mode) => mode.modeId === data.selectedModeId) ??
    data.availableModes.find((mode) => mode.modeId !== POS_MODE_ID) ??
    data.availableModes[0]

  return {
    visible: true,
    outsideMode: false,
    selectedModeId: selected.modeId,
    selectedLabel: selected.label,
    options: options(selected.modeId),
  }
}

/**
 * The mode a shell URL is asking for, when it asks for one.
 *
 * Only the workspace route carries a mode request; everywhere else the shell asks for none and the
 * server answers with the primary application's default. A mode in any other URL is not a request
 * this switcher may honour, because the mode is a preference, never an authority.
 */
export function requestedModeFromLocation(
  pathname: string,
  search: Record<string, unknown>
): string | undefined {
  if (!pathname.endsWith("/workspace")) return undefined
  const mode = search.mode
  return typeof mode === "string" && mode.length > 0 ? mode : undefined
}
