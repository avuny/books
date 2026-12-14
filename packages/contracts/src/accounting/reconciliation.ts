import { z } from "@avuny/zod"

/**
 * Reconciliation: a read-only audit that compares what an operation EXPECTED with what the books POSTED, on the
 * operational side (stock) and the accounting side (journal). It never changes, reverses or deletes anything.
 * A mismatch is flagged for investigation, nothing more.
 *
 * Reusable by any operation that writes both operational records and accounting entries (opening stock first,
 * later adjustments, transfers, invoices, bills). A run belongs to a SUBJECT (`subjectType` + `subjectId`, for
 * example an import job) and has one line per checked fact.
 */

/** PASSED: compared and equal. MISMATCH: compared and different. NOT_VERIFIED: could not be compared (never counted as passed). */
export const RECONCILIATION_STATES = ["PASSED", "MISMATCH", "NOT_VERIFIED"] as const
export type ReconciliationState = (typeof RECONCILIATION_STATES)[number]

/** What a line compares: stock quantity, stock value, or the journal entry that books the value. */
export const RECONCILIATION_CHECKS = ["QUANTITY", "VALUE", "LEDGER"] as const
export type ReconciliationCheck = (typeof RECONCILIATION_CHECKS)[number]

/**
 * Most opening stock rows one verification checks in a single request. The Workers free plan refuses a request
 * with too many database calls, and each 200 rows cost several. Above this the run is stored as NOT_VERIFIED
 * with reason ROWS_OVER_LIMIT, never as passed.
 */
export const RECONCILIATION_MAX_ROWS = 500

export const RECONCILIATION_SUBJECT_TYPES = ["import_job"] as const
export const RECONCILIATION_KINDS = ["opening_stock"] as const

export const ReconciliationLineSchema = z.object({
  id: z.string(),
  check: z.enum(RECONCILIATION_CHECKS),
  state: z.enum(RECONCILIATION_STATES),
  /** The import row (or other source line) the check belongs to, when there is one. */
  rowNo: z.number().int().nullable(),
  itemId: z.string().nullable(),
  warehouseId: z.string().nullable(),
  /** Display names, filled when a run is read. Never stored: they follow the current item and warehouse names. */
  itemName: z.string().nullable().optional(),
  warehouseName: z.string().nullable().optional(),
  locationId: z.string().nullable(),
  /** Expected and posted values as text: a decimal quantity, or integer minor units for money. */
  expected: z.string().nullable(),
  posted: z.string().nullable(),
  /** Why a line is NOT_VERIFIED, or what differs. A stable code, not prose. */
  reason: z.string().nullable(),
})
export type ReconciliationLine = z.infer<typeof ReconciliationLineSchema>

export const ReconciliationRunSchema = z.object({
  id: z.string(),
  subjectType: z.enum(RECONCILIATION_SUBJECT_TYPES),
  subjectId: z.string(),
  kind: z.enum(RECONCILIATION_KINDS),
  status: z.enum(RECONCILIATION_STATES),
  checkedAt: z.string(),
  checkedBy: z.string().nullable(),
  rowsChecked: z.number().int(),
  passedCount: z.number().int(),
  mismatchCount: z.number().int(),
  notVerifiedCount: z.number().int(),
  /** Lines beyond this many are counted but not stored (mismatches and not verified lines are kept first). */
  linesStored: z.number().int(),
  lines: z.array(ReconciliationLineSchema),
})
export type ReconciliationRun = z.infer<typeof ReconciliationRunSchema>

/** Whole-run state: any MISMATCH wins, else any NOT_VERIFIED, else PASSED. A run with nothing checked is NOT_VERIFIED. */
export function rollupReconciliation(states: readonly ReconciliationState[]): ReconciliationState {
  if (states.length === 0) return "NOT_VERIFIED"
  if (states.includes("MISMATCH")) return "MISMATCH"
  if (states.includes("NOT_VERIFIED")) return "NOT_VERIFIED"
  return "PASSED"
}
