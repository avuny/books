/**
 * Assembly cost type module constants (non-stock cost kinds used by bills of materials and assembly orders).
 * Limits that back a database check carry the constraint name.
 */

export const ASSEMBLY_COST_KINDS = ["LABOR", "MACHINE", "OVERHEAD", "SERVICE", "OTHER"] as const
export type AssemblyCostKind = (typeof ASSEMBLY_COST_KINDS)[number]

export const ASSEMBLY_COST_TYPE_NAME_MAX_LENGTH = 80 // ck_assembly_cost_type_name_len
export const ASSEMBLY_COST_TYPE_UNIT_LABEL_MAX_LENGTH = 20 // ck_assembly_cost_type_unit_label_len
export const ASSEMBLY_COST_TYPE_NOTES_MAX_LENGTH = 300 // ck_assembly_cost_type_notes_len
export const ASSEMBLY_COST_TYPE_CODE_MAX_LENGTH = 40 // ck_assembly_cost_type_code_len

export interface DefaultAssemblyCostType {
  code: string
  name: string
  kind: AssemblyCostKind
  unitLabel: string | null
}

/** Seeded per organization (assembly README Q12, SPEC R5). Users may rename or deactivate them, not delete them. */
export const DEFAULT_ASSEMBLY_COST_TYPES: readonly DefaultAssemblyCostType[] = [
  { code: "LABOR", name: "Labor", kind: "LABOR", unitLabel: "hour" },
  { code: "OVERHEAD", name: "Overhead", kind: "OVERHEAD", unitLabel: null },
] as const

export const ASSEMBLY_COST_TYPE_AUDIT_EVENTS = {
  CREATED: "assembly_cost_type.created",
  UPDATED: "assembly_cost_type.updated",
  DELETED: "assembly_cost_type.deleted",
} as const
