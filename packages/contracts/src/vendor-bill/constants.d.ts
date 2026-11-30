/** Vendor bill (supplier invoice) constants: the accounts payable document that matches goods already received. */
export declare const VENDOR_BILL_STATUSES: readonly ["DRAFT", "POSTED", "REVERSED"];
export type VendorBillStatus = (typeof VENDOR_BILL_STATUSES)[number];
export declare const VENDOR_BILL_NUMBER_PREFIX = "BILL-";
export declare const VENDOR_BILL_NUMBER_PAD = 6;
export declare const VENDOR_BILL_NUMBER_REGEX: RegExp;
export declare const VENDOR_BILL_SUPPLIER_INVOICE_MAX_LENGTH = 100;
export declare const VENDOR_BILL_NOTES_MAX_LENGTH = 1000;
export declare const VENDOR_BILL_REASON_MAX_LENGTH = 500;
export declare const VENDOR_BILL_LINE_DESCRIPTION_MAX_LENGTH = 500;
export declare const VENDOR_BILL_MAX_LINES = 500;
export declare const VENDOR_BILL_MAX_MINOR_AMOUNT = 999999999999999;
export declare const VENDOR_BILL_MAX_RATE_BPS = 10000;
/** Source type written on the journal entry of a posted bill. */
export declare const VENDOR_BILL_SOURCE_TYPE = "vendor_bill";
/** How much of a posted receipt has been billed. Derived from posted bill lines, never stored. */
export declare const RECEIPT_BILL_STATUSES: readonly ["NOT_APPLICABLE", "AWAITING_BILL", "PARTIALLY_BILLED", "BILLED"];
export type ReceiptBillStatus = (typeof RECEIPT_BILL_STATUSES)[number];
export declare const VENDOR_BILL_AUDIT_EVENTS: {
    readonly CREATED: "vendor_bill.created";
    readonly UPDATED: "vendor_bill.updated";
    readonly DELETED: "vendor_bill.deleted";
    readonly POSTED: "vendor_bill.posted";
    readonly REVERSED: "vendor_bill.reversed";
};
//# sourceMappingURL=constants.d.ts.map