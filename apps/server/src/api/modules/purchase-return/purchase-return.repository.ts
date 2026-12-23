import { and, asc, desc, eq, inArray, sql } from "drizzle-orm"
import {
  items,
  parties,
  purchaseReceiptLines,
  purchaseReceipts,
  purchaseReturnLines,
  purchaseReturns,
  stockMovementLines,
  supplierCreditNoteLines,
  supplierCreditNotes,
  units,
  vendorBillLines,
  vendorBills,
  warehouseLocations,
  type DB,
  type Tx,
} from "@avuny/db"
import { isUniqueViolation } from "../shared/pg-errors.js"
import type { PurchaseReturnRepository, ReceiptLineQuantities } from "./purchase-return.types.js"

/**
 * #1060: the return detail-lines select reads `name` from both the joined item and the
 * joined warehouse location. Every joined column here carries an explicit output name so
 * the generated SQL has one unambiguous label per column, per the joined-select rule in
 * AGENTS.md.
 */
export const detailLineSelect = {
  line: purchaseReturnLines,
  itemName: sql<string | null>`${items.name}`.as("item_name"),
  unitSymbol: sql<string | null>`${units.symbol}`.as("unit_symbol"),
  locationName: sql<string | null>`${warehouseLocations.name}`.as("location_name"),
}

