// UI + validation only. No i18n, API, auth or navigation knowledge.
import type { ModeWorkspaceResponse } from "../types"
import { activeMode } from "./mode-route"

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

  // One shared pick with the sidebar and the layout frame (`activeMode`):
  // route-owning mode (#1809), then the server selection, then the never-POS
  // client pick, so the control never names a mode the shell is not showing.
  const selected = activeMode(data, routeModeId)
  if (!selected) return { visible: false }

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
