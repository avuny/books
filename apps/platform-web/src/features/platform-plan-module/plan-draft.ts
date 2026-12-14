export type EntryValue = boolean | string | number
export type EntryMap = Record<string, EntryValue>

export type DraftChange = {
  set: { key: string; value: EntryValue }[]
  remove: string[]
}

/** Turns a list of `{ key, value }` rows into a lookup. */
export function toEntryMap(
  entries: readonly { key: string; value: EntryValue }[] | null | undefined
): EntryMap {
  return Object.fromEntries((entries ?? []).map((e) => [e.key, e.value]))
}

/** What to send to turn `saved` into `edited`: changed or new keys are set, dropped keys removed. */
export function diffEntries(saved: EntryMap, edited: EntryMap): DraftChange {
  const set = Object.entries(edited)
    .filter(([key, value]) => saved[key] !== value)
    .map(([key, value]) => ({ key, value }))
  const remove = Object.keys(saved).filter((key) => !(key in edited))
  return { set, remove }
}

export const hasChanges = (change: DraftChange) =>
  change.set.length > 0 || change.remove.length > 0

/** Sets a key, or drops it when the value is empty (a missing key means off or not set). */
export function withValue(
  map: EntryMap,
  key: string,
  value: EntryValue | null
): EntryMap {
  const next = { ...map }
  if (value === null || value === false || value === "") delete next[key]
  else next[key] = value
  return next
}
