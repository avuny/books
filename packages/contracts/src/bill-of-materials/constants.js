/**
 * Bill of materials module constants (recipes for assembled items).
 * Limits that back a database check carry the constraint name.
 */
export const BOM_CODE_MAX_LENGTH = 40; // ck_bom_code_len
export const BOM_NAME_MAX_LENGTH = 120; // ck_bom_name_len
export const BOM_NOTES_MAX_LENGTH = 500; // ck_bom_notes_len
export const BOM_LINE_NOTES_MAX_LENGTH = 300; // ck_bom_line_notes_len
export const BOM_COST_LINE_DESCRIPTION_MAX_LENGTH = 200; // ck_bom_cost_line_description_len
/** SPEC R4: shared with assembly orders. */
export const ASSEMBLY_MAX_COMPONENTS = 100;
/** SPEC R10. */
export const BOM_MAX_COST_LINES = 20;
/** SPEC R8: depth limit of the cycle walk. */
export const BOM_CYCLE_MAX_DEPTH = 10;
/** SPEC R7: scrap percent 0..100 with up to 2 decimals (stored numeric(5,2)). */
export const BOM_SCRAP_PERCENT_PATTERN = /^(100(\.0{1,2})?|\d{1,2}(\.\d{1,2})?)$/;
export const BILL_OF_MATERIALS_AUDIT_EVENTS = {
    CREATED: "bill_of_materials.created",
    UPDATED: "bill_of_materials.updated",
    DELETED: "bill_of_materials.deleted",
    ACTIVATED: "bill_of_materials.activated",
    DEACTIVATED: "bill_of_materials.deactivated",
    DEFAULT_SET: "bill_of_materials.default_set",
};
