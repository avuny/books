import { and, asc, desc, eq, sql } from "drizzle-orm"
import {
  items,
  purchaseOrders,
  purchaseReceiptLines,
  purchaseReturns,
  purchaseReceipts,
  units,
  vendorBillLines,
  vendorBills,
  warehouseLocations,
  type DB,
  type Tx,
} from "@avuny/db"
import { isUniqueViolation } from "../shared/pg-errors.js"
import type { PurchaseReceiptRepository } from "./purchase-receipt.types.js"

/**
 * #1060: the receipt detail-lines select reads `name` from both the joined item and the
 * joined warehouse location. Every joined column here carries an explicit output name so
 * the generated SQL has one unambiguous label per column, per the joined-select rule in
 * AGENTS.md.
 */
export const detailLineSelect = {
  line: purchaseReceiptLines,
  itemName: sql<string | null>`${items.name}`.as("item_name"),
  unitSymbol: sql<string | null>`${units.symbol}`.as("unit_symbol"),
  locationName: sql<string | null>`${warehouseLocations.name}`.as("location_name"),
  billedBaseQty: sql<string>`coalesce((select sum(vbl.billed_base_qty) from ${vendorBillLines} vbl join ${vendorBills} vb on vb.org_id = vbl.org_id and vb.id = vbl.vendor_bill_id where vbl.org_id = ${purchaseReceiptLines.orgId} and vbl.purchase_receipt_line_id = ${purchaseReceiptLines.id} and vb.status = 'POSTED'), 0)::text`,
}

