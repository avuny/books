/**
 * Keyboard rules for a chart legend (decision D-1). Pure so they are unit tested.
 * Each legend item is a toggle button. Arrow keys move focus between items, Home and End jump,
 * Enter and Space toggle (native button behaviour). In RTL the arrows follow the visual direction.
 */
export type LegendMove = "prev" | "next" | "first" | "last"

export function legendMoveForKey(key: string, rtl: boolean): LegendMove | null {
  if (key === "Home") return "first"
  if (key === "End") return "last"
  if (key === "ArrowUp") return "prev"
  if (key === "ArrowDown") return "next"
  if (key === "ArrowLeft") return rtl ? "next" : "prev"
  if (key === "ArrowRight") return rtl ? "prev" : "next"
  return null
}

export function legendTargetIndex(
  move: LegendMove,
  current: number,
  count: number
): number {
  if (count <= 0) return 0
  if (move === "first") return 0
  if (move === "last") return count - 1
  if (move === "next") return (current + 1) % count
  return (current - 1 + count) % count
}

/** Toggle a series. The last visible series cannot be hidden, so the chart is never empty. */
export function toggleHiddenSeries(
  hidden: readonly string[],
  key: string,
  allKeys: readonly string[]
): string[] {
  if (hidden.includes(key)) return hidden.filter((k) => k !== key)
  const visible = allKeys.filter((k) => !hidden.includes(k))
  if (visible.length <= 1 && visible[0] === key) return [...hidden]
  return [...hidden, key]
}
