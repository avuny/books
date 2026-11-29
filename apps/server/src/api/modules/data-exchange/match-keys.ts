/** Stored for a key that belongs to more than one record. */
export const AMBIGUOUS_MATCH = "!ambiguous"

export type MatchPick = { kind: "none" } | { kind: "one"; id: string; by: string } | { kind: "conflict"; ids: string[] }

/**
 * Picks the record a row refers to from its match keys, given in priority order and prefixed
 * with the kind (`sku:`, `barcode:`, `name:`). Strong keys (sku, barcode) must agree: two
 * different records behind them is a conflict. A name is only used when no strong key matches.
 */
export function pickMatch(keys: readonly string[], ids: ReadonlyMap<string, string>): MatchPick {
  const strong = new Map<string, string>()
  for (const k of keys) {
    if (k.startsWith("name:")) continue
    const id = ids.get(k)
    if (id) strong.set(id, k.split(":")[0]!)
  }
  if (strong.size > 1 || strong.has(AMBIGUOUS_MATCH)) return { kind: "conflict", ids: [...strong.keys()] }
  if (strong.size === 1) {
    const [id, by] = [...strong.entries()][0]!
    return { kind: "one", id, by }
  }
  for (const k of keys) {
    if (!k.startsWith("name:")) continue
    const id = ids.get(k)
    if (id === AMBIGUOUS_MATCH) return { kind: "conflict", ids: [] }
    if (id) return { kind: "one", id, by: "name" }
  }
  return { kind: "none" }
}
