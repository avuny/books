import { InventoryCostingErrorCode as Err } from "./errors.js";
/** Quantity string (up to 6 decimals, not negative) to millionths. Throws on bad input. */
export declare const toMicro: (qty: string) => bigint;
/** Millionths to a quantity string without trailing zeros in the fraction. */
export declare const fromMicro: (micro: bigint) => string;
/** Integer minor units from a string. Throws when not an integer in range. */
export declare const parseValueMinor: (value: string) => bigint;
/**
 * Value of a receipt line: round half up (qty x unit cost), in minor units (R18).
 * unitCostMinor is a decimal string in minor units per base unit, up to 10 decimals.
 */
export declare const receiptValueMinor: (qty: string, unitCostMinor: string) => bigint;
export type PoolState = {
    qtyMicro: bigint;
    valueMinor: bigint;
};
/** The pool invariants of R13 that do not depend on history. */
export declare const isPoolStateValid: (p: PoolState) => boolean;
/**
 * Value of issuing qtyMicro from a pool (R12). The last unit takes the remainder:
 * issuing the whole pool returns the whole pool value, so nothing is left over.
 * Returns null when qtyMicro is above the pool quantity or not positive (the caller fails
 * with COST_NEGATIVE_STOCK_NOT_SUPPORTED or COST_UNDETERMINED).
 */
export declare const issueValueMinor: (pool: PoolState, qtyMicro: bigint) => bigint | null;
export declare const applyReceipt: (pool: PoolState, qtyMicro: bigint, valueMinor: bigint) => PoolState;
export declare const applyIssue: (pool: PoolState, qtyMicro: bigint) => {
    pool: PoolState;
    valueMinor: bigint;
} | null;
/** Display average: value / qty rounded half up to 10 decimals, as a string. "0" for an empty pool. */
export declare const averageUnitCost: (pool: PoolState) => string;
/**
 * Proportional share for inherited cost (R31). Uses the cumulative target
 * round half up (total x (already + q) / totalQty) minus what was already inherited, so the
 * last part lands exactly on the source total and no part can go below zero.
 * Returns null when the parts would exceed the source quantity (COST_SOURCE_EXCEEDED).
 */
export declare const inheritedShareMinor: (args: {
    totalQtyMicro: bigint;
    totalValueMinor: bigint;
    alreadyQtyMicro: bigint;
    alreadyValueMinor: bigint;
    qtyMicro: bigint;
}) => bigint | null;
export type DeterminedCost = {
    valueMinor: bigint;
    source: "DOCUMENT" | "USER" | "INHERITED" | "CONFIRMED_PROPOSAL";
    isZeroCost: boolean;
    zeroCostReason: string | null;
    /** Set for CONFIRMED_PROPOSAL: the value the system proposed, stored next to the final value. */
    proposedValueMinor: bigint | null;
};
export type CostDetermination = {
    ok: true;
    cost: DeterminedCost;
} | {
    ok: false;
    error: InventoryCostingErrorCodeValue;
};
type InventoryCostingErrorCodeValue = (typeof Err)[keyof typeof Err];
/**
 * Turns the cost input of one value-in line into an exact value, or says why it cannot.
 * There is no default: undefined input fails with STOCK_MOVEMENT_COST_REQUIRED (R1). A zero value
 * is accepted only with a stated reason (R3). The item default cost price is never an input (R5).
 * INHERITED input is resolved by the engine from its source (a layer, an entry or a movement), so
 * the caller passes `inheritedValueMinor` here after that lookup.
 */
export declare const determineCost: (input: {
    source: "DOCUMENT";
    totalValueMinor: string;
    zeroCost?: {
        reason: string;
    } | undefined;
} | {
    source: "USER";
    unitCost: string;
    zeroCost?: {
        reason: string;
    } | undefined;
} | {
    source: "CONFIRMED_PROPOSAL";
    unitCost: string;
    proposedUnitCost: string;
} | {
    source: "INHERITED";
    additionalValueMinor?: string | undefined;
} | undefined, qty: string, inheritedValueMinor?: bigint) => CostDetermination;
export type FifoLayerState = {
    id: string;
    remainingQtyMicro: bigint;
    remainingValueMinor: bigint;
};
export type FifoSlice = {
    layerId: string;
    qtyMicro: bigint;
    valueMinor: bigint;
};
/**
 * Takes qtyMicro from layers in the order given (oldest first). Taking a whole layer takes its
 * whole remaining value (no dust is left). A partial take is round half up of
 * value x take / remaining. Returns null when the layers cover less than the quantity: the caller
 * fails with COST_UNDETERMINED (R6). A partial take never takes more value than the layer holds.
 */
export declare const allocateFifo: (layers: readonly FifoLayerState[], qtyMicro: bigint) => {
    slices: FifoSlice[];
    totalValueMinor: bigint;
} | null;
export {};
//# sourceMappingURL=rules.d.ts.map