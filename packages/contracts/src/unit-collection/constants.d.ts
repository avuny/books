export declare const UNIT_COLLECTION_NAME_MIN_LENGTH = 1;
export declare const UNIT_COLLECTION_NAME_MAX_LENGTH = 120;
/** Sanity cap on units per collection (service-enforced, not a DB constraint). */
export declare const UNIT_COLLECTION_MAX_UNITS = 20;
/**
 * Numeric storage for conversion factors: numeric(24, 12).
 * factor = how many BASE units one of this unit equals:
 *   base_quantity = entered_quantity * conversion_factor
 *   300 cm * 0.01 = 3 m. The base unit itself has factor 1.
 */
export declare const CONVERSION_FACTOR_PRECISION = 24;
export declare const CONVERSION_FACTOR_SCALE = 12;
/** The base unit's own row in a collection always has this factor. */
export declare const UNIT_BASE_CONVERSION_FACTOR = "1";
export declare const UNIT_COLLECTION_SEARCH_MAX_LENGTH = 100;
export declare const UNIT_COLLECTION_LIST_DEFAULT_PAGE_SIZE = 20;
export declare const UNIT_COLLECTION_LIST_MAX_PAGE_SIZE = 100;
/** Decimal string that fits numeric(24, 12): up to 12 integer and 12 fraction digits. */
export declare const UNIT_CONVERSION_FACTOR_PATTERN: RegExp;
export declare const UNIT_COLLECTION_AUDIT_EVENTS: {
    readonly COLLECTION_CREATED: "unit_collection.created";
    readonly COLLECTION_UPDATED: "unit_collection.updated";
    readonly COLLECTION_DELETED: "unit_collection.deleted";
};
export type UnitCollectionAuditEvent = (typeof UNIT_COLLECTION_AUDIT_EVENTS)[keyof typeof UNIT_COLLECTION_AUDIT_EVENTS];
//# sourceMappingURL=constants.d.ts.map