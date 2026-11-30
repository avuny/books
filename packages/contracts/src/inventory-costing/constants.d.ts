/** Where the cost of a value-in line comes from (SPEC R2). */
export declare const COST_SOURCES: readonly ["DOCUMENT", "USER", "INHERITED", "CONFIRMED_PROPOSAL"];
export type CostSource = (typeof COST_SOURCES)[number];
/** Cost source stored on an entry. METHOD is the engine cost of an issue, CONVERSION is the FIFO to WAC move. */
export declare const COST_ENTRY_SOURCES: readonly ["DOCUMENT", "USER", "INHERITED", "CONFIRMED_PROPOSAL", "METHOD", "CONVERSION"];
export type CostEntrySource = (typeof COST_ENTRY_SOURCES)[number];
/** Reasons that allow a stated zero cost (SPEC R3). */
export declare const ZERO_COST_REASONS: readonly ["SAMPLE", "PROMOTION", "FREE_ISSUE", "OTHER"];
export type ZeroCostReason = (typeof ZERO_COST_REASONS)[number];
export declare const COST_ENTRY_KINDS: readonly ["RECEIPT", "ISSUE", "REVERSAL_IN", "REVERSAL_OUT", "REVALUATION", "CONVERSION"];
export type CostEntryKind = (typeof COST_ENTRY_KINDS)[number];
export declare const COST_ALLOCATION_KINDS: readonly ["ISSUE", "CONVERSION"];
export type CostAllocationKind = (typeof COST_ALLOCATION_KINDS)[number];
/** Money is integer minor units. Largest value accepted for one line (SPEC R8). */
export declare const COST_MAX_VALUE_MINOR = 9000000000000000n;
/** Quantities keep 6 decimals (millionths), like the stock ledger. */
export declare const COST_QUANTITY_SCALE = 6;
/** Unit cost is a derived display value with 10 decimals (SPEC R14). */
export declare const COST_UNIT_COST_SCALE = 10;
export declare const COST_VALUE_MINOR_REGEX: RegExp;
export declare const COST_DECIMAL_REGEX: RegExp;
export declare const COST_QUANTITY_REGEX: RegExp;
//# sourceMappingURL=constants.d.ts.map