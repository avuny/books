import type { TaxDirection, TaxDocumentType } from "@avuny/contracts"

export type RuleCandidate = {
  id: string
  priority: number
  direction: string | null
  documentType: string | null
  region: string | null
  itemClassId: string | null
  partyClassId: string | null
  resultTaxCodeId: string | null
  resultTaxGroupId: string | null
}

export type RuleContext = {
  direction: TaxDirection
  documentType: TaxDocumentType
  region?: string | null
  itemClassId?: string | null
  partyClassId?: string | null
}

/**
 * First match wins, by ascending priority. A null condition matches anything. A condition that is set
 * must equal the context value, and a context with no value for it does not match.
 */
export function resolveRule<T extends RuleCandidate>(rules: readonly T[], ctx: RuleContext): T | null {
  const sorted = [...rules].sort((a, b) => a.priority - b.priority)
  for (const r of sorted) {
    if (r.direction !== null && r.direction !== ctx.direction) continue
    if (r.documentType !== null && r.documentType !== ctx.documentType) continue
    if (r.region !== null && r.region !== (ctx.region ?? null)) continue
    if (r.itemClassId !== null && r.itemClassId !== (ctx.itemClassId ?? null)) continue
    if (r.partyClassId !== null && r.partyClassId !== (ctx.partyClassId ?? null)) continue
    return r
  }
  return null
}
