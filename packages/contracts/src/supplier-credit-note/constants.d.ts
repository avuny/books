/** Supplier credit note constants: the supplier's credit for goods that were billed and then returned. */
export declare const SUPPLIER_CREDIT_NOTE_STATUSES: readonly ["DRAFT", "POSTED", "REVERSED"];
export type SupplierCreditNoteStatus = (typeof SUPPLIER_CREDIT_NOTE_STATUSES)[number];
export declare const SUPPLIER_CREDIT_NOTE_NUMBER_PREFIX = "SCN-";
export declare const SUPPLIER_CREDIT_NOTE_NUMBER_PAD = 6;
export declare const SUPPLIER_CREDIT_NOTE_NUMBER_REGEX: RegExp;
export declare const SUPPLIER_CREDIT_NOTE_REFERENCE_MAX_LENGTH = 100;
export declare const SUPPLIER_CREDIT_NOTE_REASON_MAX_LENGTH = 500;
export declare const SUPPLIER_CREDIT_NOTE_NOTES_MAX_LENGTH = 1000;
export declare const SUPPLIER_CREDIT_NOTE_MAX_LINES = 500;
export declare const SUPPLIER_CREDIT_NOTE_MAX_MINOR_AMOUNT = 999999999999999;
export declare const SUPPLIER_CREDIT_NOTE_AUDIT_EVENTS: {
    readonly CREATED: "supplier_credit_note.created";
    readonly UPDATED: "supplier_credit_note.updated";
    readonly DELETED: "supplier_credit_note.deleted";
    readonly POSTED: "supplier_credit_note.posted";
    readonly REVERSED: "supplier_credit_note.reversed";
};
//# sourceMappingURL=constants.d.ts.map