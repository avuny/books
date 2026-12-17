import { randomUUID } from "node:crypto"
import { and, eq, inArray, isNull, lt, or, sql } from "drizzle-orm"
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

/**
 * The lease is free when no request holds it: never taken, or taken and expired.
 *
 * This is drizzle expressions rather than a raw `sql` fragment on purpose. A raw fragment carrying its own `or`
 * nested inside `and(...)` is not parenthesised by drizzle, and `a and b and c and d or e` binds as
 * `(a and b and c and d) or e`, which made the whole guard true whenever the lease had expired (#1613 review).
 */
const leaseIsFree = () => or(isNull(posSales.claimedUntil), lt(posSales.claimedUntil, sql`now()`))

/**
 * The lease belongs to the runner that took it (#1672). A runner whose lease expired is no longer the owner, so its
 * `release` and its writes must be no-ops rather than a handover: `release` used to clear whatever lease was on the
 * row, which is how a late step dropped a cancel's lease in the middle of its reversal.
 */
const leaseIsHeldBy = (token: string) => eq(posSales.claimToken, token)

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
      //
      // Only a row that is still in flight is claimable, and only while its lease is free (#1613 review). The lease
      // condition alone used to let a COMPLETED, COMPENSATED or CANCELLED row be claimed once its lease clock passed,
      // because a finished row carries no lease: a retry after a cancel then posted the remaining documents and
      // completed a sale whose earlier ones had been reversed.
      //
      // The token it writes is the claim on the lease (#1672): every write this runner makes names it, and a runner
      // whose lease expired cannot clear or write over a lease another request has taken since.
      const token = randomUUID()
      const rows = await db
        .update(posSales)
        .set({
          status: "PROCESSING",
          failedStep: null,
          updatedAt: sql`now()`,
          claimedUntil: sql`now() + make_interval(secs => ${POS_SALE_LEASE_SECONDS})`,
          claimToken: token,
        })
        .where(
          and(
            eq(posSales.orgId, orgId),
            eq(posSales.id, id),
            inArray(posSales.status, ["FAILED", "PROCESSING"]),
            leaseIsFree()
          )
        )
        .returning({ id: posSales.id })
      return rows.length === 1 ? token : null
    },

    /**
     * The lease for a caller that reverses the sale instead of advancing it (#1613 review). The status is left
     * exactly as it was, so a cancel of a FAILED sale does not erase the step and code that say why it failed.
     * Refuses a finished row and a row whose lease is live: a cancel must not reverse documents underneath a step
     * that is posting.
     */
    async claimLease(orgId, id) {
      const token = randomUUID()
      const rows = await db
        .update(posSales)
        .set({
          updatedAt: sql`now()`,
          claimedUntil: sql`now() + make_interval(secs => ${POS_SALE_LEASE_SECONDS})`,
          claimToken: token,
        })
        .where(
          and(
            eq(posSales.orgId, orgId),
            eq(posSales.id, id),
            inArray(posSales.status, ["PROCESSING", "FAILED"]),
            leaseIsFree()
          )
        )
        .returning({ id: posSales.id })
      return rows.length === 1 ? token : null
    },

    async release(orgId, id, token) {
      // Only the holder can drop the lease (#1672). A runner whose lease expired is no longer the owner, so this is
      // a no-op instead of the handover it used to be: the row it would have cleared may now belong to a cancel
      // that is reversing the sale's documents.
      await db
        .update(posSales)
        .set({ claimedUntil: null, claimToken: null, updatedAt: sql`now()` })
        .where(and(eq(posSales.orgId, orgId), eq(posSales.id, id), leaseIsHeldBy(token)))
    },

    async findById(orgId, id) {
      const [row] = await db
        .select()
        .from(posSales)
        .where(and(eq(posSales.orgId, orgId), eq(posSales.id, id)))
      return row ? { sale: toRecord(row), resolvedRequest: row.resolvedRequest ?? null } : undefined
    },

    async recordStep(orgId, id, step, documentId, token) {
      // Fenced on the row still being in flight (#1624 review): a step that outlived its lease can finish after a
      // cancel reversed the sale, and pointing the row at a document created after the reversal is how a cancelled
      // sale ends up holding documents nobody reversed. A refused write tells the engine to stop.
      //
      // Fenced on the lease token too (#1672): the document is only recorded by the runner that still holds the
      // lease, so a step whose lease expired cannot point the row at what it posted under a cancel's reversal.
      const rows = await db
        .update(posSales)
        .set({ [STEP_COLUMN[step]]: documentId, updatedAt: sql`now()` })
        .where(
          and(
            eq(posSales.orgId, orgId),
            eq(posSales.id, id),
            eq(posSales.status, "PROCESSING"),
            leaseIsHeldBy(token)
          )
        )
        .returning({ id: posSales.id })
      return rows.length === 1
    },

    async markFailed(orgId, id, step, errorCode, token) {
      // The lease is dropped with the failure (#1624 review): the runner that failed this step is finished, and a
      // lease left behind for its remaining seconds made a cancel answer "still being processed" for up to fifteen
      // seconds after a step had already stopped. A row that is not being driven holds no lease.
      //
      // Fenced on PROCESSING for the same reason as recordStep: the status a cancel wrote is the one that survives.
      // Fenced on the token (#1672) so only the lease holder writes the failure, never a runner that outlived it.
      const rows = await db
        .update(posSales)
        .set({ status: "FAILED", failedStep: step, errorCode, claimedUntil: null, claimToken: null, updatedAt: sql`now()` })
        .where(
          and(
            eq(posSales.orgId, orgId),
            eq(posSales.id, id),
            eq(posSales.status, "PROCESSING"),
            leaseIsHeldBy(token)
          )
        )
        .returning({ id: posSales.id })
      return rows.length === 1
    },

    async markCompleted(orgId, id, token) {
      const rows = await db
        .update(posSales)
        .set({ status: "COMPLETED", failedStep: null, errorCode: null, claimedUntil: null, claimToken: null, updatedAt: sql`now()` })
        .where(
          and(
            eq(posSales.orgId, orgId),
            eq(posSales.id, id),
            eq(posSales.status, "PROCESSING"),
            leaseIsHeldBy(token)
          )
        )
        .returning({ id: posSales.id })
      return rows.length === 1
    },

    async markCompensated(orgId, id, errorCode, token) {
      const rows = await db
        .update(posSales)
        .set({ status: "COMPENSATED", failedStep: null, errorCode, claimedUntil: null, claimToken: null, updatedAt: sql`now()` })
        .where(
          and(
            eq(posSales.orgId, orgId),
            eq(posSales.id, id),
            eq(posSales.status, "PROCESSING"),
            leaseIsHeldBy(token)
          )
        )
        .returning({ id: posSales.id })
      return rows.length === 1
    },

    /**
     * The cashier abandoned the sale and its documents were reversed (#1613). Written only by the cancel
     * route, and only after the reversal succeeded: a row that says CANCELLED is a row whose documents are
     * reversed, never a row that hoped to be.
     *
     * Guarded on the row still being cancellable and the row count checked (#1613 review): a sale that completed
     * between the cancel's read and this write keeps COMPLETED. Reporting that back is the caller's job, because a
     * silent success here would show a cashier a cancellation that did not happen.
     */
    async markCancelled(orgId, id, token) {
      const rows = await db
        .update(posSales)
        .set({ status: "CANCELLED", failedStep: null, errorCode: null, claimedUntil: null, claimToken: null, updatedAt: sql`now()` })
        .where(
          and(
            eq(posSales.orgId, orgId),
            eq(posSales.id, id),
            inArray(posSales.status, ["PROCESSING", "FAILED"]),
            leaseIsHeldBy(token)
          )
        )
        .returning({ id: posSales.id })
      return rows.length === 1
    },
  }
}
