// UI + validation only. No i18n, API, auth or navigation knowledge.
import type { ModeWorkspaceResponse, WorkspaceMode } from "../types"
import { POS_MODE_ID } from "./mode-preference"

/**
 * The mode the shell is showing, from the server's workspace response alone.
 *
 * One derivation for the switcher, the sidebar and the layout frame (#624
 * shell slice 1), so the three can never name different modes. Precedence:
 * the route-owning mode (`modeIdForRoute`, #1809) wins, so a deep link into
 * another mode's page shows that mode; then the server's selection, explicit
 * POS included. Only when the selected id is not offered at all does the
 * client pick — and then never POS while another mode exists (#622 slice 4,
 * mirroring the server resolver): a malformed response must not invent a
 * register landing the server did not make. POS-only still shows, selected.
 * No response, or a response with no available mode, has no active mode.
 */
export function activeMode(
  data: ModeWorkspaceResponse | undefined,
  routeModeId?: string
): WorkspaceMode | undefined {
  if (!data || data.availableModes.length === 0) return undefined
  return (
    data.availableModes.find((mode) => mode.modeId === routeModeId) ??
    data.availableModes.find((mode) => mode.modeId === data.selectedModeId) ??
    data.availableModes.find((mode) => mode.modeId !== POS_MODE_ID) ??
    data.availableModes[0]
  )
}

/**
 * Which mode owns the current route (#1809).
 *
 * The shell remembers the last mode the member chose, so a deep link into another
 * mode's page left the mode control and the sidebar naming the previous mode while
 * the page belonged to a different one. The workspace response already carries every
 * available mode with its sections and destination routes, filtered server-side by
 * assignment, entitlement and permission — so ownership is derived from that
 * response, never from trusting the URL: the path only says where the member is,
 * the server's response says which mode contains it.
 *
 * Rules, each pinned by a test:
 * - A destination owns its route and everything under it (`/customers` owns
 *   `/customers/<id>`), matched on a path-segment boundary so `/items` never
 *   claims `/items-archive`. The longest matching destination route wins.
 * - If the server-selected mode also owns the route, it stays selected: a route
 *   shared by two modes must not flip the shell away from the member's mode.
 * - A locked destination is a signpost, not a page, so it never claims ownership
 *   over an unlocked one; it only counts when nothing unlocked matches.
 * - A route in no mode (settings, profile, the workspace itself) returns
 *   undefined and the shell keeps the server selection.
 */
export function modeIdForRoute(
  data: ModeWorkspaceResponse | undefined,
  orgRelativePath: string
): string | undefined {
  if (!data || data.availableModes.length === 0) return undefined
  const path = normalizePath(orgRelativePath)
  if (!path) return undefined

  type Match = { modeId: string; routeLength: number; locked: boolean }
  const matches: Match[] = []
  for (const mode of data.availableModes) {
    for (const section of mode.sections) {
      for (const destination of section.destinations) {
        const route = normalizePath(destination.route)
        if (!route) continue
        if (path === route || path.startsWith(`${route}/`)) {
          matches.push({
            modeId: mode.modeId,
            routeLength: route.length,
            locked: Boolean(destination.locked),
          })
        }
      }
    }
  }
  if (matches.length === 0) return undefined

  const unlocked = matches.filter((match) => !match.locked)
  const pool = unlocked.length > 0 ? unlocked : matches
  const longest = Math.max(...pool.map((match) => match.routeLength))
  const best = pool.filter((match) => match.routeLength === longest)

  if (best.some((match) => match.modeId === data.selectedModeId))
    return data.selectedModeId
  return best[0]?.modeId
}

/** The org-relative path for a shell pathname, or undefined outside the org shell. */
export function orgRelativePath(
  pathname: string,
  orgId: string
): string | undefined {
  const prefix = `/organization/${orgId}`
  if (pathname === prefix) return "/"
  if (pathname.startsWith(`${prefix}/`)) return pathname.slice(prefix.length)
  return undefined
}

function normalizePath(path: string): string | undefined {
  if (!path.startsWith("/")) return undefined
  const trimmed = path.length > 1 ? path.replace(/\/+$/, "") : path
  return trimmed === "/" ? undefined : trimmed
}
