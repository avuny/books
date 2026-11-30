import { normalizeHeader } from "../mapping/fingerprint.js"
import { ODOO_PROFILE } from "./odoo.js"
import { QUICKBOOKS_ONLINE_PROFILE } from "./quickbooks-online.js"
import type { CompatibilityProfile } from "./types.js"
import { ZOHO_BOOKS_PROFILE } from "./zoho-books.js"

const VENDORS = {
  quickbooks: QUICKBOOKS_ONLINE_PROFILE,
  zoho: ZOHO_BOOKS_PROFILE,
  odoo: ODOO_PROFILE,
} as const satisfies Record<string, CompatibilityProfile>
type Vendor = keyof typeof VENDORS

/** Words too common to say anything about the source, even when a vendor uses them. */
const GENERIC = new Set(["name", "type", "description", "email", "phone", "rate", "code", "id", "external id", "company name"])

export type DetectionConfidence = "high" | "low" | "none"

export interface SourceDetection {
  /** "generic" unless the evidence is clear. Never a vendor on a single hint. */
  system: "generic" | Vendor
  confidence: DetectionConfidence
  /** Vendors with at least one matching vendor-only header, and the headers that matched. */
  evidence: Partial<Record<Vendor, string[]>>
  reason: "clear" | "single-hint" | "mixed" | "no-match"
}

/** Header texts a vendor's own sample or table showed (documentation-only names are excluded). */
function seenHeaders(profile: CompatibilityProfile, entity: string): Set<string> {
  const out = new Set<string>()
  for (const f of profile.entities[entity]?.fields ?? []) if (f.headerSeen !== "documentation") out.add(normalizeHeader(f.name))
  return out
}

/**
 * Guesses which system a file came from, from its column headers. Only headers that one vendor
 * shows and the others do not count, and generic words never count. A vendor is named only when two
 * or more vendor-only headers match and no other vendor matches; otherwise the answer is "generic"
 * and the caller says so. This is a suggestion for the user to confirm, never a silent decision.
 * Sheet names and file names are not used: no vendor document read so far confirms them.
 */
export function detectSourceSystem(headers: readonly string[], entity: string): SourceDetection {
  const file = new Set(headers.map(normalizeHeader).filter((h) => h !== ""))
  const seen = Object.fromEntries((Object.keys(VENDORS) as Vendor[]).map((v) => [v, seenHeaders(VENDORS[v], entity)])) as Record<Vendor, Set<string>>
  const evidence: Partial<Record<Vendor, string[]>> = {}
  for (const v of Object.keys(VENDORS) as Vendor[]) {
    const others = (Object.keys(VENDORS) as Vendor[]).filter((o) => o !== v)
    const unique = [...seen[v]].filter((h) => !GENERIC.has(h) && !others.some((o) => seen[o].has(h)))
    const hits = unique.filter((h) => file.has(h))
    if (hits.length > 0) evidence[v] = hits
  }
  const matched = Object.keys(evidence) as Vendor[]
  if (matched.length === 0) return { system: "generic", confidence: "none", evidence, reason: "no-match" }
  if (matched.length > 1) return { system: "generic", confidence: "low", evidence, reason: "mixed" }
  const only = matched[0]!
  if (evidence[only]!.length >= 2) return { system: only, confidence: "high", evidence, reason: "clear" }
  return { system: "generic", confidence: "low", evidence, reason: "single-hint" }
}
