import { z } from "@avuny/zod"
import { ASSEMBLY_ORDER_STATUSES } from "./constants.js"

/** Assembly reconciliation invariants (assembly-order SPEC section 10, AC15). */
export const ASSEMBLY_RECONCILIATION_INVARIANT_IDS = ["I1", "I2", "I3", "I4", "I5", "I6"] as const
export type AssemblyReconciliationInvariantId = (typeof ASSEMBLY_RECONCILIATION_INVARIANT_IDS)[number]

/** Offenders listed per invariant. The count is always the full count. */
export const ASSEMBLY_RECONCILIATION_OFFENDER_LIMIT = 50

export const AssemblyReconciliationOffenderSchema = z.object({
  /** The record that breaks the rule (order, consumption, layer or journal entry). */
  ref: z.string(),
  /** Short facts about the difference, for example `{ consumptionValue: "1200", outputValue: "1100" }`. */
  detail: z.record(z.string(), z.string().nullable()),
})
export type AssemblyReconciliationOffender = z.infer<typeof AssemblyReconciliationOffenderSchema>

export const AssemblyReconciliationInvariantResultSchema = z.object({
  id: z.enum(ASSEMBLY_RECONCILIATION_INVARIANT_IDS),
  title: z.string(),
  status: z.enum(["pass", "fail"]),
  offenderCount: z.number().int(),
  offenders: z.array(AssemblyReconciliationOffenderSchema),
  /** Rows the check skips on purpose (for example the layer part of I5 on a weighted average output). Not failures. */
  skippedCount: z.number().int(),
})
export type AssemblyReconciliationInvariantResult = z.infer<typeof AssemblyReconciliationInvariantResultSchema>

export const AssemblyReconciliationResponseSchema = z.object({
  checkedAt: z.string(),
  /** True only when every invariant passes. */
  ok: z.boolean(),
  invariants: z.array(AssemblyReconciliationInvariantResultSchema),
})
export type AssemblyReconciliationResponse = z.infer<typeof AssemblyReconciliationResponseSchema>

/* ------------------------------------------------------------------------------------------------
 * Reports (SPEC section 10 items 1 to 3). Read only, scoped to one organization.
 * ---------------------------------------------------------------------------------------------- */

const dateOnly = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const AssemblyOrdersSummaryQuerySchema = z.object({
  /** YYYY-MM-DD, the assembly date (the organization time zone date on the order), inclusive. */
  from: dateOnly.optional(),
  to: dateOnly.optional(),
})
export type AssemblyOrdersSummaryQuery = z.infer<typeof AssemblyOrdersSummaryQuerySchema>

export const AssemblyOrdersSummaryRowSchema = z.object({
  status: z.enum(ASSEMBLY_ORDER_STATUSES),
  warehouseId: z.string(),
  warehouseName: z.string().nullable(),
  orders: z.number().int(),
  totalCostMinor: z.string(),
  currency: z.string().nullable(),
})
export type AssemblyOrdersSummaryRow = z.infer<typeof AssemblyOrdersSummaryRowSchema>

export const AssemblyOrdersSummaryResponseSchema = z.object({
  from: z.string().nullable(),
  to: z.string().nullable(),
  rows: z.array(AssemblyOrdersSummaryRowSchema),
  totalOrders: z.number().int(),
  totalCostMinor: z.string(),
})
export type AssemblyOrdersSummaryResponse = z.infer<typeof AssemblyOrdersSummaryResponseSchema>

export const AssemblyCostBreakdownComponentSchema = z.object({
  itemId: z.string(),
  itemName: z.string().nullable(),
  /** What was actually consumed once the order is posted; the planned quantity while it is a draft. */
  baseQty: z.string(),
  valueMinor: z.string(),
})
export const AssemblyCostBreakdownCostSchema = z.object({
  costTypeId: z.string(),
  costTypeName: z.string().nullable(),
  description: z.string().nullable(),
  amountMinor: z.string(),
})
export const AssemblyCostBreakdownResponseSchema = z.object({
  orderId: z.string(),
  number: z.string(),
  status: z.enum(ASSEMBLY_ORDER_STATUSES),
  currency: z.string().nullable(),
  materialCostMinor: z.string(),
  additionalCostMinor: z.string(),
  totalCostMinor: z.string(),
  outputBaseQty: z.string(),
  /** Total cost per one base unit of output, in minor units with 6 decimals (for example "270.000000"). Null when the output quantity is zero. */
  costPerUnitMinor: z.string().nullable(),
  components: z.array(AssemblyCostBreakdownComponentSchema),
  additionalCosts: z.array(AssemblyCostBreakdownCostSchema),
})
export type AssemblyCostBreakdownResponse = z.infer<typeof AssemblyCostBreakdownResponseSchema>

