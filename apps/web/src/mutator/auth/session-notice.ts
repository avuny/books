import { toast } from "sonner"

import i18n from "@/i18n/i18n"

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
 */
export function announceSessionExpired() {
  if (sessionExpiredNoticeShown) return
  sessionExpiredNoticeShown = true
  toast.error(i18n.t("session.expired", { ns: "common" }))
}
