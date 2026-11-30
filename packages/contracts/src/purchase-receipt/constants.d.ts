/** Purchase receipt (GRN) constants: the physical receiving event that puts accepted stock on hand. */
export declare const PURCHASE_RECEIPT_STATUSES: readonly ["DRAFT", "POSTED", "REVERSED"];
export type PurchaseReceiptStatus = (typeof PURCHASE_RECEIPT_STATUSES)[number];
export declare const PURCHASE_RECEIPT_NUMBER_PREFIX = "PR-";
export declare const PURCHASE_RECEIPT_NUMBER_PAD = 6;
export declare const PURCHASE_RECEIPT_NUMBER_REGEX: RegExp;
export declare const PURCHASE_RECEIPT_REFERENCE_MAX_LENGTH = 100;
export declare const PURCHASE_RECEIPT_NOTES_MAX_LENGTH = 1000;
export declare const PURCHASE_RECEIPT_LINE_NOTES_MAX_LENGTH = 500;
export declare const PURCHASE_RECEIPT_REJECTION_REASON_MAX_LENGTH = 500;
export declare const PURCHASE_RECEIPT_REASON_MAX_LENGTH = 500;
export declare const PURCHASE_RECEIPT_MAX_LINES = 500;
/** Source type written on the stock movement and the journal entry of a posted receipt. */
export declare const PURCHASE_RECEIPT_SOURCE_TYPE = "purchase_receipt";
export declare const PURCHASE_RECEIPT_AUDIT_EVENTS: {
    readonly CREATED: "purchase_receipt.created";
    readonly UPDATED: "purchase_receipt.updated";
    readonly DELETED: "purchase_receipt.deleted";
    readonly POSTED: "purchase_receipt.posted";
    readonly REVERSED: "purchase_receipt.reversed";
};
//# sourceMappingURL=constants.d.ts.map