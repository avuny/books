/**
 * Pure sales order rules shared by the API and the web app. Decimal-string math and line money
 * math (computeLineAmounts, sumLineAmounts) are reused from the purchase order rules so that
 * both modules round identically. Quantities are decimal strings in the item's base unit.
 */
export interface SalesOrderLineCounters {
    orderedBaseQty: string;
    cancelledBaseQty: string;
    reservedBaseQty: string;
    deliveredBaseQty: string;
}
export declare const openToDeliverBaseQty: (l: SalesOrderLineCounters) => string;
export declare const unreservedOpenBaseQty: (l: SalesOrderLineCounters) => string;
export type FulfillmentSummary = "NOT_DELIVERED" | "PARTIALLY_DELIVERED" | "DELIVERED";
/** Display-only fulfillment summary for a confirmed order (SPEC 3.3). */
export declare function deriveFulfillmentSummary(lines: readonly SalesOrderLineCounters[]): FulfillmentSummary;
export interface ReservationNeed {
    /** Quantity the line still needs reserved, in base units. */
    needBaseQty: string;
    /** Live available stock (onHand - reserved) for the line's location, in base units. */
    availableBaseQty: string;
}
/** How much to reserve for a line: the smaller of need and available (never negative). */
export declare function reservableBaseQty(n: ReservationNeed): string;
//# sourceMappingURL=rules.d.ts.map