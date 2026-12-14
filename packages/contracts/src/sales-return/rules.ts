/** Pure sales return rules shared by the API and the web app. Quantities are decimal strings in base units. */

import { fromMicro, inheritedShareMinor, toMicro } from "../inventory-costing/rules.js"
import { cmpQty, isPositiveQty, subQty } from "../purchase-order/rules.js"

/**
 * What a delivery line can still be returned against (SPEC R4): delivered base quantity minus the
 * base quantity of POSTED return lines for that line, floored at zero. DRAFT returns do not count;
 * they are informational until they post.
 */
export function returnableBaseQty(deliveredBaseQty: string, returnedBaseQty: string): string {
  const left = subQty(deliveredBaseQty, returnedBaseQty)
  return isPositiveQty(left) ? left : "0"
}

/**
 * The shape every quantity in the API carries: the stored numeric text, six decimals. The returnable
 * view used to mix a stored `"4.000000"` with a computed `"4"` in the same object, and a client
 * comparing them as strings cannot (#825).
 */
export function storedQty(qty: string): string {
  const trimmed = qty.trim()
  if (trimmed === "") return "0.000000"
  const negative = trimmed.startsWith("-")
  const [wholeRaw, fracRaw = ""] = (negative ? trimmed.slice(1) : trimmed).split(".")
  const whole = wholeRaw === "" ? "0" : wholeRaw
  const frac = (fracRaw + "000000").slice(0, 6)
  return `${negative ? "-" : ""}${whole}.${frac}`
}

/** True when `requested` fits in what is still returnable. */
export function fitsReturnable(requestedBaseQty: string, returnable: string): boolean {
  return cmpQty(requestedBaseQty, returnable) <= 0
}

/**
 * The cost a return line takes from its delivery line (SPEC R13): the cumulative round half up share
 * of the delivery line's `cost_amount`, minus what earlier returns of that line already took, so the
 * last return takes the remainder and no part is negative. The cumulative sums count POSTED return
 * lines of both conditions, RESTOCK and WRITE_OFF, which is why the caller passes the sums it has
 * rather than one earlier value.
 *
 * This is the value the return passes to the engine (R15) and the amount the journals post (R21), so
 * it is one function, not two: the goods side and the money side can never disagree.
 *
 * `null` means the quantity would go past what the delivery line carried, or the delivery line has
 * already given out all of its cost. The caller answers with the return's own error, never a guess.
 */
export function returnedCostMinor(args: {
  /** `sales_delivery_lines.base_quantity`. */
  deliveredBaseQty: string
  /** `sales_delivery_lines.cost_amount`, minor units, set when the delivery posted. */
  deliveryCostMinor: string
  /** POSTED return lines of this delivery line, both conditions, base quantity. */
  alreadyReturnedBaseQty: string
  /** The same lines' `cost_amount`, minor units. */
  alreadyReturnedCostMinor: string
  /** The quantity this return line takes, base units. */
  returnedBaseQty: string
}): bigint | null {
  return inheritedShareMinor({
    totalQtyMicro: toMicro(args.deliveredBaseQty),
    totalValueMinor: BigInt(args.deliveryCostMinor),
    alreadyQtyMicro: toMicro(args.alreadyReturnedBaseQty),
    alreadyValueMinor: BigInt(args.alreadyReturnedCostMinor),
    qtyMicro: toMicro(args.returnedBaseQty),
  })
}

/** One cost layer the outbound movement line drew from, and how much of the line it covers. */
export interface AllocationSegment {
  costLayerId: string
  allocatedQty: string
  allocatedValue: number
}

export interface AllocationPortion {
  costLayerId: string
  qty: string
  valueMinor: bigint
}

/**
 * Splits a returned quantity across the cost allocations of the outbound movement line it gives back
 * (SPEC R13, R31, Q8). The allocations sit end to end on that line's own quantity axis, in the order the
 * line was costed, so a return takes the next unreturned stretch of the axis: the same units a customer
 * sends back are the units the delivery took, layer by layer.
 *
 * Each portion's value is the cumulative round half up share of its own allocation, so partial returns
 * of the same slice never drift and the last portion of a fully returned allocation takes its remainder.
 * The portions add up to the value the movement line's own allocations hold, which is what the posting
 * writes into the new layers and into the journal, so goods and money cannot disagree.
 *
 * `null` means the returned quantity runs past the line, or the allocations do not cover the line's
 * quantity at all. The caller answers with the return's own error: it never guesses a layer.
 */
export function allocationPortions(args: {
  /** `stock_movement_lines.quantity` of the outbound line being given back. */
  movementQty: string
  allocations: readonly AllocationSegment[]
  /** Base quantity already returned against that line by POSTED returns. */
  alreadyReturnedQty: string
  /** Base quantity this return line takes. */
  returnedQty: string
}): AllocationPortion[] | null {
  const total = toMicro(args.movementQty)
  const already = toMicro(args.alreadyReturnedQty)
  const qty = toMicro(args.returnedQty)
  if (qty <= 0n || total <= 0n || already + qty > total) return null

  const end = already + qty
  const out: AllocationPortion[] = []
  let start = 0n
  for (const a of args.allocations) {
    const segQty = toMicro(a.allocatedQty)
    const segEnd = start + segQty
    const from = already > start ? already : start
    const to = end < segEnd ? end : segEnd
    if (to > from) {
      const withinQty = from - start
      const totalValueMinor = BigInt(Math.round(a.allocatedValue))
      const withinValue =
        inheritedShareMinor({
          totalQtyMicro: segQty,
          totalValueMinor,
          alreadyQtyMicro: 0n,
          alreadyValueMinor: 0n,
          qtyMicro: withinQty,
        }) ?? 0n
      const value = inheritedShareMinor({
        totalQtyMicro: segQty,
        totalValueMinor,
        alreadyQtyMicro: withinQty,
        alreadyValueMinor: withinValue,
        qtyMicro: to - from,
      })
      if (value === null) return null
      out.push({ costLayerId: a.costLayerId, qty: fromMicro(to - from), valueMinor: value })
    }
    start = segEnd
  }
  if (start < total) return null
  return out
}
