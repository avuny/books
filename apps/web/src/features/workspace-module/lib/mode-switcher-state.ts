// UI + validation only. No i18n, API, auth or navigation knowledge.
import type { ModeWorkspaceResponse } from "../types"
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
      selectedModeId: string
      selectedLabel: string
      options: ModeSwitcherOption[]
    }

/**
 * What the shell switcher may show, from the server's workspace response alone (#622 slice 1).
 *
 * The response is already filtered by assignment, readiness, entitlement and permission, so the
 * switcher never decides which modes exist: no response, or a response with no available mode,
 * renders nothing rather than an empty control that reads as a broken shell. The selected mode is
 * the one the server selected, never the one the client asked for.
 */
export function modeSwitcherState(
  data: ModeWorkspaceResponse | undefined,
  routeModeId?: string
): ModeSwitcherState {
  if (!data || data.availableModes.length === 0) return { visible: false }

  // The server's selection wins, including an explicit POS selection. Only when the selected
  // id is not offered at all does the client pick — and then never POS while another mode
  // exists (#622 slice 4, mirroring the server resolver): a malformed response must not
  // invent a register landing the server did not make. POS-only still shows, selected.
  // A deep link into another mode's route shows that mode (#1809): the route-owning
  // mode derived from this same response wins over the remembered selection, so the
  // control never names a mode that does not contain the page on screen.
  const selected =
    data.availableModes.find((mode) => mode.modeId === routeModeId) ??
    data.availableModes.find((mode) => mode.modeId === data.selectedModeId) ??
    data.availableModes.find((mode) => mode.modeId !== POS_MODE_ID) ??
    data.availableModes[0]

  return {
    visible: true,
    selectedModeId: selected.modeId,
    selectedLabel: selected.label,
    options: data.availableModes.map((mode) => ({
      modeId: mode.modeId,
      label: mode.label,
      applicationKey: mode.applicationKey,
      active: mode.modeId === selected.modeId,
    })),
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
