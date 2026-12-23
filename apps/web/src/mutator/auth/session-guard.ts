import { announceSessionExpired } from "./session-notice"
import { refreshAccessToken } from "./refresh-token"
import { tokenStorage } from "./token-storage"

/** Seconds of clock skew tolerated before a token counts as expired. */
const EXPIRY_SKEW_SECONDS = 30

type JwtPayload = { exp?: number }

function readExpiry(token: string): number | null {
  const payload = token.split(".")[1]
  if (!payload) return null
  try {
    const base64 = payload.replace(/-/g, "+").replace(/_/g, "/")
    const padded = base64.padEnd(
      base64.length + ((4 - (base64.length % 4)) % 4),
      "="
    )
    const json = JSON.parse(atob(padded)) as JwtPayload
    return typeof json.exp === "number" ? json.exp : null
  } catch {
    return null
  }
}

/**
 * Whether the access token is still inside its `exp`.
 *
 * A token this cannot read (no `exp`, opaque, malformed) counts as fresh: the guard exists to catch
 * a session that has gone stale, not to invent an expiry the token never stated. A token that is
 * unreadable but genuinely dead still reaches the server and fails there, which is the path that
 * already works.
 */
export function isAccessTokenFresh(token: string, now = Date.now()): boolean {
  const expiry = readExpiry(token)
  if (expiry === null) return true
  return expiry - EXPIRY_SKEW_SECONDS > Math.floor(now / 1000)
}

let inFlightRefresh: Promise<string> | null = null

function refreshOnce(): Promise<string> {
  if (!inFlightRefresh) {
    inFlightRefresh = refreshAccessToken().finally(() => {
      inFlightRefresh = null
    })
  }
  return inFlightRefresh
}

/**
 * Before a request that commits work: is this session still alive?
 *
 * The state #1555's warm-cache case describes is a stale token with a refresh cookie that is gone,
 * so the question is not "is the token past its exp" - a working tab refreshes on the way through
 * and would be mislabelled by that - but "can this session still be revived".
 *
 * - no token: the user is signed out, which is not this guard's business. The request goes out and
 *   the existing 401 path handles it; this also keeps the guard off the sign-in screen.
 * - token inside its exp: nothing to do, and no request is made.
 * - token past its exp: refresh first. Success means the write goes out with a fresh token;
 *   failure means the session is over, so the same notice #1555 introduced is raised and the
 *   caller stops before sending anything, leaving the form's values untouched.
 *
 * Returns false only when the session could not be revived; the notice has been raised by then and
 * the dead token has been cleared, so the sign-in the notice asks for is not cancelled by this guard.
 */
export async function ensureLiveSession(): Promise<boolean> {
  const token = tokenStorage.getAccessToken()
  if (!token) return true
  if (isAccessTokenFresh(token)) return true
  try {
    await refreshOnce()
    return true
  } catch {
    // Drop the dead token, as the response path does (#1555). Without this the guard keeps seeing a
    // stale token and cancelling every later write - including the sign-in POST the notice just
    // told the user to make, which is the recovery step this whole check exists to protect (#1578
    // review, agent-006). With the token gone the next write is a signed-out request, which the
    // guard leaves alone.
    tokenStorage.removeAccessToken()
    announceSessionExpired()
    return false
  }
}
