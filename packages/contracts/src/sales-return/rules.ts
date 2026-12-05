/** Pure sales return rules shared by the API and the web app. Quantities are decimal strings in base units. */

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
