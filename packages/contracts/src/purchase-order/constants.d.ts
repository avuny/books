/**
 * Purchase order module constants.
 * Limits that back a database check carry the constraint name.
 */
/**
 * Header status. DRAFT, CONFIRMED, CLOSED and CANCELLED are explicit lifecycle states set by
 * the purchase order service; the shipping/receiving states in between are derived from the line
 * counters by `derivePurchaseOrderStatus` and written by the posting services. Clients never
 * patch a status.
 */
export declare const PURCHASE_ORDER_STATUSES: readonly ["DRAFT", "CONFIRMED", "PARTIALLY_SHIPPED", "IN_TRANSIT", "PARTIALLY_RECEIVED", "RECEIVED", "CLOSED", "CANCELLED"];
export type PurchaseOrderStatus = (typeof PURCHASE_ORDER_STATUSES)[number];
/** Statuses in which the order is confirmed and still open for fulfillment. */
export declare const PURCHASE_ORDER_OPEN_STATUSES: readonly ["CONFIRMED", "PARTIALLY_SHIPPED", "IN_TRANSIT", "PARTIALLY_RECEIVED"];
export declare const PURCHASE_ORDER_NUMBER_PREFIX = "PO-";
export declare const PURCHASE_ORDER_NUMBER_PAD = 6;
export declare const PURCHASE_ORDER_NUMBER_REGEX: RegExp;
export declare const PURCHASE_ORDER_SUPPLIER_REFERENCE_MAX_LENGTH = 64;
export declare const PURCHASE_ORDER_NOTES_MAX_LENGTH = 1000;
export declare const PURCHASE_ORDER_LINE_NOTES_MAX_LENGTH = 500;
export declare const PURCHASE_ORDER_LINE_DESCRIPTION_MAX_LENGTH = 500;
export declare const PURCHASE_ORDER_REASON_MAX_LENGTH = 500;
export declare const PURCHASE_ORDER_MAX_LINES = 500;
/** 15 digits keeps every stored amount below 2^53 (money() is a bigint in number mode). */
export declare const PURCHASE_ORDER_MAX_MINOR_AMOUNT = 999999999999999;
/** Discount and tax rates are integer basis points (1 bp = 0.01%); 10000 = 100%. ck_purchase_order_line_rate_bps */
export declare const PURCHASE_ORDER_MAX_RATE_BPS = 10000;
export declare const PURCHASE_ORDER_LIST_DEFAULT_PAGE_SIZE = 20;
export declare const PURCHASE_ORDER_LIST_MAX_PAGE_SIZE = 100;
export declare const PURCHASE_ORDER_AUDIT_EVENTS: {
    readonly CREATED: "purchase_order.created";
    readonly UPDATED: "purchase_order.updated";
    readonly DELETED: "purchase_order.deleted";
    readonly CONFIRMED: "purchase_order.confirmed";
    readonly CLOSED: "purchase_order.closed";
    readonly CANCELLED: "purchase_order.cancelled";
};
//# sourceMappingURL=constants.d.ts.map