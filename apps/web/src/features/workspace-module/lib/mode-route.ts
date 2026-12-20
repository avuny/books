// UI + validation only. No i18n, API, auth or navigation knowledge.
import type { ModeWorkspaceResponse, WorkspaceMode } from "../types"
import { POS_MODE_ID } from "./mode-preference"

/**
 * The mode the shell is showing, from the server's workspace response alone.
 *
 * One derivation for the switcher, the sidebar and the layout frame (#624
 * shell slice 1), so the three can never name different modes. Precedence:
 * the route-owning mode (`routeModeState`, #1809) wins, so a deep link into
 * another mode's page shows that mode; then the server's selection, explicit
 * POS included. Only when the selected id is not offered at all does the
 * client pick — and then never POS while another mode exists (#622 slice 4,
 * mirroring the server resolver): a malformed response must not invent a
 * register landing the server did not make. POS-only still shows, selected.
 * A shell or no-mode route (#1866) has no active mode at all: the page
 * belongs to no mode, so neither the switcher nor the frame may name the
 * remembered one. No response, or a response with no available mode, has no
 * active mode either; no route state keeps the server selection.
 */
export function activeMode(
  data: ModeWorkspaceResponse | undefined,
  routeState?: RouteModeState
): WorkspaceMode | undefined {
  if (!data || data.availableModes.length === 0) return undefined
  if (routeState && routeState.kind !== "mode") return undefined
  const routeModeId = routeState?.modeId
  return (
    data.availableModes.find((mode) => mode.modeId === routeModeId) ??
    data.availableModes.find((mode) => mode.modeId === data.selectedModeId) ??
    data.availableModes.find((mode) => mode.modeId !== POS_MODE_ID) ??
    data.availableModes[0]
  )
}

/**
 * Where the current route sits relative to the modes (#1866).
 *
 * - `mode`: a mode owns the route, so the shell names that mode.
 * - `shell`: the route belongs to the organization shell itself — the
 *   workspace, the organization root, or a global destination (settings and
 *   the like) — so no mode is selected and the sidebar shows the globals.
 * - `none`: the route is in no mode and is no global either, so no mode is
 *   selected and the sidebar shows nothing mode-shaped.
 */
export type RouteModeState =
  { kind: "mode"; modeId: string } | { kind: "shell" } | { kind: "none" }

/**
 * Which mode owns the current route, if any (#1809, #1866).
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
 * - A mode that owns the route wins over a global destination on the same
 *   route: the page is findable in that mode's sidebar.
 * - Otherwise the organization root (`/`), the workspace itself
 *   (`/workspace`), and any global destination route (matched on a segment
 *   boundary, except a global `/`, which matches only exactly `/`) are shell
 *   routes; anything else is in no mode at all (`none`). Neither keeps the
 *   remembered mode selected (#1866).
 * - One exception (#624 shell slice 1, extended by #1917): entering a mode
 *   through its workspace URL (`/workspace?mode=<id>`, the switcher's own
 *   entry route and the post-creation landing) is entering that mode, not a
 *   shell landing, so the sidebar, switcher and frame must name it — the
 *   register frame for a pos-layout mode, the mode's sections otherwise.
 *   Only an explicit URL request the server actually honoured counts —
 *   `explicitModeId` is the `?mode=` request alone, never a saved
 *   preference or the server default, and the selected mode must be that
 *   mode. A remembered or fallback selection on bare `/workspace`, the
 *   organization root and global destinations stay shell (#1866).
 *
 * Undefined when there is no response, no available mode, or the path is not
 * org-relative: the shell then keeps the server selection, as before.
 */
export function routeModeState(
  data: ModeWorkspaceResponse | undefined,
  orgRelativePath: string,
  explicitModeId?: string
): RouteModeState | undefined {
  if (!data || data.availableModes.length === 0) return undefined
  const path = normalizeRoutePath(orgRelativePath)
  if (!path) return undefined

  const modeId = modeIdOwningRoute(data, path)
  if (modeId) return { kind: "mode", modeId }

  if (
    path === "/workspace" &&
    explicitModeId &&
    !data.fallbackApplied &&
    data.selectedModeId === explicitModeId &&
    data.availableModes.some((mode) => mode.modeId === explicitModeId)
  )
    return { kind: "mode", modeId: explicitModeId }

  if (path === "/" || path === "/workspace") return { kind: "shell" }
  const isGlobal = data.globals.some((destination) => {
    const route = normalizeRoutePath(destination.route)
    if (!route) return false
    // A global `/` is the organization root only; it must not claim every
    // route under it the way a segment-boundary prefix match would.
    if (route === "/") return path === "/"
    return path === route || path.startsWith(`${route}/`)
  })
  return isGlobal ? { kind: "shell" } : { kind: "none" }
}

/** The mode owning the route, or undefined when no mode does. */
export function modeIdForRoute(
  data: ModeWorkspaceResponse | undefined,
  orgRelativePath: string
): string | undefined {
  const state = routeModeState(data, orgRelativePath)
  return state?.kind === "mode" ? state.modeId : undefined
}

function modeIdOwningRoute(
  data: ModeWorkspaceResponse,
  path: string
): string | undefined {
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

/**
 * The mode a post-creation landing enters (#1917, ruling option (a)): the
 * landing arrives at `/workspace?landing=default` naming no mode, the server
 * answers with its selected default, and the landing then routes into that
 * mode explicitly (`?mode=<selected>`) so the shell names it and its
 * sections — catalog included — are present with no by-hand switch. Bare
 * shell routes keep #1866 semantics; this helper only answers for the
 * landing arrival. Undefined when not landing, when a mode was already
 * requested, or when the server selected no available mode (the workspace
 * empty state then stands, no mode invented client-side).
 */
export function defaultLandingMode(
  data: ModeWorkspaceResponse | undefined,
  landing: boolean,
  requestedMode: string | undefined
): string | undefined {
  if (!landing || requestedMode || !data) return undefined
  return data.availableModes.some((mode) => mode.modeId === data.selectedModeId)
    ? data.selectedModeId
    : undefined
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

/** A path with trailing slashes trimmed, keeping `/` itself. */
function normalizeRoutePath(path: string): string | undefined {
  if (!path.startsWith("/")) return undefined
  const trimmed = path.length > 1 ? path.replace(/\/+$/, "") : path
  return trimmed === "" ? "/" : trimmed
}

/** As above, but `/` names no destination, so it normalizes away. */
function normalizePath(path: string): string | undefined {
  const normalized = normalizeRoutePath(path)
  return normalized === "/" ? undefined : normalized
}
