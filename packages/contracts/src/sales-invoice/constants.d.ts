/** Sales invoice constants: the customer-facing financial document (accounts receivable) for delivered goods. */
export declare const SALES_INVOICE_STATUSES: readonly ["DRAFT", "POSTED", "REVERSED"];
export type SalesInvoiceStatus = (typeof SALES_INVOICE_STATUSES)[number];
export declare const SALES_INVOICE_NUMBER_PREFIX = "INV-";
export declare const SALES_INVOICE_NUMBER_PAD = 6;
export declare const SALES_INVOICE_NUMBER_REGEX: RegExp;
export declare const SALES_INVOICE_NOTES_MAX_LENGTH = 1000;
export declare const SALES_INVOICE_REASON_MAX_LENGTH = 500;
export declare const SALES_INVOICE_LINE_DESCRIPTION_MAX_LENGTH = 500;
export declare const SALES_INVOICE_MAX_LINES = 500;
export declare const SALES_INVOICE_MAX_MINOR_AMOUNT = 999999999999999;
/** Source type written on the journal entry of a posted invoice. */
export declare const SALES_INVOICE_SOURCE_TYPE = "sales_invoice";
export declare const SALES_INVOICE_PAYMENT_STATUSES: readonly ["UNPAID", "PARTIALLY_PAID", "PAID"];
export type SalesInvoicePaymentStatus = (typeof SALES_INVOICE_PAYMENT_STATUSES)[number];
export declare const SALES_INVOICE_AUDIT_EVENTS: {
    readonly CREATED: "sales_invoice.created";
    readonly UPDATED: "sales_invoice.updated";
    readonly DELETED: "sales_invoice.deleted";
    readonly POSTED: "sales_invoice.posted";
    readonly REVERSED: "sales_invoice.reversed";
};
//# sourceMappingURL=constants.d.ts.map