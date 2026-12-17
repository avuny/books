// Composition only: location + member + saved preference wired into one mode request.
import { useCallback, useEffect, useState } from "react"
import { useLocation } from "@tanstack/react-router"

import {
  clearSavedMode,
  modePreferenceKey,
  readSavedMode,
  requestedModeFromLocation,
  resolveRequestedMode,
  savedModeIsStale,
  writeSavedMode,
  type ModePreferenceStorage,
  type RequestedMode,
} from "../lib"
import type { ModeWorkspaceResponse } from "../types"
import { useModePreferenceMember } from "../workspace-api"

const browserStorage = (): ModePreferenceStorage | null => {
  try {
    return typeof window === "undefined" ? null : window.localStorage
  } catch {
    return null
  }
}

export type UseRequestedMode = {
  /** The mode to request from the server, and where the request came from. */
  requested: RequestedMode
  /**
   * False while the member (and therefore the preference key) is still loading and the
   * URL names no mode. Consumers hold the workspace query back until ready, so the shell
   * never fetches the server default first and then the member's saved mode. A URL mode
   * is ready immediately: a deep link never waits on the preference.
   */
  ready: boolean
  /** Remember an explicit in-app selection. POS writes nothing, by design. */
  saveMode: (modeId: string) => void
  /**
   * Clear a preference the server proved stale, keeping this mount's request unchanged:
   * the fallback notice the member is reading must not vanish because the storage entry
   * behind it was cleaned up. The next load asks for nothing and gets the server default.
   */
  clearStaleSavedMode: () => void
}

/**
 * The one derivation of "which mode do we ask for" (#622 slice 4), shared by the switcher,
 * the sidebar, the settled marker and the workspace page so their workspace queries dedupe
 * instead of diverging. Precedence: explicit `?mode=` on the canonical workspace route,
 * then the member's saved preference for this org, then no request (server default).
 *
 * Nothing here writes the preference except `saveMode`, which only explicit in-app
 * selection calls — never a fallback render, never arrival via a shared deep link.
 */
export function useRequestedMode(
  orgId: string,
  urlModeOverride?: string
): UseRequestedMode {
  const location = useLocation()
  const member = useModePreferenceMember()
  const urlMode =
    urlModeOverride ??
    requestedModeFromLocation(
      location.pathname,
      location.search as Record<string, unknown>
    )
  const preferenceKey = member.memberId
    ? modePreferenceKey(member.memberId, orgId)
    : undefined

  // A mode saved or cleared-stale during this mount is held so this mount's request stays
  // stable; other mounts and tabs read storage fresh. Cross-tab selection arrives through
  // the storage event (theme-provider precedent) and simply re-renders this hook.
  const [held, setHeld] = useState<{ key: string; mode: string } | undefined>()
  const [, setStorageTick] = useState(0)
  useEffect(() => {
    if (!preferenceKey) return
    const onStorage = (event: StorageEvent) => {
      if (event.key === preferenceKey && event.newValue)
        setStorageTick((tick) => tick + 1)
    }
    window.addEventListener("storage", onStorage)
    return () => window.removeEventListener("storage", onStorage)
  }, [preferenceKey])

  const savedMode =
    held && held.key === preferenceKey
      ? held.mode
      : readSavedMode(browserStorage(), member.memberId, orgId)
  const ready = urlMode !== undefined || !member.isPending
  const requested = ready
    ? resolveRequestedMode({ urlMode, savedMode })
    : { mode: undefined, source: "none" as const }

  const saveMode = useCallback(
    (modeId: string) => {
      if (
        writeSavedMode(browserStorage(), member.memberId, orgId, modeId) &&
        preferenceKey
      )
        setHeld({ key: preferenceKey, mode: modeId })
    },
    [member.memberId, orgId, preferenceKey]
  )

  const clearStaleSavedMode = useCallback(() => {
    if (requested.source !== "saved" || !requested.mode || !preferenceKey)
      return
    clearSavedMode(browserStorage(), member.memberId, orgId)
    setHeld({ key: preferenceKey, mode: requested.mode })
  }, [requested.source, requested.mode, member.memberId, orgId, preferenceKey])

  return { requested, ready, saveMode, clearStaleSavedMode }
}

/**
 * Clear the saved preference once a successful workspace response proves it stale.
 * Transient errors clear nothing: only the server saying "that mode is not available"
 * proves staleness. Every consumer calls this; clearing is idempotent, and each mount
 * holds its own request steady (see `clearStaleSavedMode`).
 */
export function useClearStaleSavedMode(
  mode: UseRequestedMode,
  data: ModeWorkspaceResponse | undefined
): void {
  const { requested, clearStaleSavedMode } = mode
  const fallbackApplied = data?.fallbackApplied
  const selectedModeId = data?.selectedModeId
  useEffect(() => {
    if (fallbackApplied === undefined || selectedModeId === undefined) return
    if (savedModeIsStale({ requested, fallbackApplied, selectedModeId }))
      clearStaleSavedMode()
  }, [requested, fallbackApplied, selectedModeId, clearStaleSavedMode])
}
