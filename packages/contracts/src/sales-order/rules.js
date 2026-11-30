import { cmpQty, isPositiveQty, subQty } from "../purchase-order/rules.js";
export const openToDeliverBaseQty = (l) => subQty(subQty(l.orderedBaseQty, l.cancelledBaseQty), l.deliveredBaseQty);
export const unreservedOpenBaseQty = (l) => {
    const gap = subQty(openToDeliverBaseQty(l), l.reservedBaseQty);
    return cmpQty(gap, "0") === 1 ? gap : "0";
};
/** Display-only fulfillment summary for a confirmed order (SPEC 3.3). */
export function deriveFulfillmentSummary(lines) {
    const active = lines.filter((l) => isPositiveQty(subQty(l.orderedBaseQty, l.cancelledBaseQty)));
    if (active.length === 0)
        return "NOT_DELIVERED";
    if (active.every((l) => cmpQty(openToDeliverBaseQty(l), "0") <= 0))
        return "DELIVERED";
    return active.some((l) => isPositiveQty(l.deliveredBaseQty)) ? "PARTIALLY_DELIVERED" : "NOT_DELIVERED";
}
/** How much to reserve for a line: the smaller of need and available (never negative). */
export function reservableBaseQty(n) {
    const avail = cmpQty(n.availableBaseQty, "0") === 1 ? n.availableBaseQty : "0";
    return cmpQty(n.needBaseQty, avail) <= 0 ? n.needBaseQty : avail;
}
