/** Stock movement module constants. Limits that back a database check carry the constraint name. */
/**
 * Why stock moved. Append only: it backs the stock_movement_type enum.
 * Each type fixes which side is a system counterparty location (see rules.ts).
 */
export declare const STOCK_MOVEMENT_TYPES: readonly ["opening", "purchase", "purchase_return", "sale", "sale_return", "transfer", "adjustment", "assembly_consume", "assembly_produce"];
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];
/** The document that caused the movement, named by the module that posts it (e.g. "sales_delivery"). */
export declare const STOCK_MOVEMENT_SOURCE_TYPE_MAX_LENGTH = 40;
export declare const STOCK_MOVEMENT_SOURCE_TYPE_REGEX: RegExp;
export declare const STOCK_MOVEMENT_SOURCE_REF_MAX_LENGTH = 64;
export declare const STOCK_MOVEMENT_NOTE_MAX_LENGTH = 500;
export declare const STOCK_MOVEMENT_MAX_LINES = 1000;
/**
 * Positive decimal string in the item's base unit. Never convert to number.
 * Digits must fit the quantity() column of @avuny/db (12 integer + 6 decimal digits here).
 */
export declare const STOCK_MOVEMENT_QUANTITY_REGEX: RegExp;
export declare const STOCK_MOVEMENT_LIST_DEFAULT_PAGE_SIZE = 20;
export declare const STOCK_MOVEMENT_LIST_MAX_PAGE_SIZE = 100;
export declare const STOCK_MOVEMENT_ON_HAND_MAX_ITEMS = 200;
//# sourceMappingURL=constants.d.ts.map