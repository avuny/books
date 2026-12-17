// UI + validation only. No i18n, API, auth or navigation knowledge.

/**
 * The saved-mode preference (#622 slice 4, scope items 6–8).
 *
 * The last mode a member explicitly chose, remembered per member + organization on this
 * device (localStorage, like theme and language). It is a preference, never authorization:
 * it only ever becomes the `mode` request on the workspace query, and the server re-filters
 * every request by assignment, entitlement and permission, answering with the mode it
 * actually selected. A saved mode that was deleted, retired, unassigned or unauthorized
 * therefore resolves server-side to the primary application's configured fallback.
 *
 * Rules pinned here, each with a test:
 * - Keyed by member + org, so a shared device never leaks one member's mode to another and
 *   switching organization never carries a mode across. No member id, no read or write —
 *   there is no unkeyed fallback key.
 * - POS is never persisted: choosing the register navigates there but keeps the previous
 *   preference, and a stored `pos` (tampered or legacy) is stale — cleared, never requested.
 * - Storage is best-effort: private mode and quota errors are swallowed, never thrown into
 *   the shell. A broken preference must not break navigation.
 */

/** The register mode id. Entered explicitly, never restored or fallen back into. */
export const POS_MODE_ID = "pos"

export type ModePreferenceStorage = Pick<
  Storage,
  "getItem" | "setItem" | "removeItem"
>

/** Versioned so a future shape change can migrate instead of misreading old values. */
export function modePreferenceKey(memberId: string, orgId: string): string {
  return `avuny:mode-pref:v1:${memberId}:${orgId}`
}

export function readSavedMode(
  storage: ModePreferenceStorage | null | undefined,
  memberId: string | undefined,
  orgId: string
): string | undefined {
  if (!storage || !memberId) return undefined
  try {
    const saved = storage.getItem(modePreferenceKey(memberId, orgId))
    if (!saved) return undefined
    if (saved === POS_MODE_ID) {
      // A stored register is stale by definition: clear it rather than requesting it forever.
      storage.removeItem(modePreferenceKey(memberId, orgId))
      return undefined
    }
    return saved
  } catch {
    return undefined
  }
}

/**
 * Remember an explicit in-app selection. Returns whether anything was written: POS and
 * empty selections write nothing and keep the previous preference.
 */
export function writeSavedMode(
  storage: ModePreferenceStorage | null | undefined,
  memberId: string | undefined,
  orgId: string,
  modeId: string
): boolean {
  if (!storage || !memberId || !modeId || modeId === POS_MODE_ID) return false
  try {
    storage.setItem(modePreferenceKey(memberId, orgId), modeId)
    return true
  } catch {
    return false
  }
}

export function clearSavedMode(
  storage: ModePreferenceStorage | null | undefined,
  memberId: string | undefined,
  orgId: string
): void {
  if (!storage || !memberId) return
  try {
    storage.removeItem(modePreferenceKey(memberId, orgId))
  } catch {
    // Best-effort: a preference that cannot be cleared is re-requested and the server
    // falls back again; that is annoying, never incorrect.
  }
}

export type RequestedModeSource = "url" | "saved" | "none"

export type RequestedMode = {
  mode: string | undefined
  source: RequestedModeSource
}

/**
 * Which mode to request, highest precedence first: an explicit `?mode=` on the canonical
 * workspace route (deep link, bookmark, refresh) beats the saved preference, which beats
 * asking for nothing and letting the server answer with its primary default. A saved POS
 * is ignored here too, as defence in depth behind `readSavedMode`.
 */
export function resolveRequestedMode(input: {
  urlMode: string | undefined
  savedMode: string | undefined
}): RequestedMode {
  if (input.urlMode) return { mode: input.urlMode, source: "url" }
  if (input.savedMode && input.savedMode !== POS_MODE_ID)
    return { mode: input.savedMode, source: "saved" }
  return { mode: undefined, source: "none" }
}

/**
 * Whether a workspace response proves the saved preference stale: the request came from
 * the preference and the server selected something else (its `fallbackApplied`, or simply
 * a different selected mode). The preference is then cleared — never overwritten with the
 * fallback, which would cement a mode the member did not choose. A URL request proving
 * stale clears nothing: a shared deep link must not rewrite the recipient's preference.
 */
export function savedModeIsStale(input: {
  requested: RequestedMode
  fallbackApplied: boolean
  selectedModeId: string
}): boolean {
  if (input.requested.source !== "saved" || !input.requested.mode) return false
  return input.fallbackApplied || input.selectedModeId !== input.requested.mode
}
