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
 * audience has no session. Telling a first-time visitor their session expired is simply wrong.
 * The same is true of the sign-in, sign-up and password-recovery screens, and of an invitation
 * link opened by someone who has not signed in yet.
 *
 * Everywhere else the notice stays: those are the screens a session can lapse on, which is the
 * case #1555 exists for.
 */
const PUBLIC_PATH_PREFIXES = ["/auth", "/invitations"] as const

/** Exported for the unit test. */
export function isPublicPath(pathname: string): boolean {
  if (pathname === "/" || pathname === "") return true
  return PUBLIC_PATH_PREFIXES.some(
    (prefix) => pathname === prefix || pathname.startsWith(`${prefix}/`)
  )
}

/**
 * Tell the user the session is over, once per expiry (#1555).
 *
 * One notice per expiry, not one per failed request: an expired tab usually has several queries in
 * flight at once, and a burst of identical toasts reads as a broken app rather than a clear one.
 * Silent on the public routes above (#1643).
 */
export function announceSessionExpired() {
  if (typeof window !== "undefined" && isPublicPath(window.location.pathname)) return
  if (sessionExpiredNoticeShown) return
  sessionExpiredNoticeShown = true
  toast.error(i18n.t("session.expired", { ns: "common" }))
}
