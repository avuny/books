/**
 * Assembly order module constants (the posting document of the assembly module).
 * Limits that back a database check carry the constraint name.
 */
import { ASSEMBLY_MAX_COMPONENTS } from "../bill-of-materials/constants.js"

/** SPEC R32: `ASM-` plus six digits, unique per organization. */
export const ASSEMBLY_ORDER_NUMBER_PREFIX = "ASM-"
export const ASSEMBLY_ORDER_NUMBER_PATTERN = /^ASM-[0-9]{6,}$/
export const ASSEMBLY_ORDER_NUMBER_SQL_PATTERN = "^ASM-[0-9]{6,}$"

export const ASSEMBLY_ORDER_NOTES_MAX_LENGTH = 500 // ck_assembly_order_notes_len
export const ASSEMBLY_COMPONENT_NOTES_MAX_LENGTH = 300 // ck_assembly_component_notes_len
export const ASSEMBLY_COST_LINE_DESCRIPTION_MAX_LENGTH = 200 // ck_assembly_cost_line_description_len
export const ASSEMBLY_REVERSE_REASON_MAX_LENGTH = 500 // ck_assembly_order_reverse_reason_len
export const ASSEMBLY_BATCH_NUMBER_MAX_LENGTH = 60 // ck_assembly_output_batch_number_len

/** SPEC R4: exactly one output row in v1 (service enforced, no unique index on purpose). */
export const ASSEMBLY_MAX_OUTPUTS = 1
/** SPEC R6: component lines per order, shared with the BOM limit. */
export const ASSEMBLY_MAX_COMPONENT_LINES = ASSEMBLY_MAX_COMPONENTS
/** SPEC R21: additional cost lines per order. */
export const ASSEMBLY_MAX_COST_LINES = 20
/** SPEC R6: movement lines the post may expand to. */
export const ASSEMBLY_MAX_MOVEMENT_LINES = 1000

export const ASSEMBLY_ORDER_STATUSES = ["DRAFT", "POSTED", "REVERSED", "CANCELLED"] as const
export type AssemblyOrderStatus = (typeof ASSEMBLY_ORDER_STATUSES)[number]

/** SPEC R35: only SINGLE_STEP in v1; the column exists so staged production needs no migration. */
export const ASSEMBLY_ORDER_MODES = ["SINGLE_STEP"] as const
export type AssemblyOrderMode = (typeof ASSEMBLY_ORDER_MODES)[number]

/** SPEC R13: the batch number used when a batch-tracked output gets none typed by the user. */
export const defaultAssemblyBatchNumber = (orderNumber: string): string => orderNumber

export const ASSEMBLY_ORDER_AUDIT_EVENTS = {
  CREATED: "assembly_order.created",
  UPDATED: "assembly_order.updated",
  DELETED: "assembly_order.deleted",
  POSTED: "assembly_order.posted",
  REVERSED: "assembly_order.reversed",
  CANCELLED: "assembly_order.cancelled",
} as const
