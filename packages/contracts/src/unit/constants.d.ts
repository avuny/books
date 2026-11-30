/**
 * What a unit measures. A unit collection may only mix units of ONE type
 * (you cannot convert kg to meters), so the type of every unit in a collection
 * must equal the type of its base unit.
 */
export declare const UNIT_TYPES: readonly ["count", "weight", "length", "area", "volume"];
export type UnitType = (typeof UNIT_TYPES)[number];
export declare const UNIT_NAME_MIN_LENGTH = 1;
export declare const UNIT_NAME_MAX_LENGTH = 60;
export declare const UNIT_SYMBOL_MIN_LENGTH = 1;
export declare const UNIT_SYMBOL_MAX_LENGTH = 16;
export declare const UNIT_SEARCH_MAX_LENGTH = 100;
export declare const UNIT_LIST_DEFAULT_PAGE_SIZE = 50;
export declare const UNIT_LIST_MAX_PAGE_SIZE = 100;
/**
 * Numeric storage for stock quantities: numeric(18, 6).
 * Always stored in the ITEM'S BASE UNIT.
 */
export declare const QUANTITY_PRECISION = 18;
export declare const QUANTITY_SCALE = 6;
/** Decimal string that fits numeric(18, 6): up to 12 integer and 6 fraction digits. */
export declare const UNIT_QUANTITY_PATTERN: RegExp;
export declare const UNIT_AUDIT_EVENTS: {
    readonly UNIT_CREATED: "unit.created";
    readonly UNIT_UPDATED: "unit.updated";
    readonly UNIT_DEACTIVATED: "unit.deactivated";
    readonly UNIT_DELETED: "unit.deleted";
};
export type UnitAuditEvent = (typeof UNIT_AUDIT_EVENTS)[keyof typeof UNIT_AUDIT_EVENTS];
//# sourceMappingURL=constants.d.ts.map