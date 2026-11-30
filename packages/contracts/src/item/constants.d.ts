/**
 * How the cost of stock leaving the warehouse is calculated.
 * Postgres cannot drop enum values, so only ever append here.
 * LIFO is deliberately absent (not allowed under IFRS).
 */
export declare const INVENTORY_VALUATION_METHODS: readonly ["fifo", "weighted_average"];
export type InventoryValuationMethod = (typeof INVENTORY_VALUATION_METHODS)[number];
export declare const DEFAULT_INVENTORY_VALUATION_METHOD: InventoryValuationMethod;
export declare const ITEM_NAME_MIN_LENGTH = 1;
export declare const ITEM_NAME_MAX_LENGTH = 200;
export declare const ITEM_DESCRIPTION_MAX_LENGTH = 2000;
export declare const ITEM_SKU_MIN_LENGTH = 1;
export declare const ITEM_SKU_MAX_LENGTH = 100;
export declare const ITEM_BARCODE_MIN_LENGTH = 1;
export declare const ITEM_BARCODE_MAX_LENGTH = 64;
export declare const ITEM_OPENING_STOCK_SOURCE_TYPE: "item_opening";
/** Most per-unit price rows one item can carry (one per non-base unit of its collection). */
export declare const ITEM_UNIT_PRICES_MAX = 50;
export declare const ITEM_SEARCH_MAX_LENGTH = 100;
export declare const ITEM_LIST_DEFAULT_PAGE_SIZE = 20;
export declare const ITEM_LIST_MAX_PAGE_SIZE = 100;
export declare const ITEM_AUDIT_EVENTS: {
    readonly CREATED: "item.created";
    readonly UPDATED: "item.updated";
    readonly DELETED: "item.deleted";
};
export type ItemAuditEvent = (typeof ITEM_AUDIT_EVENTS)[keyof typeof ITEM_AUDIT_EVENTS];
//# sourceMappingURL=constants.d.ts.map