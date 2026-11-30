/** Sales credit note constants: a posted-invoice correction that reduces what the customer owes. */
export declare const SALES_CREDIT_NOTE_STATUSES: readonly ["DRAFT", "POSTED", "REVERSED"];
export type SalesCreditNoteStatus = (typeof SALES_CREDIT_NOTE_STATUSES)[number];
export declare const SALES_CREDIT_NOTE_NUMBER_PREFIX = "CN-";
export declare const SALES_CREDIT_NOTE_NUMBER_PAD = 6;
export declare const SALES_CREDIT_NOTE_NUMBER_REGEX: RegExp;
export declare const SALES_CREDIT_NOTE_REASON_MAX_LENGTH = 500;
export declare const SALES_CREDIT_NOTE_NOTES_MAX_LENGTH = 1000;
export declare const SALES_CREDIT_NOTE_MAX_MINOR_AMOUNT = 999999999999999;
export declare const SALES_CREDIT_NOTE_AUDIT_EVENTS: {
    readonly CREATED: "sales_credit_note.created";
    readonly UPDATED: "sales_credit_note.updated";
    readonly DELETED: "sales_credit_note.deleted";
    readonly POSTED: "sales_credit_note.posted";
    readonly REVERSED: "sales_credit_note.reversed";
};
//# sourceMappingURL=constants.d.ts.map