export function createPurchaseReturnRepository({ db }: { db: DB }): PurchaseReturnRepository {
  const ex = (tx?: Tx) => tx ?? db

  const insertLines = async (
    exec: DB | Tx,
    orgId: string,
    purchaseReturnId: string,
    lines: Parameters<PurchaseReturnRepository["replaceLines"]>[2]
  ) => {
    if (lines.length === 0) return
    await exec.insert(purchaseReturnLines).values(lines.map((l) => ({ ...l, orgId, purchaseReturnId })))
  }

  const detailLines = (exec: DB | Tx, orgId: string, returnId: string) =>
    exec
      .select(detailLineSelect)
      .from(purchaseReturnLines)
      .leftJoin(items, and(eq(items.orgId, purchaseReturnLines.orgId), eq(items.id, purchaseReturnLines.itemId)))
      .leftJoin(units, eq(units.id, purchaseReturnLines.unitId))
      .leftJoin(
        warehouseLocations,
        and(eq(warehouseLocations.orgId, purchaseReturnLines.orgId), eq(warehouseLocations.id, purchaseReturnLines.locationId))
      )
      .where(and(eq(purchaseReturnLines.orgId, orgId), eq(purchaseReturnLines.purchaseReturnId, returnId)))
      .orderBy(asc(purchaseReturnLines.lineNo))

  const withDetail = async (exec: DB | Tx, orgId: string, head: { ret: typeof purchaseReturns.$inferSelect; receiptNumber: string | null }) => {
    const lines = await detailLines(exec, orgId, head.ret.id)
    return {
      row: { ...head.ret, purchaseReceiptNumber: head.receiptNumber },
      lines: lines.map((r) => ({ ...r.line, itemName: r.itemName, unitSymbol: r.unitSymbol, locationName: r.locationName })),
    }
  }

  return {
    async transaction(fn) {
      return db.transaction(fn)
    },

    async maxNumberSuffix(orgId, tx) {
      const [r] = await ex(tx)
        .select({ max: sql<string | null>`max(substring(${purchaseReturns.number} from 5)::bigint)` })
        .from(purchaseReturns)
        .where(eq(purchaseReturns.orgId, orgId))
      return Number(r?.max ?? 0)
    },

    async insertAggregate(orgId, values, lines, tx) {
      const exec = ex(tx)
      try {
        const [row] = await exec
          .insert(purchaseReturns)
          .values({ ...values, orgId })
          .returning()
        await insertLines(exec, orgId, row!.id, lines)
        return { ok: true, row: row! }
      } catch (err) {
        if (isUniqueViolation(err, "ux_purchase_return_org_number")) return { ok: false, reason: "number_taken" }
        throw err
      }
    },

    async findAggregate(orgId, id, tx) {
      const exec = ex(tx)
      const [row] = await exec
        .select()
        .from(purchaseReturns)
        .where(and(eq(purchaseReturns.orgId, orgId), eq(purchaseReturns.id, id)))
        .limit(1)
      if (!row) return null
      const lines = await exec
        .select()
        .from(purchaseReturnLines)
        .where(and(eq(purchaseReturnLines.orgId, orgId), eq(purchaseReturnLines.purchaseReturnId, id)))
        .orderBy(asc(purchaseReturnLines.lineNo))
      return { row, lines }
    },

    async findDetail(orgId, id, tx) {
      const exec = ex(tx)
      const [head] = await exec
        .select({ ret: purchaseReturns, receiptNumber: purchaseReceipts.number })
        .from(purchaseReturns)
        .leftJoin(
          purchaseReceipts,
          and(eq(purchaseReceipts.orgId, purchaseReturns.orgId), eq(purchaseReceipts.id, purchaseReturns.purchaseReceiptId))
        )
        .where(and(eq(purchaseReturns.orgId, orgId), eq(purchaseReturns.id, id)))
        .limit(1)
      if (!head) return null
      return withDetail(exec, orgId, head)
    },

    async listByReceipt(orgId, receiptId) {
      const heads = await db
        .select({ ret: purchaseReturns, receiptNumber: purchaseReceipts.number })
        .from(purchaseReturns)
        .leftJoin(
          purchaseReceipts,
          and(eq(purchaseReceipts.orgId, purchaseReturns.orgId), eq(purchaseReceipts.id, purchaseReturns.purchaseReceiptId))
        )
        .where(and(eq(purchaseReturns.orgId, orgId), eq(purchaseReturns.purchaseReceiptId, receiptId)))
        .orderBy(desc(purchaseReturns.createdAt), desc(purchaseReturns.id))
      const out = []
      for (const h of heads) out.push(await withDetail(db, orgId, h))
      return out
    },

    async updateHeader(orgId, id, patch, tx) {
      const [row] = await ex(tx)
        .update(purchaseReturns)
        .set(patch)
        .where(and(eq(purchaseReturns.orgId, orgId), eq(purchaseReturns.id, id)))
        .returning()
      return row ?? null
    },

    async replaceLines(orgId, id, lines, tx) {
      const exec = ex(tx)
      await exec
        .delete(purchaseReturnLines)
        .where(and(eq(purchaseReturnLines.orgId, orgId), eq(purchaseReturnLines.purchaseReturnId, id)))
      await insertLines(exec, orgId, id, lines)
    },

    async setLineCost(orgId, lineId, engineCostAmount, tx) {
      await ex(tx)
        .update(purchaseReturnLines)
        .set({ engineCostAmount })
        .where(and(eq(purchaseReturnLines.orgId, orgId), eq(purchaseReturnLines.id, lineId)))
    },

    async deleteById(orgId, id, tx) {
      await ex(tx).delete(purchaseReturns).where(and(eq(purchaseReturns.orgId, orgId), eq(purchaseReturns.id, id)))
    },

    async loadReceipt(orgId, receiptId, opts, tx) {
      const exec = ex(tx)
      const [row] = await exec
        .select()
        .from(purchaseReceipts)
        .where(and(eq(purchaseReceipts.orgId, orgId), eq(purchaseReceipts.id, receiptId)))
        .limit(1)
      if (!row) return null
      const base = exec
        .select()
        .from(purchaseReceiptLines)
        .where(and(eq(purchaseReceiptLines.orgId, orgId), eq(purchaseReceiptLines.purchaseReceiptId, receiptId)))
        .orderBy(asc(purchaseReceiptLines.lineNo))
      const lines = await (opts.lock ? base.for("update") : base)
      // The status is read again after the lock: a reversal that held the lines has finished by now.
      if (opts.lock) {
        const [fresh] = await exec
          .select({ status: purchaseReceipts.status })
          .from(purchaseReceipts)
          .where(and(eq(purchaseReceipts.orgId, orgId), eq(purchaseReceipts.id, receiptId)))
          .limit(1)
        if (fresh) row.status = fresh.status
      }
      return { row, lines }
    },

    async hasPostedCreditNotes(orgId, id, tx) {
      const [r] = await ex(tx)
        .select({ n: sql<number>`count(*)::int` })
        .from(supplierCreditNoteLines)
        .innerJoin(
          supplierCreditNotes,
          and(eq(supplierCreditNotes.orgId, supplierCreditNoteLines.orgId), eq(supplierCreditNotes.id, supplierCreditNoteLines.supplierCreditNoteId))
        )
        .innerJoin(
          purchaseReturnLines,
          and(eq(purchaseReturnLines.orgId, supplierCreditNoteLines.orgId), eq(purchaseReturnLines.id, supplierCreditNoteLines.purchaseReturnLineId))
        )
        .where(
          and(
            eq(supplierCreditNoteLines.orgId, orgId),
            eq(purchaseReturnLines.purchaseReturnId, id),
            eq(supplierCreditNotes.status, "POSTED")
          )
        )
      return (r?.n ?? 0) > 0
    },

    async quantities(orgId, receiptLineIds, excludeReturnId, tx) {
      const out = new Map<string, ReceiptLineQuantities>()
      if (receiptLineIds.length === 0) return out
      const exec = ex(tx)
      const ids = [...receiptLineIds]
      const lines = await exec
        .select({ id: purchaseReceiptLines.id, accepted: purchaseReceiptLines.acceptedBaseQty })
        .from(purchaseReceiptLines)
        .where(and(eq(purchaseReceiptLines.orgId, orgId), inArray(purchaseReceiptLines.id, ids)))
      const billed = await exec
        .select({ id: vendorBillLines.purchaseReceiptLineId, qty: sql<string>`sum(${vendorBillLines.billedBaseQty})::text` })
        .from(vendorBillLines)
        .innerJoin(vendorBills, and(eq(vendorBills.orgId, vendorBillLines.orgId), eq(vendorBills.id, vendorBillLines.vendorBillId)))
        .where(and(eq(vendorBillLines.orgId, orgId), inArray(vendorBillLines.purchaseReceiptLineId, ids), eq(vendorBills.status, "POSTED")))
        .groupBy(vendorBillLines.purchaseReceiptLineId)
      const returned = await exec
        .select({
          id: purchaseReturnLines.purchaseReceiptLineId,
          against: purchaseReturnLines.against,
          qty: sql<string>`sum(${purchaseReturnLines.baseQuantity})::text`,
        })
        .from(purchaseReturnLines)
        .innerJoin(
          purchaseReturns,
          and(eq(purchaseReturns.orgId, purchaseReturnLines.orgId), eq(purchaseReturns.id, purchaseReturnLines.purchaseReturnId))
        )
        .where(
          and(
            eq(purchaseReturnLines.orgId, orgId),
            inArray(purchaseReturnLines.purchaseReceiptLineId, ids),
            eq(purchaseReturns.status, "POSTED"),
            excludeReturnId ? sql`${purchaseReturns.id} <> ${excludeReturnId}` : undefined
          )
        )
        .groupBy(purchaseReturnLines.purchaseReceiptLineId, purchaseReturnLines.against)
      for (const l of lines) out.set(l.id, { accepted: l.accepted, billed: "0", returnedUnbilled: "0", returnedBilled: "0" })
      for (const b of billed) if (out.has(b.id)) out.get(b.id)!.billed = b.qty
      for (const r of returned) {
        const q = out.get(r.id)
        if (!q) continue
        if (r.against === "BILLED") q.returnedBilled = r.qty
        else q.returnedUnbilled = r.qty
      }
      return out
    },

    async findLocation(orgId, locationId, tx) {
      const [loc] = await ex(tx)
        .select({ id: warehouseLocations.id, warehouseId: warehouseLocations.warehouseId, isStockable: warehouseLocations.isStockable, isActive: warehouseLocations.isActive })
        .from(warehouseLocations)
        .where(and(eq(warehouseLocations.orgId, orgId), eq(warehouseLocations.id, locationId)))
        .limit(1)
      if (!loc || !loc.isActive) return null
      return { id: loc.id, warehouseId: loc.warehouseId, isStockable: loc.isStockable }
    },

    async findMovementLines(orgId, movementId, tx) {
      return ex(tx)
        .select({ id: stockMovementLines.id, lineNo: stockMovementLines.lineNo })
        .from(stockMovementLines)
        .where(and(eq(stockMovementLines.orgId, orgId), eq(stockMovementLines.movementId, movementId)))
        .orderBy(asc(stockMovementLines.lineNo))
    },

    async isWeightedAverage(orgId, itemId, tx) {
      const [row] = await ex(tx)
        .select({ method: items.inventoryValuationMethod })
        .from(items)
        .where(and(eq(items.orgId, orgId), eq(items.id, itemId)))
        .limit(1)
      return row?.method === "weighted_average"
    },
  }
}
