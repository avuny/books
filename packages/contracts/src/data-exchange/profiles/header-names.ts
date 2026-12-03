import { LAYOUT_3_PROFILE } from "./layout-3.js"
import { LAYOUT_1_PROFILE } from "./layout-1.js"
import type { CompatibilityProfile } from "./types.js"
import { LAYOUT_2_PROFILE } from "./layout-2.js"

const PROFILES: Readonly<Record<string, CompatibilityProfile>> = {
  layout_1: LAYOUT_1_PROFILE,
  layout_2: LAYOUT_2_PROFILE,
  layout_3: LAYOUT_3_PROFILE,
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
