/** Warehouse location module constants. Limits that back a database check carry the constraint name. */
export declare const WAREHOUSE_LOCATION_TYPES: readonly ["zone", "area", "dock", "aisle", "rack", "bay", "level", "shelf", "bin", "virtual_bin"];
export type WarehouseLocationType = (typeof WAREHOUSE_LOCATION_TYPES)[number];
export declare const WAREHOUSE_LOCATION_PURPOSES: readonly ["storage", "receiving", "picking", "shipping", "staging", "quarantine", "in_transit", "production"];
export type WarehouseLocationPurpose = (typeof WAREHOUSE_LOCATION_PURPOSES)[number];
export declare const WAREHOUSE_LOCATION_DEFAULT_PURPOSE = "storage";
/**
 * Placement rank. A child must have a strictly greater rank than its parent; levels may be
 * skipped; any type may be a root. level and shelf share a rank, so they never nest.
 */
export declare const WAREHOUSE_LOCATION_TYPE_RANK: Readonly<Record<WarehouseLocationType, number>>;
export declare const WAREHOUSE_LOCATION_MAX_TREE_DEPTH = 6;
/** Only these types may hold stock. zone, aisle, rack and bay are structural containers. */
export declare const WAREHOUSE_LOCATION_STOCKABLE_TYPES: readonly ["area", "dock", "level", "shelf", "bin", "virtual_bin"];
/** Types that are stockable unless the caller says otherwise. */
export declare const WAREHOUSE_LOCATION_DEFAULT_STOCKABLE_TYPES: readonly ["bin", "virtual_bin"];
/** Types allowed inside a virtual warehouse; virtual_bin is allowed ONLY there. */
export declare const WAREHOUSE_LOCATION_VIRTUAL_WAREHOUSE_TYPES: readonly ["virtual_bin", "area"];
/** Capability defaults per purpose (applied only to stockable locations; explicit values win). */
export declare const WAREHOUSE_LOCATION_PURPOSE_FLAGS: Readonly<Record<WarehouseLocationPurpose, {
    isPickable: boolean;
    isReceivable: boolean;
}>>;
export declare const WAREHOUSE_LOCATION_CODE_MIN_LENGTH = 1;
export declare const WAREHOUSE_LOCATION_CODE_MAX_LENGTH = 32;
/** Stored uppercase; the database also checks upper-case and no "/" (ck_warehouse_location_code_fmt). */
export declare const WAREHOUSE_LOCATION_CODE_REGEX: RegExp;
export declare const WAREHOUSE_LOCATION_CODE_PREFIX_REGEX: RegExp;
export declare const WAREHOUSE_LOCATION_CODE_SEPARATOR = "/";
export declare const WAREHOUSE_LOCATION_FULL_CODE_MAX_LENGTH = 255;
export declare const WAREHOUSE_LOCATION_NAME_MIN_LENGTH = 1;
export declare const WAREHOUSE_LOCATION_NAME_MAX_LENGTH = 120;
export declare const WAREHOUSE_LOCATION_BARCODE_MIN_LENGTH = 1;
export declare const WAREHOUSE_LOCATION_BARCODE_MAX_LENGTH = 64;
export declare const WAREHOUSE_LOCATION_BARCODE_REGEX: RegExp;
export declare const WAREHOUSE_LOCATION_BARCODE_PREFIX = "LOC-";
export declare const WAREHOUSE_LOCATION_BARCODE_RANDOM_LENGTH = 12;
export declare const WAREHOUSE_LOCATION_BLOCK_REASON_MAX_LENGTH = 255;
export declare const WAREHOUSE_LOCATION_SORT_ORDER_MAX = 1000000;
/** Decimal-string formats (numeric columns come back as strings; never convert to number). */
export declare const WAREHOUSE_LOCATION_DIMENSION_REGEX: RegExp;
export declare const WAREHOUSE_LOCATION_WEIGHT_REGEX: RegExp;
export declare const WAREHOUSE_LOCATION_VOLUME_REGEX: RegExp;
export declare const WAREHOUSE_LOCATION_BULK_MAX_NODES = 5000;
export declare const WAREHOUSE_LOCATION_BULK_MAX_LEVELS = 7;
export declare const WAREHOUSE_LOCATION_BULK_PAD_MAX = 8;
export declare const WAREHOUSE_LOCATION_BULK_PREFIX_MAX_LENGTH = 24;
export declare const WAREHOUSE_LOCATION_BULK_SAMPLE_SIZE = 20;
export declare const WAREHOUSE_LOCATION_TREE_MAX_NODES = 20000;
export declare const WAREHOUSE_LOCATION_LIST_DEFAULT_PAGE_SIZE = 20;
export declare const WAREHOUSE_LOCATION_LIST_MAX_PAGE_SIZE = 100;
export declare const WAREHOUSE_LOCATION_OPTIONS_DEFAULT_LIMIT = 20;
export declare const WAREHOUSE_LOCATION_OPTIONS_MAX_LIMIT = 50;
/** What a stock posting intends to do; used by assertPostable. */
export declare const WAREHOUSE_LOCATION_POSTING_INTENTS: readonly ["receive", "issue", "move_in", "move_out", "adjust"];
export type WarehouseLocationPostingIntent = (typeof WAREHOUSE_LOCATION_POSTING_INTENTS)[number];
/**
 * System location roles for virtual counterparties outside regular physical storage.
 * Used by stock movements (e.g. supplier receipts, customer deliveries, inventory adjustments, production, in-transit).
 */
export declare const WAREHOUSE_LOCATION_SYSTEM_ROLES: readonly ["supplier", "customer", "adjustment", "production", "transit"];
export type WarehouseLocationSystemRole = (typeof WAREHOUSE_LOCATION_SYSTEM_ROLES)[number];
/** Must match the events declared for the `warehouse_location` module in the MODULES registry. */
export declare const WAREHOUSE_LOCATION_AUDIT_EVENTS: {
    readonly CREATED: "warehouse_location.created";
    readonly BULK_CREATED: "warehouse_location.bulk_created";
    readonly UPDATED: "warehouse_location.updated";
    readonly DELETED: "warehouse_location.deleted";
    readonly DEACTIVATED: "warehouse_location.deactivated";
    readonly REACTIVATED: "warehouse_location.reactivated";
    readonly MOVED: "warehouse_location.moved";
    readonly BLOCKED: "warehouse_location.blocked";
    readonly UNBLOCKED: "warehouse_location.unblocked";
    readonly BARCODE_CHANGED: "warehouse_location.barcode_changed";
};
//# sourceMappingURL=constants.d.ts.map