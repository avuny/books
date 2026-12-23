// Composition only: the browser's connectivity signal, nothing else.
import { useSyncExternalStore } from "react"

/**
 * Whether the browser currently believes it has a connection (#624 shell
 * slice 1, for the POS frame's status slot). This is the browser's own
 * signal (`navigator.onLine` plus the `online`/`offline` events), not a
 * server reachability probe: it can say online while the API is down, and
 * the copy built on it must not promise more than that — in particular it
 * never promises queued sales, because POS destinations are online-only.
 */

export function onlineStatusSnapshot(): boolean {
  return typeof navigator === "undefined" ? true : navigator.onLine
}

export function subscribeOnlineStatus(onChange: () => void): () => void {
  window.addEventListener("online", onChange)
  window.addEventListener("offline", onChange)
  return () => {
    window.removeEventListener("online", onChange)
    window.removeEventListener("offline", onChange)
  }
}

export function useOnlineStatus(): boolean {
  return useSyncExternalStore(
    subscribeOnlineStatus,
    onlineStatusSnapshot,
    () => true
  )
}
