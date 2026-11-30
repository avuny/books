export declare const CUSTOMER_PAYMENT_STATUSES: readonly ["DRAFT", "POSTED", "REVERSED"];
export type CustomerPaymentStatus = (typeof CUSTOMER_PAYMENT_STATUSES)[number];
/** Cash or bank: the accounting event picks the ledger account from the method (SPEC deviation D3). */
export declare const CUSTOMER_PAYMENT_METHODS: readonly ["cash", "bank"];
export type CustomerPaymentMethod = (typeof CUSTOMER_PAYMENT_METHODS)[number];
export declare const CUSTOMER_PAYMENT_NUMBER_PREFIX = "CP-";
export declare const CUSTOMER_PAYMENT_NUMBER_PAD = 6;
export declare const CUSTOMER_PAYMENT_NUMBER_REGEX: RegExp;
export declare const CUSTOMER_PAYMENT_REFERENCE_MAX_LENGTH = 100;
export declare const CUSTOMER_PAYMENT_NOTES_MAX_LENGTH = 1000;
export declare const CUSTOMER_PAYMENT_REASON_MAX_LENGTH = 500;
export declare const CUSTOMER_PAYMENT_MAX_ALLOCATIONS = 200;
export declare const CUSTOMER_PAYMENT_MAX_MINOR_AMOUNT = 999999999999999;
export declare const CUSTOMER_PAYMENT_AUDIT_EVENTS: {
    readonly CREATED: "customer_payment.created";
    readonly UPDATED: "customer_payment.updated";
    readonly DELETED: "customer_payment.deleted";
    readonly POSTED: "customer_payment.posted";
    readonly REVERSED: "customer_payment.reversed";
};
//# sourceMappingURL=constants.d.ts.map