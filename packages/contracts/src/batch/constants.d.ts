/** Batch (lot) module constants. Limits that back a database check carry the constraint name. */
/**
 * Operational state of a batch. Append only: it backs the batch_status enum.
 * available: normal. quarantined: held (e.g. awaiting inspection), may still be received into.
 * blocked: operational hold, no receipts and no issues. recalled: withdrawn, no receipts and no issues.
 * Moves and adjustments still work in every status so the stock can be isolated and written off.
 */
export declare const BATCH_STATUSES: readonly ["available", "quarantined", "blocked", "recalled"];
export type BatchStatus = (typeof BATCH_STATUSES)[number];
export declare const BATCH_DEFAULT_STATUS = "available";
export declare const SHELF_LIFE_UNITS: readonly ["DAY", "MONTH", "YEAR"];
export type ShelfLifeUnit = (typeof SHELF_LIFE_UNITS)[number];
export declare const BATCH_NUMBER_MIN_LENGTH = 1;
export declare const BATCH_NUMBER_MAX_LENGTH = 100;
export declare const BATCH_NOTES_MAX_LENGTH = 1000;
export declare const BATCH_STATUS_NOTE_MAX_LENGTH = 255;
/** Calendar dates travel as YYYY-MM-DD strings (the column is a date, not a timestamp). */
export declare const BATCH_DATE_REGEX: RegExp;
export declare const BATCH_ENSURE_MAX = 1000;
export declare const BATCH_LIST_DEFAULT_PAGE_SIZE = 20;
export declare const BATCH_LIST_MAX_PAGE_SIZE = 100;
/** Must match the events declared for the `batch` module in the MODULES registry. */
export declare const BATCH_AUDIT_EVENTS: {
    readonly STATUS_CHANGED: "batch.status_changed";
};
//# sourceMappingURL=constants.d.ts.map