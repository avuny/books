/**
 * Payment term module constants (shared purchasing/AP reference data).
 * Limits that back a database check carry the constraint name.
 */
export declare const PAYMENT_TERM_METHODS: readonly ["DUE_ON_RECEIPT", "NET_DAYS", "END_OF_MONTH", "END_OF_NEXT_MONTH", "DAYS_AFTER_END_OF_MONTH"];
export type PaymentTermMethod = (typeof PAYMENT_TERM_METHODS)[number];
/** System-seeded terms count toward the cap (PURCHASE-ORDER SPEC 7.2). */
export declare const PAYMENT_TERMS_MAX_PER_ORG = 20;
export declare const PAYMENT_TERM_NAME_MIN_LENGTH = 1;
export declare const PAYMENT_TERM_NAME_MAX_LENGTH = 80;
export declare const PAYMENT_TERM_CODE_MAX_LENGTH = 40;
export declare const PAYMENT_TERM_DAYS_MAX = 3650;
/** Methods that need no day count; the stored days must be 0. */
export declare const PAYMENT_TERM_METHODS_WITHOUT_DAYS: readonly PaymentTermMethod[];
export interface SystemPaymentTerm {
    code: string;
    name: string;
    method: PaymentTermMethod;
    days: number;
    sortOrder: number;
}
export declare const SYSTEM_PAYMENT_TERMS: readonly SystemPaymentTerm[];
/** Fallback when neither the supplier nor the organization names a default term. */
export declare const DEFAULT_PAYMENT_TERM_CODE = "DUE_ON_RECEIPT";
export declare const PAYMENT_TERM_AUDIT_EVENTS: {
    readonly CREATED: "payment_term.created";
    readonly UPDATED: "payment_term.updated";
};
//# sourceMappingURL=constants.d.ts.map