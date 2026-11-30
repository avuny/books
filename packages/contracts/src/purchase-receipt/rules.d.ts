/**
 * Pure goods receipt rules shared by the API and the web app. Quantities are decimal strings in the
 * item's base unit (at most 6 decimals); amounts are integer minor units. No Node, DOM or DB dependencies.
 */
/**
 * Value of the accepted quantity of one order line, in minor units: accepted / ordered x the line net
 * amount (after discount, before tax), rounded half up. A line received in full carries exactly its net amount.
 */
export declare function computeReceiptValue(acceptedBaseQty: string, orderedBaseQty: string, lineNetAmountMinor: string): bigint;
/** Net price of one base unit in minor units, rounded half up. Informational snapshot only. */
export declare function computeUnitCostSnapshot(orderedBaseQty: string, lineNetAmountMinor: string): bigint;
//# sourceMappingURL=rules.d.ts.map