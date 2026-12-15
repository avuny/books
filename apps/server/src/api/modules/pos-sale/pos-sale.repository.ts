import { and, eq, or, sql } from "drizzle-orm"
import { posSales, type DB, type PosSale } from "@avuny/db"
import type { PosSaleStep, PosSaleTaxStatus } from "@avuny/contracts"
import type { PosSaleResolvedRequest } from "@avuny/contracts"
import type { PosSaleRecord, PosSaleStore } from "./pos-sale.engine.js"

/**
 * How long a request may hold a sale's step lease. A PROCESSING sale whose last write is older than this can be
 * taken over. Short on purpose (#1549 review): a step's document id is fixed before the document is created, so a
 * takeover cannot post a second document, and the only cost of taking over too early is a repeated read - while the
 * cost of the old 60 seconds was a cashier told "still being processed" for up to a minute after a request died.
 */
export const POS_SALE_LEASE_SECONDS = 15

const STEP_COLUMN = {
  ORDER: "salesOrderId",
  DELIVERY: "salesDeliveryId",
  INVOICE: "salesInvoiceId",
  PAYMENT: "customerPaymentId",
} as const satisfies Record<PosSaleStep, keyof typeof posSales.$inferInsert>

const toRecord = (r: PosSale): PosSaleRecord => ({
  id: r.id,
  requestHash: r.requestHash,
  status: r.status,
  salesOrderId: r.salesOrderId,
  salesDeliveryId: r.salesDeliveryId,
  salesInvoiceId: r.salesInvoiceId,
  customerPaymentId: r.customerPaymentId,
  failedStep: r.failedStep,
  errorCode: r.errorCode,
  taxStatus: r.taxStatus as PosSaleTaxStatus,
})

/**
 * pos_sales store. The sale row is the only thing written here; the business documents are written by the existing
 * services inside their own transactions. Every write also refreshes updated_at, which is the lease clock.
 */
export function createPosSaleStore({
  db,
  partyId,
  createdBy,
  taxStatus,
  resolvedRequest,
}: {
  db: DB
  partyId: string
  createdBy: string | null
  taxStatus: PosSaleTaxStatus
  /** Written once with the row; every later step request resumes from it (#1549). */
  resolvedRequest: PosSaleResolvedRequest
}): PosSaleStore {
  return {
    async findByKey(orgId, key) {
      const [row] = await db.select().from(posSales).where(and(eq(posSales.orgId, orgId), eq(posSales.idempotencyKey, key)))
      return row ? toRecord(row) : undefined
    },

    async insert(orgId, key, requestHash) {
      const [inserted] = await db
        .insert(posSales)
        .values({ orgId, idempotencyKey: key, requestHash, partyId, createdBy, taxStatus, resolvedRequest })
        .onConflictDoNothing({ target: [posSales.orgId, posSales.idempotencyKey] })
        .returning()
      if (inserted) return { sale: toRecord(inserted), created: true }
      const [existing] = await db.select().from(posSales).where(and(eq(posSales.orgId, orgId), eq(posSales.idempotencyKey, key)))
      return { sale: toRecord(existing!), created: false }
    },

    async claim(orgId, id) {
      // The lease is held only while a request runs a step and is cleared when that step ends (#1549). That
      // keeps two tabs from posting the same document twice while letting the next step of the same
      // client-driven sale start immediately. A PROCESSING row with no live lease is either an interrupted
      // step or a sale whose client stopped between steps: both are resumable, never restarted.
      const rows = await db
        .update(posSales)
        .set({
          status: "PROCESSING",
          failedStep: null,
          updatedAt: sql`now()`,
          claimedUntil: sql`now() + make_interval(secs => ${POS_SALE_LEASE_SECONDS})`,
        })
        .where(
          and(
            eq(posSales.orgId, orgId),
            eq(posSales.id, id),
            or(
              eq(posSales.status, "FAILED"),
              sql`${posSales.claimedUntil} is null or ${posSales.claimedUntil} < now()`
            )
          )
        )
        .returning({ id: posSales.id })
      return rows.length === 1
    },

    async release(orgId, id) {
      await db
        .update(posSales)
        .set({ claimedUntil: null, updatedAt: sql`now()` })
        .where(and(eq(posSales.orgId, orgId), eq(posSales.id, id)))
    },

    async findById(orgId, id) {
      const [row] = await db
        .select()
        .from(posSales)
        .where(and(eq(posSales.orgId, orgId), eq(posSales.id, id)))
      return row ? { sale: toRecord(row), resolvedRequest: row.resolvedRequest ?? null } : undefined
    },

    async recordStep(orgId, id, step, documentId) {
      await db
        .update(posSales)
        .set({ [STEP_COLUMN[step]]: documentId, updatedAt: sql`now()` })
        .where(and(eq(posSales.orgId, orgId), eq(posSales.id, id)))
    },

    async markFailed(orgId, id, step, errorCode) {
      await db
        .update(posSales)
        .set({ status: "FAILED", failedStep: step, errorCode, updatedAt: sql`now()` })
        .where(and(eq(posSales.orgId, orgId), eq(posSales.id, id)))
    },

    async markCompleted(orgId, id) {
      await db
        .update(posSales)
        .set({ status: "COMPLETED", failedStep: null, errorCode: null, updatedAt: sql`now()` })
        .where(and(eq(posSales.orgId, orgId), eq(posSales.id, id)))
    },

    async markCompensated(orgId, id, errorCode) {
      await db
        .update(posSales)
        .set({ status: "COMPENSATED", failedStep: null, errorCode, updatedAt: sql`now()` })
        .where(and(eq(posSales.orgId, orgId), eq(posSales.id, id)))
    },

    /**
     * The cashier abandoned the sale and its documents were reversed (#1613). Written only by the cancel
     * route, and only after the reversal succeeded: a row that says CANCELLED is a row whose documents are
     * reversed, never a row that hoped to be.
     */
    async markCancelled(orgId, id) {
      await db
        .update(posSales)
        .set({ status: "CANCELLED", failedStep: null, errorCode: null, claimedUntil: null, updatedAt: sql`now()` })
        .where(and(eq(posSales.orgId, orgId), eq(posSales.id, id)))
    },
  }
}
