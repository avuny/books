import { getRequestLocale } from "@avuny/hono"

import { trans } from "./intl/i18next.js"

/**
 * Localized message for a hand-built entitlement refusal (#1219). The gates
 * return c.json directly, bypassing handleResult's errorTrans, so they resolve
 * `entitlement:errors.<CODE>` themselves; the English sentence stays the
 * fallback for a locale or key the bundle does not carry.
 */
export function entitlementRefusalMessage(
  code: string,
  fallback: string
): string {
  const key = `entitlement:errors.${code}`
  const message = trans({ lang: getRequestLocale() })(key)
  return message && message !== key ? message : fallback
}
