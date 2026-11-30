import { ODOO_PROFILE } from "./odoo.js"
import { QUICKBOOKS_ONLINE_PROFILE } from "./quickbooks-online.js"
import type { CompatibilityProfile } from "./types.js"
import { ZOHO_BOOKS_PROFILE } from "./zoho-books.js"

const PROFILES: Readonly<Record<string, CompatibilityProfile>> = {
  quickbooks: QUICKBOOKS_ONLINE_PROFILE,
  zoho: ZOHO_BOOKS_PROFILE,
  odoo: ODOO_PROFILE,
}

/**
 * Header names to use as "verified" suggestions (mapping suggest.ts, confidence 95) for a source
 * system and entity. Only fields whose header text was seen in a vendor sample or a vendor table
 * count. A field that the documentation merely names is left out, so an unconfirmed header is never
 * auto-applied as if it were official. Generic and unknown systems give an empty map.
 */
export function profileHeaderNames(system: string, entity: string): Record<string, string[]> {
  const entityProfile = PROFILES[system]?.entities[entity]
  const out: Record<string, string[]> = {}
  for (const f of entityProfile?.fields ?? []) {
    if (f.target === null || f.headerSeen === "documentation") continue
    ;(out[f.target] ??= []).push(f.name)
  }
  return out
}