export function createPurchaseReceiptRepository({ db }: { db: DB }): PurchaseReceiptRepository {
  const ex = (tx?: Tx) => tx ?? db

  const insertLines = async (
    exec: DB | Tx,
    orgId: string,
    purchaseReceiptId: string,
    lines: Parameters<PurchaseReceiptRepository["replaceLines"]>[2]
  ) => {
    if (lines.length === 0) return
    await exec.insert(purchaseReceiptLines).values(lines.map((l) => ({ ...l, orgId, purchaseReceiptId })))
  }

  const detailLines = (exec: DB | Tx, orgId: string, where: ReturnType<typeof and>) =>
    exec
      .select(detailLineSelect)
      .from(purchaseReceiptLines)
      .leftJoin(items, and(eq(items.orgId, purchaseReceiptLines.orgId), eq(items.id, purchaseReceiptLines.itemId)))
      .leftJoin(units, eq(units.id, purchaseReceiptLines.unitId))
      .leftJoin(
        warehouseLocations,
        and(eq(warehouseLocations.orgId, purchaseReceiptLines.orgId), eq(warehouseLocations.id, purchaseReceiptLines.locationId))
      )
      .where(and(eq(purchaseReceiptLines.orgId, orgId), where))
      .orderBy(asc(purchaseReceiptLines.lineNo))

  return {
    async transaction(fn) {
      return db.transaction(fn)
    },

    async maxNumberSuffix(orgId, tx) {
      const [r] = await ex(tx)
        .select({ max: sql<string | null>`max(substring(${purchaseReceipts.number} from 4)::bigint)` })
        .from(purchaseReceipts)
        .where(eq(purchaseReceipts.orgId, orgId))
      return Number(r?.max ?? 0)
    },

    async insertAggregate(orgId, values, lines, tx) {
      const exec = ex(tx)
      try {
        const [row] = await exec
          .insert(purchaseReceipts)
          .values({ ...values, orgId })
          .returning()
        await insertLines(exec, orgId, row!.id, lines)
        return { ok: true, row: row! }
      } catch (err) {
        if (isUniqueViolation(err, "ux_purchase_receipt_org_number")) return { ok: false, reason: "number_taken" }
        throw err
      }
    },

    async findAggregate(orgId, id, tx) {
      const exec = ex(tx)
      const [row] = await exec
        .select()
        .from(purchaseReceipts)
        .where(and(eq(purchaseReceipts.orgId, orgId), eq(purchaseReceipts.id, id)))
        .limit(1)
      if (!row) return null
      const lines = await exec
        .select()
        .from(purchaseReceiptLines)
        .where(and(eq(purchaseReceiptLines.orgId, orgId), eq(purchaseReceiptLines.purchaseReceiptId, id)))
        .orderBy(asc(purchaseReceiptLines.lineNo))
      return { row, lines }
    },

    async findDetail(orgId, id, tx) {
      const exec = ex(tx)
      const [head] = await exec
        .select({ receipt: purchaseReceipts, purchaseOrderNumber: purchaseOrders.number })
        .from(purchaseReceipts)
        .leftJoin(
          purchaseOrders,
          and(eq(purchaseOrders.orgId, purchaseReceipts.orgId), eq(purchaseOrders.id, purchaseReceipts.purchaseOrderId))
        )
        .where(and(eq(purchaseReceipts.orgId, orgId), eq(purchaseReceipts.id, id)))
        .limit(1)
      if (!head) return null
      const lines = await detailLines(exec, orgId, eq(purchaseReceiptLines.purchaseReceiptId, id))
      return {
        row: { ...head.receipt, purchaseOrderNumber: head.purchaseOrderNumber },
        lines: lines.map((r) => ({ ...r.line, itemName: r.itemName, unitSymbol: r.unitSymbol, locationName: r.locationName, billedBaseQty: r.billedBaseQty })),
      }
    },

    async listByOrder(orgId, purchaseOrderId) {
      const heads = await db
        .select({ receipt: purchaseReceipts, purchaseOrderNumber: purchaseOrders.number })
        .from(purchaseReceipts)
        .leftJoin(
          purchaseOrders,
          and(eq(purchaseOrders.orgId, purchaseReceipts.orgId), eq(purchaseOrders.id, purchaseReceipts.purchaseOrderId))
        )
        .where(and(eq(purchaseReceipts.orgId, orgId), eq(purchaseReceipts.purchaseOrderId, purchaseOrderId)))
        .orderBy(desc(purchaseReceipts.createdAt), desc(purchaseReceipts.id))
      const out = []
      for (const h of heads) {
        const lines = await detailLines(db, orgId, eq(purchaseReceiptLines.purchaseReceiptId, h.receipt.id))
        out.push({
          row: { ...h.receipt, purchaseOrderNumber: h.purchaseOrderNumber },
          lines: lines.map((r) => ({ ...r.line, itemName: r.itemName, unitSymbol: r.unitSymbol, locationName: r.locationName, billedBaseQty: r.billedBaseQty })),
        })
      }
      return out
    },

    async updateHeader(orgId, id, patch, tx) {
      const [row] = await ex(tx)
        .update(purchaseReceipts)
        .set(patch)
        .where(and(eq(purchaseReceipts.orgId, orgId), eq(purchaseReceipts.id, id)))
        .returning()
      return row ?? null
    },

    async replaceLines(orgId, id, lines, tx) {
      const exec = ex(tx)
      await exec
        .delete(purchaseReceiptLines)
        .where(and(eq(purchaseReceiptLines.orgId, orgId), eq(purchaseReceiptLines.purchaseReceiptId, id)))
      await insertLines(exec, orgId, id, lines)
    },

    async hasPostedBills(orgId, id, tx) {
      const [r] = await ex(tx)
        .select({ n: sql<number>`count(*)::int` })
        .from(vendorBillLines)
        .innerJoin(vendorBills, and(eq(vendorBills.orgId, vendorBillLines.orgId), eq(vendorBills.id, vendorBillLines.vendorBillId)))
        .where(and(eq(vendorBillLines.orgId, orgId), eq(vendorBillLines.purchaseReceiptId, id), eq(vendorBills.status, "POSTED")))
      return (r?.n ?? 0) > 0
    },

    /** Locks the receipt lines, then reports whether a POSTED return exists. Same lock order as return posting. */
    async hasPostedReturns(orgId, id, tx) {
      await ex(tx)
        .select({ id: purchaseReceiptLines.id })
        .from(purchaseReceiptLines)
        .where(and(eq(purchaseReceiptLines.orgId, orgId), eq(purchaseReceiptLines.purchaseReceiptId, id)))
        .for("update")
      const [r] = await ex(tx)
        .select({ n: sql<number>`count(*)::int` })
        .from(purchaseReturns)
        .where(and(eq(purchaseReturns.orgId, orgId), eq(purchaseReturns.purchaseReceiptId, id), eq(purchaseReturns.status, "POSTED")))
      return (r?.n ?? 0) > 0
    },

    async setLineBatch(orgId, lineId, batchId, tx) {
      await ex(tx)
        .update(purchaseReceiptLines)
        .set({ batchId })
        .where(and(eq(purchaseReceiptLines.orgId, orgId), eq(purchaseReceiptLines.id, lineId)))
    },

    async deleteById(orgId, id, tx) {
      await ex(tx)
        .delete(purchaseReceipts)
        .where(and(eq(purchaseReceipts.orgId, orgId), eq(purchaseReceipts.id, id)))
    },
  }
}
