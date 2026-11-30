export declare const VENDOR_PAYMENT_STATUSES: readonly ["DRAFT", "POSTED", "REVERSED"];
export type VendorPaymentStatus = (typeof VENDOR_PAYMENT_STATUSES)[number];
/** Cash or bank: the accounting event picks the ledger account from the method (SPEC deviation D3). */
export declare const VENDOR_PAYMENT_METHODS: readonly ["cash", "bank"];
export type VendorPaymentMethod = (typeof VENDOR_PAYMENT_METHODS)[number];
export declare const VENDOR_PAYMENT_NUMBER_PREFIX = "VP-";
export declare const VENDOR_PAYMENT_NUMBER_PAD = 6;
export declare const VENDOR_PAYMENT_NUMBER_REGEX: RegExp;
export declare const VENDOR_PAYMENT_REFERENCE_MAX_LENGTH = 100;
export declare const VENDOR_PAYMENT_NOTES_MAX_LENGTH = 1000;
export declare const VENDOR_PAYMENT_REASON_MAX_LENGTH = 500;
export declare const VENDOR_PAYMENT_MAX_ALLOCATIONS = 200;
export declare const VENDOR_PAYMENT_MAX_MINOR_AMOUNT = 999999999999999;
/** Payment state of a posted bill. Derived from posted payment allocations, never stored. */
export declare const BILL_PAYMENT_STATUSES: readonly ["UNPAID", "PARTIALLY_PAID", "PAID"];
export type BillPaymentStatus = (typeof BILL_PAYMENT_STATUSES)[number];
export declare const VENDOR_PAYMENT_AUDIT_EVENTS: {
    readonly CREATED: "vendor_payment.created";
    readonly UPDATED: "vendor_payment.updated";
    readonly DELETED: "vendor_payment.deleted";
    readonly POSTED: "vendor_payment.posted";
    readonly REVERSED: "vendor_payment.reversed";
};
//# sourceMappingURL=constants.d.ts.map