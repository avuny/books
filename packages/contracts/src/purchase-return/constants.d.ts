/** Purchase return constants: goods sent back to the supplier against a posted purchase receipt. */
export declare const PURCHASE_RETURN_STATUSES: readonly ["DRAFT", "POSTED", "REVERSED"];
export type PurchaseReturnStatus = (typeof PURCHASE_RETURN_STATUSES)[number];
/**
 * Which part of the receipt line the returned goods come from (spec PR14 to PR16).
 * UNBILLED: quantity no posted vendor bill covers yet. BILLED: quantity a posted vendor bill already covers.
 * A line never mixes the two; the user adds two lines instead.
 */
export declare const PURCHASE_RETURN_AGAINST: readonly ["UNBILLED", "BILLED"];
export type PurchaseReturnAgainst = (typeof PURCHASE_RETURN_AGAINST)[number];
export declare const PURCHASE_RETURN_NUMBER_PREFIX = "PRT-";
export declare const PURCHASE_RETURN_NUMBER_PAD = 6;
export declare const PURCHASE_RETURN_NUMBER_REGEX: RegExp;
export declare const PURCHASE_RETURN_REASON_MAX_LENGTH = 500;
export declare const PURCHASE_RETURN_NOTES_MAX_LENGTH = 1000;
export declare const PURCHASE_RETURN_MAX_LINES = 500;
/** Source type written on the stock movement of a posted return. The journal uses the accounting source type. */
export declare const PURCHASE_RETURN_SOURCE_TYPE = "purchase_return";
export declare const PURCHASE_RETURN_AUDIT_EVENTS: {
    readonly CREATED: "purchase_return.created";
    readonly UPDATED: "purchase_return.updated";
    readonly DELETED: "purchase_return.deleted";
    readonly POSTED: "purchase_return.posted";
    readonly REVERSED: "purchase_return.reversed";
};
//# sourceMappingURL=constants.d.ts.map