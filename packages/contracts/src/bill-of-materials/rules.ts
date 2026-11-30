/**
 * PURE bill of materials rules. No I/O: the service loads rows, these decide.
 * Decimal strings only, BigInt arithmetic, never floats.
 */
import { BOM_CYCLE_MAX_DEPTH } from "./constants.js"

/**
 * SPEC R8: a BOM may not need its own output item, directly or through other ACTIVE BOMs.
 * `componentsOf` maps an item id to the component item ids of ALL its active BOMs
 * (not just the default). Returns the chain of item ids from the output item back to
 * itself when a cycle exists, null otherwise. Depth is capped at BOM_CYCLE_MAX_DEPTH.
 */
export function findBomCycle(
  componentsOf: ReadonlyMap<string, readonly string[]>,
  outputItemId: string,
  maxDepth: number = BOM_CYCLE_MAX_DEPTH
): string[] | null {
  const start = componentsOf.get(outputItemId) ?? []
  if (start.includes(outputItemId)) return [outputItemId, outputItemId]
  const visited = new Set<string>()
  const stack: { item: string; path: string[]; depth: number }[] = start.map((item) => ({
    item,
    path: [outputItemId, item],
    depth: 1,
  }))
  while (stack.length > 0) {
    const { item, path, depth } = stack.pop()!
    if (item === outputItemId) return path
    if (visited.has(item) || depth >= maxDepth) continue
    visited.add(item)
    for (const next of componentsOf.get(item) ?? []) {
      stack.push({ item: next, path: [...path, next], depth: depth + 1 })
    }
  }
  return null
}

/**
 * SPEC R10: when a cost line carries both quantity and rate, the amount must equal their
 * product rounded half up to whole minor units. Returns the expected amount, or null when
 * quantity is not a valid non-negative decimal.
 */
export function expectedCostLineAmountMinor(quantity: string, rateMinor: string): string | null {
  if (!/^\d+(\.\d{1,6})?$/.test(quantity.trim()) || !/^\d{1,15}$/.test(rateMinor.trim())) return null
  const [int = "0", frac = ""] = quantity.trim().split(".")
  const qNum = BigInt(`${int || "0"}${frac.padEnd(6, "0")}`) // quantity * 10^6
  const rate = BigInt(rateMinor.trim())
  const product = qNum * rate // amount * 10^6
  const half = 500_000n
  return ((product + half) / 1_000_000n).toString()
}
