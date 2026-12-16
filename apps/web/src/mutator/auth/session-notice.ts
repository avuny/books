import { toast } from "sonner"

import i18n from "@/i18n/i18n"
import { tokenStorage } from "./token-storage"

let sessionExpiredNoticeShown = false

/** Called by the response path once a request succeeds again, so a new session can be announced. */
export function resetSessionExpiredNotice() {
  sessionExpiredNoticeShown = false
}

/**
 * Tell the user the session is over, once per expiry (#1555).
 *
 * One notice per expiry, not one per failed request: an expired tab usually has several queries in
 * flight at once, and a burst of identical toasts reads as a broken app rather than a clear one.
 *
 * Silent when this tab never held a session (#1643). The public landing page asks for the current
 * user on every visit; for someone who never signed in that request answers 401, the refresh also
 * answers 401, and announcing an expiry there tells a first-time visitor they lost something they
 * never had. A tab that signed in earlier and has since lost its token is a different state - that
 * one still gets the notice, which is the whole point of #1555.
 */
export function announceSessionExpired() {
  if (!tokenStorage.hasEverHadSession()) return
  if (sessionExpiredNoticeShown) return
  sessionExpiredNoticeShown = true
  toast.error(i18n.t("session.expired", { ns: "common" }))
}
