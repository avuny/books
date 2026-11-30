/**
 * Bill of materials module constants (recipes for assembled items).
 * Limits that back a database check carry the constraint name.
 */
export declare const BOM_CODE_MAX_LENGTH = 40;
export declare const BOM_NAME_MAX_LENGTH = 120;
export declare const BOM_NOTES_MAX_LENGTH = 500;
export declare const BOM_LINE_NOTES_MAX_LENGTH = 300;
export declare const BOM_COST_LINE_DESCRIPTION_MAX_LENGTH = 200;
/** SPEC R4: shared with assembly orders. */
export declare const ASSEMBLY_MAX_COMPONENTS = 100;
/** SPEC R10. */
export declare const BOM_MAX_COST_LINES = 20;
/** SPEC R8: depth limit of the cycle walk. */
export declare const BOM_CYCLE_MAX_DEPTH = 10;
/** SPEC R7: scrap percent 0..100 with up to 2 decimals (stored numeric(5,2)). */
export declare const BOM_SCRAP_PERCENT_PATTERN: RegExp;
export declare const BILL_OF_MATERIALS_AUDIT_EVENTS: {
    readonly CREATED: "bill_of_materials.created";
    readonly UPDATED: "bill_of_materials.updated";
    readonly DELETED: "bill_of_materials.deleted";
    readonly ACTIVATED: "bill_of_materials.activated";
    readonly DEACTIVATED: "bill_of_materials.deactivated";
    readonly DEFAULT_SET: "bill_of_materials.default_set";
};
//# sourceMappingURL=constants.d.ts.map