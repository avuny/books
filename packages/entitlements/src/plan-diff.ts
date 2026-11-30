/**
 * Comparing two plan versions (Q20, PLATFORM-ADMIN-SPEC 4.3). Pure: the host supplies what each
 * key means through `KeyInfo`, built from the catalog tables, so no module or limit is named here.
 * A key missing from a version means its catalog default (off, or the limit's default).
 */

export type EntryValue = boolean | string | number
export type Entries = Readonly<Record<string, EntryValue>>

export interface KeyInfo {
  kind: "bool" | "enum" | "limit"
  /** Ordered, lowest first (enum features only). */
  enumValues: readonly string[]
  defaultValue: EntryValue
}
export type KeyInfoMap = ReadonlyMap<string, KeyInfo>

export type ChangeKind = "gain" | "loss"
export interface KeyChange {
  key: string
  kind: ChangeKind
  before: EntryValue
  after: EntryValue
}

const fallback: KeyInfo = { kind: "bool", enumValues: [], defaultValue: false }

function effective(info: KeyInfo, entries: Entries, key: string): EntryValue {
  return key in entries ? entries[key]! : info.defaultValue
}

/** Positive when `a` is more generous than `b`. Limits: -1 is unlimited. */
function compare(info: KeyInfo, a: EntryValue, b: EntryValue): number {
  if (info.kind === "limit") {
    const rank = (v: EntryValue) => {
      const n = Number(v)
      return n === -1 ? Number.POSITIVE_INFINITY : n
    }
    const x = rank(a)
    const y = rank(b)
    return x === y ? 0 : x > y ? 1 : -1
  }
  if (info.kind === "enum") {
    const idx = (v: EntryValue) =>
      typeof v === "boolean" ? -1 : info.enumValues.indexOf(String(v))
    return Math.sign(idx(a) - idx(b))
  }
  return Number(Boolean(a)) - Number(Boolean(b))
}

/** What the move from `before` to `after` gives or takes away, per key. Equal values are skipped. */
export function diffVersions(
  before: Entries,
  after: Entries,
  keys: KeyInfoMap
): KeyChange[] {
  const out: KeyChange[] = []
  for (const key of new Set([...Object.keys(before), ...Object.keys(after)])) {
    const info = keys.get(key) ?? fallback
    const b = effective(info, before, key)
    const a = effective(info, after, key)
    const c = compare(info, a, b)
    if (c !== 0)
      out.push({ key, kind: c > 0 ? "gain" : "loss", before: b, after: a })
  }
  return out.sort((x, y) => (x.key < y.key ? -1 : 1))
}

export const hasLoss = (changes: readonly KeyChange[]) =>
  changes.some((c) => c.kind === "loss")

/**
 * What a subscriber has while a change waits for renewal: for every key the more generous of the
 * two versions. Additions show at once, removals and reductions do not.
 */
export function mergeGenerous(
  pinned: Entries,
  pending: Entries,
  keys: KeyInfoMap
): Record<string, EntryValue> {
  const out: Record<string, EntryValue> = {}
  for (const key of new Set([
    ...Object.keys(pinned),
    ...Object.keys(pending),
  ])) {
    const info = keys.get(key) ?? fallback
    const a = effective(info, pinned, key)
    const b = effective(info, pending, key)
    const winner = compare(info, b, a) > 0 ? pending : pinned
    if (key in winner) out[key] = winner[key]!
  }
  return out
}
