/** Lookup tables for one target entity in one organization. Built by the caller, read only. */
export interface ReferenceIndex {
  /** Internal ids that exist. */
  ids: ReadonlySet<string>
  /** External id (any source system) to internal ids. More than one id means ambiguous. */
  external: ReadonlyMap<string, readonly string[]>
  /** Normalized natural key to internal ids. */
  keys: ReadonlyMap<string, readonly string[]>
  /** Normalized display name to internal ids. */
  names: ReadonlyMap<string, readonly string[]>
}

export const REFERENCE_STRATEGIES = ["internalId", "externalId", "naturalKey", "name"] as const
export type ReferenceStrategy = (typeof REFERENCE_STRATEGIES)[number]

export type ReferenceResult =
  | { status: "resolved"; id: string; by: ReferenceStrategy }
  | { status: "missing" }
  | { status: "ambiguous"; matches: number; by: ReferenceStrategy }

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i

export const normalizeRef = (v: string) => v.trim().toLowerCase()

/** Builds an index from plain records. */
export function buildReferenceIndex(input: {
  records: readonly { id: string; key?: string | null; name?: string | null }[]
  external?: readonly { externalId: string; internalId: string }[]
}): ReferenceIndex {
  const push = (m: Map<string, string[]>, k: string, id: string) => {
    const list = m.get(k)
    if (!list) m.set(k, [id])
    else if (!list.includes(id)) list.push(id)
  }
  const keys = new Map<string, string[]>()
  const names = new Map<string, string[]>()
  const external = new Map<string, string[]>()
  const ids = new Set<string>()
  for (const r of input.records) {
    ids.add(r.id)
    if (r.key) push(keys, normalizeRef(r.key), r.id)
    if (r.name) push(names, normalizeRef(r.name), r.id)
  }
  for (const e of input.external ?? []) if (ids.has(e.internalId)) push(external, e.externalId.trim(), e.internalId)
  return { ids, external, keys, names }
}

/**
 * Resolves one cell value. Strategies run in the given order and the first one that finds
 * anything decides: one match resolves, several matches are ambiguous, none moves on.
 */
export function resolveReference(
  value: string,
  index: ReferenceIndex,
  strategies: readonly ReferenceStrategy[] = REFERENCE_STRATEGIES
): ReferenceResult {
  const v = value.trim()
  if (v === "") return { status: "missing" }
  for (const by of strategies) {
    let hits: readonly string[] = []
    if (by === "internalId") hits = UUID.test(v) && index.ids.has(v.toLowerCase()) ? [v.toLowerCase()] : []
    else if (by === "externalId") hits = index.external.get(v) ?? []
    else if (by === "naturalKey") hits = index.keys.get(normalizeRef(v)) ?? []
    else hits = index.names.get(normalizeRef(v)) ?? []
    if (hits.length === 1) return { status: "resolved", id: hits[0]!, by }
    if (hits.length > 1) return { status: "ambiguous", matches: hits.length, by }
  }
  return { status: "missing" }
}
