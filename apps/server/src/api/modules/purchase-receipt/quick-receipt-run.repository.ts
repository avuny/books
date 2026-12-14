import { and, eq, or, sql } from "drizzle-orm"
import { purchaseReceiptRuns, type DB, type PurchaseReceiptRun } from "@avuny/db"
import type { QuickReceiptRunStep } from "@avuny/contracts"
import type {
  QuickReceiptRunRecord,
  QuickReceiptRunStore,
} from "./quick-receipt-run.engine.js"

/** A PROCESSING run whose last write is older than this is treated as abandoned and can be taken over. */
export const QUICK_RECEIPT_LEASE_SECONDS = 60

/** Which column holds the document a step belongs to. A POST step shares its create step's column. */
const STEP_COLUMN = {
  RECEIPT: "purchaseReceiptId",
  RECEIPT_POST: "purchaseReceiptId",
  BILL: "vendorBillId",
  BILL_POST: "vendorBillId",
  PAYMENT: "vendorPaymentId",
  PAYMENT_POST: "vendorPaymentId",
} as const satisfies Record<QuickReceiptRunStep, keyof typeof purchaseReceiptRuns.$inferInsert>

const toRecord = (r: PurchaseReceiptRun): QuickReceiptRunRecord => ({
  id: r.id,
  status: r.status,
  requestHash: r.requestHash,
  purchaseOrderId: r.purchaseOrderId,
  step: r.step,
  failedStep: r.failedStep,
  errorCode: r.errorCode,
  purchaseReceiptId: r.purchaseReceiptId,
  vendorBillId: r.vendorBillId,
  vendorPaymentId: r.vendorPaymentId,
  paysNow: r.paysNow,
})

/**
 * purchase_receipt_runs store. The run row is the only thing written here; the receipt, bill and payment are
 * written by the existing services inside their own transactions. Every write also refreshes updated_at, which
 * is the lease clock, so a claim taken for one step is released by the write that ends it.
 */
export function createQuickReceiptRunStore({
  db,
  createdBy,
  request,
}: {
  db: DB
  createdBy: string | null
  /** The request body that started this run, stored so another tab or a later request can resume it. */
  request: Record<string, unknown>
}): QuickReceiptRunStore {
  return {
    async findByKey(orgId, key) {
      const [row] = await db
        .select()
        .from(purchaseReceiptRuns)
        .where(
          and(
            eq(purchaseReceiptRuns.orgId, orgId),
            eq(purchaseReceiptRuns.idempotencyKey, key)
          )
        )
      return row ? toRecord(row) : undefined
    },

    async get(orgId, id) {
      const [row] = await db
        .select()
        .from(purchaseReceiptRuns)
        .where(
          and(eq(purchaseReceiptRuns.orgId, orgId), eq(purchaseReceiptRuns.id, id))
        )
      return row ? toRecord(row) : undefined
    },

    async insert(orgId, key, requestHash, purchaseOrderId, paysNow) {
      const [inserted] = await db
        .insert(purchaseReceiptRuns)
        .values({
          orgId,
          idempotencyKey: key,
          requestHash,
          purchaseOrderId,
          paysNow,
          request,
          createdBy,
        })
        .onConflictDoNothing({
          target: [purchaseReceiptRuns.orgId, purchaseReceiptRuns.idempotencyKey],
        })
        .returning()
      if (inserted) return { run: toRecord(inserted), created: true }
      const [existing] = await db
        .select()
        .from(purchaseReceiptRuns)
        .where(
          and(
            eq(purchaseReceiptRuns.orgId, orgId),
            eq(purchaseReceiptRuns.idempotencyKey, key)
          )
        )
      return { run: toRecord(existing!), created: false }
    },

    async claim(orgId, id) {
      const rows = await db
        .update(purchaseReceiptRuns)
        .set({ status: "PROCESSING", failedStep: null, errorCode: null, updatedAt: sql`now()` })
        .where(
          and(
            eq(purchaseReceiptRuns.orgId, orgId),
            eq(purchaseReceiptRuns.id, id),
            or(
              eq(purchaseReceiptRuns.status, "FAILED"),
              and(
                eq(purchaseReceiptRuns.status, "PROCESSING"),
                sql`${purchaseReceiptRuns.updatedAt} < now() - make_interval(secs => ${QUICK_RECEIPT_LEASE_SECONDS})`
              )
            )
          )
        )
        .returning({ id: purchaseReceiptRuns.id })
      return rows.length === 1
    },

    async recordStep(orgId, id, step, documentId) {
      await db
        .update(purchaseReceiptRuns)
        .set({ step, [STEP_COLUMN[step]]: documentId, updatedAt: sql`now()` })
        .where(
          and(eq(purchaseReceiptRuns.orgId, orgId), eq(purchaseReceiptRuns.id, id))
        )
    },

    async markFailed(orgId, id, step, errorCode) {
      await db
        .update(purchaseReceiptRuns)
        .set({ status: "FAILED", failedStep: step, errorCode, updatedAt: sql`now()` })
        .where(
          and(eq(purchaseReceiptRuns.orgId, orgId), eq(purchaseReceiptRuns.id, id))
        )
    },

    async markCompleted(orgId, id) {
      await db
        .update(purchaseReceiptRuns)
        .set({
          status: "COMPLETED",
          failedStep: null,
          errorCode: null,
          updatedAt: sql`now()`,
        })
        .where(
          and(eq(purchaseReceiptRuns.orgId, orgId), eq(purchaseReceiptRuns.id, id))
        )
    },

    async markCompensated(orgId, id, errorCode) {
      await db
        .update(purchaseReceiptRuns)
        .set({
          status: "COMPENSATED",
          failedStep: null,
          errorCode,
          updatedAt: sql`now()`,
        })
        .where(
          and(eq(purchaseReceiptRuns.orgId, orgId), eq(purchaseReceiptRuns.id, id))
        )
    },
  }
}
