import type { MappingDefinition, TargetField } from "./schema.js";
export declare const MAPPING_ISSUE_CODES: readonly ["IMPORT_MAP_TARGET_UNKNOWN", "IMPORT_MAP_TARGET_PROTECTED", "IMPORT_MAP_DUPLICATE_TARGET", "IMPORT_MAP_REQUIRED_MISSING", "IMPORT_MAP_UNCONFIRMED", "IMPORT_MAP_REF_ON_NON_REF", "IMPORT_MAP_UPDATE_FIELD", "IMPORT_MAP_VALUE_MAP_MISSING", "IMPORT_MAP_COLUMN_UNKNOWN"];
export type MappingIssueCode = (typeof MAPPING_ISSUE_CODES)[number];
export interface MappingIssue {
    code: MappingIssueCode;
    target?: string;
    column?: string;
}
export interface ValidateOptions {
    /** Header texts of the uploaded file. When set, rules that read a missing column are reported. */
    headers?: readonly string[];
    /** For UPDATE_ONLY and UPSERT: fields the user chose to update. Each must be in the descriptor `updatable` list. */
    updatableFields?: readonly string[];
    descriptorUpdatable?: readonly string[];
}
/**
 * Semantic checks for a mapping (field-mapping.md sections 6 and 7): targets exist and are importable,
 * no duplicate targets, required fields covered, low confidence matches confirmed, reference steps only on
 * reference fields, value maps exist, update set inside `updatable`. Pure.
 */
export declare function validateMapping(def: MappingDefinition, targets: readonly TargetField[], opts?: ValidateOptions): MappingIssue[];
//# sourceMappingURL=validate.d.ts.map