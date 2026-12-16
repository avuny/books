import { toast } from "sonner"

import i18n from "@/i18n/i18n"

let sessionExpiredNoticeShown = false

/** Called by the response path once a request succeeds again, so a new session can be announced. */
export function resetSessionExpiredNotice() {
  sessionExpiredNoticeShown = false
}

/**
 * Routes whose audience is people who are not signed in, or never were (#1643).
 *
 * The landing page asks for the current user on every visit, so a signed-out visitor gets a 401,
 * the refresh behind it also fails, and the expiry notice used to appear on a page whose whole
 * audience has no session. Telling a first-time visitor their session expired is simply wrong. The
 * same is true of the sign-in, sign-up and password-recovery screens, and of an invitation link
 * opened by someone who has not signed in yet.
 */
const PUBLIC_PATH_PREFIXES = ["/auth", "/invitations"] as const

/** Exported for the unit test. */
export function isPublicPath(pathname: string): boolean {
  if (pathname === "/" || pathname === "") return true
  return PUBLIC_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )
}

/** The route the browser is on right now, or "" outside a browser. */
export function currentPathname(): string {
  return typeof window === "undefined" ? "" : window.location.pathname
}

/** The two requests the app makes to find out whether anyone is signed in. */
function isSessionProbe(url: string | undefined): boolean {
  if (!url) return false
  return url.includes("/users/me") || url.includes("/auth/refresh")
}

/**
 * Tell the user the session is over, once per expiry (#1555).
 *
 * One notice per expiry, not one per failed request: an expired tab usually has several queries in
 * flight at once, and a burst of identical toasts reads as a broken app rather than a clear one.
 *
 * `issuedOnPublicRoute` is where the failing request was *sent from*, not where the app happens to
 * be when the failure lands. That distinction is the whole fix (#1643): when a session lapses
 * inside the app the guard may already have redirected to sign-in by the time the 401 arrives, and
 * suppressing on the current route would swallow the notice the user needs. A request that was
 * sent from a public page belongs to someone who was not signed in, and stays silent.
 */
export function announceSessionExpired(
  options: { issuedOnPublicRoute?: boolean; requestUrl?: string } = {}
) {
  // Only the bootstrap session probe is exempt, and only when it was sent from a public page.
  // Anything else that fails - a list, a save, a picker - keeps the notice, which is the #1555
  // behaviour and the reason this is a narrow exemption rather than a rule about routes.
  if (options.issuedOnPublicRoute && isSessionProbe(options.requestUrl)) return
  if (sessionExpiredNoticeShown) return
  sessionExpiredNoticeShown = true
  toast.error(i18n.t("session.expired", { ns: "common" }))
}
