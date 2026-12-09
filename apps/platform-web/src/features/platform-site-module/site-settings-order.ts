/**
 * Moves one item of a list to another index and returns a new list. Order is array position in the
 * settings document, so this is the whole of what a reorder writes: no index column, nothing to
 * renumber, and an unchanged list is returned untouched when the move is a no-op.
 */
export function moveItem<T>(
  items: readonly T[],
  from: number,
  to: number
): T[] {
  const next = [...items]
  const moved = next[from]
  if (moved === undefined || to < 0 || to >= next.length || from === to) {
    return next
  }
  next.splice(from, 1)
  next.splice(to, 0, moved)
  return next
}
