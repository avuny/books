/**
 * Assembly cost type module constants (non-stock cost kinds used by bills of materials and assembly orders).
 * Limits that back a database check carry the constraint name.
 */
export declare const ASSEMBLY_COST_KINDS: readonly ["LABOR", "MACHINE", "OVERHEAD", "SERVICE", "OTHER"];
export type AssemblyCostKind = (typeof ASSEMBLY_COST_KINDS)[number];
export declare const ASSEMBLY_COST_TYPE_NAME_MAX_LENGTH = 80;
export declare const ASSEMBLY_COST_TYPE_UNIT_LABEL_MAX_LENGTH = 20;
export declare const ASSEMBLY_COST_TYPE_NOTES_MAX_LENGTH = 300;
export declare const ASSEMBLY_COST_TYPE_CODE_MAX_LENGTH = 40;
export interface DefaultAssemblyCostType {
    code: string;
    name: string;
    kind: AssemblyCostKind;
    unitLabel: string | null;
}
/** Seeded per organization (assembly README Q12, SPEC R5). Users may rename or deactivate them, not delete them. */
export declare const DEFAULT_ASSEMBLY_COST_TYPES: readonly DefaultAssemblyCostType[];
export declare const ASSEMBLY_COST_TYPE_AUDIT_EVENTS: {
    readonly CREATED: "assembly_cost_type.created";
    readonly UPDATED: "assembly_cost_type.updated";
    readonly DELETED: "assembly_cost_type.deleted";
};
//# sourceMappingURL=constants.d.ts.map