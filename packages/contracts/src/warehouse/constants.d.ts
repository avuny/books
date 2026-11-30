/** Warehouse module constants. Limits that back a database check carry the constraint name. */
export declare const WAREHOUSE_TYPES: readonly ["physical", "virtual"];
export type WarehouseType = (typeof WAREHOUSE_TYPES)[number];
export declare const WAREHOUSE_TYPE_PHYSICAL = "physical";
export declare const WAREHOUSE_TYPE_VIRTUAL = "virtual";
export declare const WAREHOUSE_CODE_MIN_LENGTH = 1;
export declare const WAREHOUSE_CODE_MAX_LENGTH = 32;
/** Codes are stored uppercase; the database also checks upper-case and no "/" (ck_warehouse_code_fmt). */
export declare const WAREHOUSE_CODE_REGEX: RegExp;
export declare const WAREHOUSE_NAME_MIN_LENGTH = 1;
export declare const WAREHOUSE_NAME_MAX_LENGTH = 120;
export declare const WAREHOUSE_DESCRIPTION_MAX_LENGTH = 500;
export declare const WAREHOUSE_ADDRESS_LINE_MAX_LENGTH = 200;
export declare const WAREHOUSE_CITY_MAX_LENGTH = 100;
export declare const WAREHOUSE_REGION_MAX_LENGTH = 100;
export declare const WAREHOUSE_POSTAL_CODE_MAX_LENGTH = 20;
export declare const WAREHOUSE_COUNTRY_CODE_LENGTH = 2;
/** Codes users cannot take because the system creates them (transit warehouse). */
export declare const WAREHOUSE_RESERVED_CODES: readonly ["TRANSIT"];
/** Code of the single stockable bin created when `createDefaultLocation` is set. */
export declare const WAREHOUSE_DEFAULT_LOCATION_CODE = "MAIN";
export declare const WAREHOUSE_LIST_DEFAULT_PAGE_SIZE = 20;
export declare const WAREHOUSE_LIST_MAX_PAGE_SIZE = 100;
export declare const WAREHOUSE_OPTIONS_DEFAULT_LIMIT = 20;
export declare const WAREHOUSE_OPTIONS_MAX_LIMIT = 50;
/** Must match the events declared for the `warehouse` module in the MODULES registry. */
export declare const WAREHOUSE_AUDIT_EVENTS: {
    readonly CREATED: "warehouse.created";
    readonly UPDATED: "warehouse.updated";
    readonly DELETED: "warehouse.deleted";
    readonly DEACTIVATED: "warehouse.deactivated";
    readonly REACTIVATED: "warehouse.reactivated";
    readonly DEFAULT_CHANGED: "warehouse.default_changed";
};
//# sourceMappingURL=constants.d.ts.map