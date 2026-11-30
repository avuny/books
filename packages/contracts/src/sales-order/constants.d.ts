/**
 * Sales order module constants.
 * Limits that back a database check carry the constraint name.
 */
/**
 * Header status (SPEC 3.1). Only the commercial lifecycle is stored. Reservation, fulfillment,
 * billing and payment summaries are derived from line counters and child documents.
 * Clients never patch a status.
 */
export declare const SALES_ORDER_STATUSES: readonly ["DRAFT", "CONFIRMED", "CLOSED", "CANCELLED"];
export type SalesOrderStatus = (typeof SALES_ORDER_STATUSES)[number];
/** Statuses in which the order is confirmed and still open for fulfillment. */
export declare const SALES_ORDER_OPEN_STATUSES: readonly ["CONFIRMED"];
export declare const SALES_ORDER_NUMBER_PREFIX = "SO-";
export declare const SALES_ORDER_NUMBER_PAD = 6;
export declare const SALES_ORDER_NUMBER_REGEX: RegExp;
export declare const SALES_ORDER_CUSTOMER_REFERENCE_MAX_LENGTH = 64;
export declare const SALES_ORDER_NOTES_MAX_LENGTH = 1000;
export declare const SALES_ORDER_LINE_NOTES_MAX_LENGTH = 500;
export declare const SALES_ORDER_LINE_DESCRIPTION_MAX_LENGTH = 500;
export declare const SALES_ORDER_REASON_MAX_LENGTH = 500;
/** Reservation policy applied on confirm (SPEC 7.3). The default is REQUIRE_FULL_RESERVATION. */
export declare const SALES_ORDER_RESERVATION_POLICIES: readonly ["REQUIRE_FULL_RESERVATION", "ALLOW_PARTIAL_RESERVATION", "ALLOW_BACKORDER_WITHOUT_RESERVATION"];
export type SalesOrderReservationPolicy = (typeof SALES_ORDER_RESERVATION_POLICIES)[number];
export declare const SALES_ORDER_DEFAULT_RESERVATION_POLICY: SalesOrderReservationPolicy;
/** inventory_reservations.source_type for sales orders. */
export declare const SALES_ORDER_RESERVATION_SOURCE_TYPE = "SALES_ORDER";
export declare const SALES_ORDER_MAX_LINES = 500;
/** 15 digits keeps every stored amount below 2^53 (money() is a bigint in number mode). */
export declare const SALES_ORDER_MAX_MINOR_AMOUNT = 999999999999999;
/** Discount and tax rates are integer basis points (1 bp = 0.01%); 10000 = 100%. ck_sales_order_line_rate_bps */
export declare const SALES_ORDER_MAX_RATE_BPS = 10000;
export declare const SALES_ORDER_LIST_DEFAULT_PAGE_SIZE = 20;
export declare const SALES_ORDER_LIST_MAX_PAGE_SIZE = 100;
export declare const SALES_ORDER_AUDIT_EVENTS: {
    readonly CREATED: "sales_order.created";
    readonly UPDATED: "sales_order.updated";
    readonly DELETED: "sales_order.deleted";
    readonly CONFIRMED: "sales_order.confirmed";
    readonly CLOSED: "sales_order.closed";
    readonly CANCELLED: "sales_order.cancelled";
};
//# sourceMappingURL=constants.d.ts.map