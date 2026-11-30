import type { PurchaseOrderStatus } from "./constants.js";
export declare const addQty: (a: string, b: string) => string;
export declare const subQty: (a: string, b: string) => string;
export declare const mulQty: (a: string, b: string) => string;
export declare const cmpQty: (a: string, b: string) => -1 | 0 | 1;
export declare const isPositiveQty: (a: string) => boolean;
/** Gross line amount in minor units: quantity x unit price, rounded half up. */
export declare function computeLineGross(orderedQty: string, unitPriceMinor: string): bigint;
/** A rate in basis points (1 bp = 0.01%, so 1500 = 15%). */
export declare const RATE_BPS_DENOMINATOR = 10000n;
/** `amount x rate`, rounded half up to a minor unit. */
export declare const applyRateBps: (amountMinor: bigint, rateBps: number) => bigint;
export interface LineAmounts {
    gross: bigint;
    discount: bigint;
    /** gross - discount, the taxable amount. */
    net: bigint;
    /** Tax on the net amount, rounded per line. */
    tax: bigint;
    /** net + tax. */
    total: bigint;
}
export interface LineAmountOptions {
    /** Percent discount in basis points. When above zero it replaces the fixed amount. */
    discountRateBps?: number;
    /** Tax in basis points, applied to the net (discounted) amount. */
    taxRateBps?: number;
}
/**
 * Line math, in order: gross = qty x price; discount = rate of gross when a rate is set,
 * otherwise the fixed amount; net = gross - discount; tax = rate of net; total = net + tax.
 * Each step rounds half up to a minor unit, per line, so header totals are sums of line values.
 */
export declare function computeLineAmounts(orderedQty: string, unitPriceMinor: string, discountMinor: string, options?: LineAmountOptions): LineAmounts;
export declare function sumLineAmounts(lines: readonly LineAmounts[]): {
    subtotal: bigint;
    discount: bigint;
    tax: bigint;
    total: bigint;
};
export interface LineCounters {
    orderedBaseQty: string;
    cancelledBaseQty: string;
    shippedBaseQty: string;
    receivedBaseQty: string;
}
export declare const unshippedBaseQty: (l: LineCounters) => string;
export declare const inTransitBaseQty: (l: LineCounters) => string;
export declare const unreceivedBaseQty: (l: LineCounters) => string;
/**
 * Header status after a posting event (SPEC 3.3 precedence). `current` carries the explicit
 * lifecycle: DRAFT, CLOSED and CANCELLED are never derived away.
 */
export declare function derivePurchaseOrderStatus(current: PurchaseOrderStatus, lines: readonly LineCounters[]): PurchaseOrderStatus;
//# sourceMappingURL=rules.d.ts.map