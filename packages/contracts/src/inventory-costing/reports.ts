import { z } from "@avuny/zod"
import { CostEntryKindSchema } from "./schemas.js"

/** Reconciliation invariants (inventory-costing SPEC section 10). */
export const RECONCILIATION_INVARIANT_IDS = ["I1", "I2", "I3", "I4", "I5", "I6", "I7"] as const
export type ReconciliationInvariantId = (typeof RECONCILIATION_INVARIANT_IDS)[number]

/** Offenders listed per invariant. The count is always the full count. */
export const RECONCILIATION_OFFENDER_LIMIT = 50

export const ReconciliationOffenderSchema = z.object({
  /** The record that breaks the rule (item, pool, entry, movement line, movement or account). */
  ref: z.string(),
  /** Short facts about the difference, for example `{ poolQty: "5.000000", stockQty: "4.000000" }`. */
  detail: z.record(z.string(), z.string().nullable()),
})
export type ReconciliationOffender = z.infer<typeof ReconciliationOffenderSchema>

export const ReconciliationInvariantResultSchema = z.object({
  id: z.enum(RECONCILIATION_INVARIANT_IDS),
  title: z.string(),
  status: z.enum(["pass", "fail"]),
  offenderCount: z.number().int(),
  offenders: z.array(ReconciliationOffenderSchema),
  /** Rows the check skips on purpose (for example legacy layers with no cost source). Not failures. */
  skippedCount: z.number().int(),
})
export type ReconciliationInvariantResult = z.infer<typeof ReconciliationInvariantResultSchema>

export const InventoryReconciliationResponseSchema = z.object({
  checkedAt: z.string(),
  /** True only when every invariant passes. */
  ok: z.boolean(),
  invariants: z.array(ReconciliationInvariantResultSchema),
  /** I7 detail: the Inventory account balance and what stock value it is compared with. */
  ledger: z.object({
    inventoryAccountMinor: z.string(),
    poolValueMinor: z.string(),
    layerValueMinor: z.string(),
    differenceMinor: z.string(),
  }),
})
export type InventoryReconciliationResponse = z.infer<typeof InventoryReconciliationResponseSchema>

export const ValuationQuerySchema = z.object({
  itemId: z.string().uuid().optional(),
  method: z.enum(["fifo", "weighted_average"]).optional(),
  /** FIFO layers only: weighted average pools are organization wide, so they are left out of a warehouse view. */
  warehouseId: z.string().uuid().optional(),
  /** YYYY-MM-DD, end of that day (UTC). Omit for now. */
  asOf: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    .optional(),
})
export type ValuationQuery = z.infer<typeof ValuationQuerySchema>

export const ValuationRowSchema = z.object({
  itemId: z.string(),
  itemName: z.string().nullable(),
  method: z.enum(["fifo", "weighted_average"]),
  warehouseId: z.string().nullable(),
  qty: z.string(),
  valueMinor: z.string(),
})
export type ValuationRow = z.infer<typeof ValuationRowSchema>

export const ValuationReportResponseSchema = z.object({
  asOf: z.string().nullable(),
  rows: z.array(ValuationRowSchema),
  totalValueMinor: z.string(),
})
export type ValuationReportResponse = z.infer<typeof ValuationReportResponseSchema>

export const CostLedgerQuerySchema = z.object({
  itemId: z.string().uuid().optional(),
  kind: CostEntryKindSchema.optional(),
  zeroCostOnly: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
  backdatedOnly: z.enum(["true", "false"]).transform((v) => v === "true").optional(),
  from: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  to: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  limit: z.coerce.number().int().min(1).max(200).default(50),
  offset: z.coerce.number().int().min(0).default(0),
})
export type CostLedgerQuery = z.infer<typeof CostLedgerQuerySchema>

export const CostLedgerEntrySchema = z.object({
  id: z.string(),
  poolId: z.string(),
  itemId: z.string(),
  itemName: z.string().nullable(),
  seq: z.number().int(),
  kind: CostEntryKindSchema,
  effectiveAt: z.string(),
  qtyDelta: z.string(),
  valueDeltaMinor: z.string(),
  qtyAfter: z.string(),
  valueAfterMinor: z.string(),
  costSource: z.string(),
  isZeroCost: z.boolean(),
  zeroCostReason: z.string().nullable(),
  isBackdated: z.boolean(),
  movementLineId: z.string().nullable(),
})
export type CostLedgerEntry = z.infer<typeof CostLedgerEntrySchema>

export const CostLedgerResponseSchema = z.object({
  items: z.array(CostLedgerEntrySchema),
  total: z.number().int(),
})
export type CostLedgerResponse = z.infer<typeof CostLedgerResponseSchema>

/** FIFO layers that need an owner look: legacy rows with no cost source, or flagged by the backfill report. */
export const LegacyReviewRowSchema = z.object({
  layerId: z.string(),
  itemId: z.string(),
  itemName: z.string().nullable(),
  receivedQty: z.string(),
  remainingQty: z.string(),
  receivedValueMinor: z.string(),
  receivedAt: z.string(),
  needsReview: z.boolean(),
  hasCostSource: z.boolean(),
})
export const LegacyReviewResponseSchema = z.object({ items: z.array(LegacyReviewRowSchema), total: z.number().int() })
export type LegacyReviewResponse = z.infer<typeof LegacyReviewResponseSchema>
