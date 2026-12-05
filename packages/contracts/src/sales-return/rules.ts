/** Pure sales return rules shared by the API and the web app. Quantities are decimal strings in base units. */

import { inheritedShareMinor, toMicro } from "../inventory-costing/rules.js"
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