export const AssemblyComponentUsageQuerySchema = z.object({
  from: dateOnly.optional(),
  to: dateOnly.optional(),
  itemId: z.string().uuid().optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
})
export type AssemblyComponentUsageQuery = z.infer<typeof AssemblyComponentUsageQuerySchema>

export const AssemblyComponentUsageRowSchema = z.object({
  itemId: z.string(),
  itemName: z.string().nullable(),
  /** Actual consumed base quantity on POSTED orders in the period. */
  actualBaseQty: z.string(),
  /** What the BOM scaling planned for the same orders. Null when no line carried a plan. */
  plannedBaseQty: z.string().nullable(),
  /** Actual minus planned (yield variance), null when there is no plan to compare with. */
  varianceBaseQty: z.string().nullable(),
  orders: z.number().int(),
  /** Component lines with no plan behind them, so the variance is only partial for this item. */
  ordersWithoutPlan: z.number().int(),
})
export type AssemblyComponentUsageRow = z.infer<typeof AssemblyComponentUsageRowSchema>

export const AssemblyComponentUsageResponseSchema = z.object({
  from: z.string().nullable(),
  to: z.string().nullable(),
  rows: z.array(AssemblyComponentUsageRowSchema),
  total: z.number().int(),
})
export type AssemblyComponentUsageResponse = z.infer<typeof AssemblyComponentUsageResponseSchema>

/* ------------------------------------------------------------------------------------------------
 * R5 absorbed versus actual (SPEC section 9). Read only, per organization and period.
 * ---------------------------------------------------------------------------------------------- */

export const AssemblyAbsorptionQuerySchema = z.object({
  /** YYYY-MM-DD, the journal entry date, inclusive. */
  from: dateOnly.optional(),
  to: dateOnly.optional(),
})
export type AssemblyAbsorptionQuery = z.infer<typeof AssemblyAbsorptionQuerySchema>

const absorptionAccount = z.object({
  accountId: z.string(),
  accountCode: z.string(),
  accountName: z.string(),
})

/** One cost type under the expense account its actual cost sits on. Absorbed is attributed from posted order lines. */
export const AssemblyAbsorptionCostTypeSchema = z.object({
  costTypeId: z.string(),
  costTypeName: z.string().nullable(),
  absorbedMinor: z.string(),
})
export type AssemblyAbsorptionCostType = z.infer<typeof AssemblyAbsorptionCostTypeSchema>

/** One expense account with its actual cost counted once, whatever number of cost types point at it. */
export const AssemblyAbsorptionAccountSchema = z.object({
  accountId: z.string(),
  accountCode: z.string(),
  accountName: z.string(),
  actualMinor: z.string(),
  costTypes: z.array(AssemblyAbsorptionCostTypeSchema),
})
export type AssemblyAbsorptionAccount = z.infer<typeof AssemblyAbsorptionAccountSchema>

/** A cost type with no expense account. Its absorbed cost is known, its actual cost is not, so it is not a zero. */
export const AssemblyAbsorptionIncompleteSchema = z.object({
  costTypeId: z.string(),
  costTypeName: z.string().nullable(),
  absorbedMinor: z.string(),
})
export type AssemblyAbsorptionIncomplete = z.infer<typeof AssemblyAbsorptionIncompleteSchema>

export const AssemblyAbsorptionResponseSchema = z.object({
  from: z.string().nullable(),
  to: z.string().nullable(),
  /** The organization's mapped absorption account. Null when the mapping is missing (for example a custom account already uses 5600). */
  absorbedAccount: absorptionAccount.nullable(),
  /** Credits to the absorption account from posted assembly journals in the period. */
  absorbedMinor: z.string(),
  /** Debits net of credits on the expense accounts the cost types name, each account counted once. */
  actualMinor: z.string(),
  /** False when at least one cost type has no expense account, so actualMinor is a floor, not the whole picture. */
  actualComplete: z.boolean(),
  /** actual - absorbed. Positive is under absorbed, negative is over absorbed. */
  differenceMinor: z.string(),
  variance: z.enum(["UNDER", "OVER", "NONE"]),
  accounts: z.array(AssemblyAbsorptionAccountSchema),
  incomplete: z.array(AssemblyAbsorptionIncompleteSchema),
  /** Net movement on the absorption account in the period from every source, for the check below. */
  accountMovementMinor: z.string().nullable(),
  /** MATCH when the assembly journals explain the whole account movement. UNMAPPED when there is no account. */
  accountCheck: z.enum(["MATCH", "MISMATCH", "UNMAPPED"]),
})
export type AssemblyAbsorptionResponse = z.infer<typeof AssemblyAbsorptionResponseSchema>
