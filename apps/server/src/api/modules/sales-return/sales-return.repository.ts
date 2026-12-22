import { and, asc, desc, eq, gte, inArray, lte, sql } from "drizzle-orm"
import {
  batches,
  inventoryCostAllocations,
  inventoryCostLayers,
  items,
  salesCreditNotes,
  salesDeliveryLines,
  salesDeliveries,
  salesReturnLines,
  salesReturns,
  stockMovementLines,
  units,
  warehouseLocations,
  type DB,
  type Tx,
} from "@avuny/db"
import { isUniqueViolation } from "../shared/pg-errors.js"
import type { DeliveryLineQuantities, SalesReturnRepository } from "./sales-return.types.js"

/**
 * #1060: the return detail-lines select reads `name` from both the joined item and the
 * joined warehouse location. Every joined column here carries an explicit output name so
 * the generated SQL has one unambiguous label per column, per the joined-select rule in
 * AGENTS.md.
 */
export const detailLineSelect = {
  line: salesReturnLines,
  itemName: sql<string | null>`${items.name}`.as("item_name"),
  unitSymbol: sql<string | null>`${units.symbol}`.as("unit_symbol"),
  locationName: sql<string | null>`${warehouseLocations.name}`.as("location_name"),
  batchNumber: sql<string | null>`${batches.batchNumber}`.as("batch_number"),
}

export function createSalesReturnRepository({ db }: { db: DB }): SalesReturnRepository {
  const ex = (tx?: Tx) => tx ?? db

  const insertLines = async (
    exec: DB | Tx,
    orgId: string,
    salesReturnId: string,
    lines: Parameters<SalesReturnRepository["replaceLines"]>[2]
  ) => {
    if (lines.length === 0) return
    await exec.insert(salesReturnLines).values(lines.map((l) => ({ ...l, orgId, salesReturnId })))
  }

  /** Lines for one return or for a whole page of them: callers never pass an empty list. */
  const detailLines = (exec: DB | Tx, orgId: string, returnIds: readonly string[]) =>
    exec
      .select(detailLineSelect)
      .from(salesReturnLines)
      .leftJoin(items, and(eq(items.orgId, salesReturnLines.orgId), eq(items.id, salesReturnLines.itemId)))
      .leftJoin(units, eq(units.id, salesReturnLines.unitId))
      .leftJoin(
        warehouseLocations,
        and(eq(warehouseLocations.orgId, salesReturnLines.orgId), eq(warehouseLocations.id, salesReturnLines.locationId))
      )
      .leftJoin(
        batches,
        and(
          eq(batches.orgId, salesReturnLines.orgId),
          eq(batches.itemId, salesReturnLines.itemId),
          eq(batches.id, salesReturnLines.batchId)
        )
      )
      .where(
        and(eq(salesReturnLines.orgId, orgId), inArray(salesReturnLines.salesReturnId, [...returnIds]))
      )
      .orderBy(asc(salesReturnLines.lineNo))

  /** The line shape every read returns: the row plus the names the list and detail screens show. */
  const toLineDetail = (r: {
    line: typeof salesReturnLines.$inferSelect
    itemName: string | null
    unitSymbol: string | null
    locationName: string | null
    batchNumber: string | null
  }) => ({
    ...r.line,
    itemName: r.itemName,
    unitSymbol: r.unitSymbol,
    locationName: r.locationName,
    batchNumber: r.batchNumber,
  })

  const withDetail = async (
    exec: DB | Tx,
    orgId: string,
    head: { ret: typeof salesReturns.$inferSelect; deliveryNumber: string | null }
  ) => {
    const lines = await detailLines(exec, orgId, [head.ret.id])
    return {
      row: { ...head.ret, salesDeliveryNumber: head.deliveryNumber },
      lines: lines.map(toLineDetail),
    }
  }

  const headSelect = (exec: DB | Tx) =>
    exec
      .select({ ret: salesReturns, deliveryNumber: salesDeliveries.number })
      .from(salesReturns)
      .leftJoin(
        salesDeliveries,
        and(eq(salesDeliveries.orgId, salesReturns.orgId), eq(salesDeliveries.id, salesReturns.salesDeliveryId))
      )

  return {
    async transaction(fn) {
      return db.transaction(fn)
    },

    async maxNumberSuffix(orgId, tx) {
      const [r] = await ex(tx)
        .select({ max: sql<string | null>`max(substring(${salesReturns.number} from 4)::bigint)` })
        .from(salesReturns)
        .where(eq(salesReturns.orgId, orgId))
      return Number(r?.max ?? 0)
    },

    async insertAggregate(orgId, values, lines, tx) {
      const exec = ex(tx)
      try {
        const [row] = await exec
          .insert(salesReturns)
          .values({ ...values, orgId })
          .returning()
        await insertLines(exec, orgId, row!.id, lines)
        return { ok: true, row: row! }
      } catch (err) {
        if (isUniqueViolation(err, "ux_sales_return_org_number")) return { ok: false, reason: "number_taken" }
        throw err
      }
    },

    async findAggregate(orgId, id, tx, opts) {
      const exec = ex(tx)
      const header = exec
        .select()
        .from(salesReturns)
        .where(and(eq(salesReturns.orgId, orgId), eq(salesReturns.id, id)))
        .limit(1)
      // Post and reverse take the header lock: a second request waits here and then sees the new status
      // instead of reading DRAFT twice and posting the movement, the layers and the entry a second time.
      const [row] = await (opts?.lock ? header.for("update") : header)
      if (!row) return null
      const lines = await exec
        .select()
        .from(salesReturnLines)
        .where(and(eq(salesReturnLines.orgId, orgId), eq(salesReturnLines.salesReturnId, id)))
        .orderBy(asc(salesReturnLines.lineNo))
      return { row, lines }
    },

    async findDetail(orgId, id, tx) {
      const exec = ex(tx)
      const [head] = await headSelect(exec)
        .where(and(eq(salesReturns.orgId, orgId), eq(salesReturns.id, id)))
        .limit(1)
      if (!head) return null
      return withDetail(exec, orgId, head)
    },

    async list(orgId, filter) {
      const where = and(
        eq(salesReturns.orgId, orgId),
        filter.status ? eq(salesReturns.status, filter.status) : undefined,
        filter.partyId ? eq(salesReturns.partyId, filter.partyId) : undefined,
        filter.salesDeliveryId ? eq(salesReturns.salesDeliveryId, filter.salesDeliveryId) : undefined,
        filter.from ? gte(salesReturns.returnDate, filter.from) : undefined,
        filter.to ? lte(salesReturns.returnDate, filter.to) : undefined
      )
      // The page and the total come from the same filter, so a client can page without guessing.
      const [counted] = await db
        .select({ total: sql<number>`count(*)::int` })
        .from(salesReturns)
        .where(where)
      const heads = await headSelect(db)
        .where(where)
        .orderBy(desc(salesReturns.createdAt), desc(salesReturns.id))
        .limit(filter.pageSize)
        .offset((filter.page - 1) * filter.pageSize)
      const total = counted?.total ?? 0
      if (heads.length === 0) return { rows: [], total }

      // One line query for the whole page instead of one per head (Bot-001's review of #802).
      const ids = heads.map((h) => h.ret.id)
      const lines = await detailLines(db, orgId, ids)
      const byReturn = new Map<string, ReturnType<typeof toLineDetail>[]>()
      for (const r of lines) {
        const bucket = byReturn.get(r.line.salesReturnId)
        if (bucket) bucket.push(toLineDetail(r))
        else byReturn.set(r.line.salesReturnId, [toLineDetail(r)])
      }
      return {
        rows: heads.map((h) => ({
          row: { ...h.ret, salesDeliveryNumber: h.deliveryNumber },
          lines: byReturn.get(h.ret.id) ?? [],
        })),
        total,
      }
    },

    async updateHeader(orgId, id, patch, tx) {
      const [row] = await ex(tx)
        .update(salesReturns)
        .set(patch)
        .where(and(eq(salesReturns.orgId, orgId), eq(salesReturns.id, id)))
        .returning()
      return row ?? null
    },

    async replaceLines(orgId, id, lines, tx) {
      const exec = ex(tx)
      await exec
        .delete(salesReturnLines)
        .where(and(eq(salesReturnLines.orgId, orgId), eq(salesReturnLines.salesReturnId, id)))
      await insertLines(exec, orgId, id, lines)
    },

    async deleteById(orgId, id, tx) {
      await ex(tx).delete(salesReturns).where(and(eq(salesReturns.orgId, orgId), eq(salesReturns.id, id)))
    },

    async loadDelivery(orgId, deliveryId, opts, tx) {
      const exec = ex(tx)
      const [row] = await exec
        .select()
        .from(salesDeliveries)
        .where(and(eq(salesDeliveries.orgId, orgId), eq(salesDeliveries.id, deliveryId)))
        .limit(1)
      if (!row) return null
      const base = exec
        .select()
        .from(salesDeliveryLines)
        .where(and(eq(salesDeliveryLines.orgId, orgId), eq(salesDeliveryLines.salesDeliveryId, deliveryId)))
        .orderBy(asc(salesDeliveryLines.lineNo))
      const lines = await (opts.lock ? base.for("update") : base)
      if (opts.lock) {
        // Read the status again after the lock: a reversal that held the lines has finished by now.
        const [fresh] = await exec
          .select({ status: salesDeliveries.status })
          .from(salesDeliveries)
          .where(and(eq(salesDeliveries.orgId, orgId), eq(salesDeliveries.id, deliveryId)))
          .limit(1)
        if (fresh) row.status = fresh.status
      }
      return { row, lines }
    },

    async quantities(orgId, deliveryLineIds, excludeReturnId, tx) {
      const out = new Map<string, DeliveryLineQuantities>()
      if (deliveryLineIds.length === 0) return out
      const exec = ex(tx)
      const ids = [...deliveryLineIds]
      const delivered = await exec
        .select({ id: salesDeliveryLines.id, qty: salesDeliveryLines.baseQuantity })
        .from(salesDeliveryLines)
        .where(and(eq(salesDeliveryLines.orgId, orgId), inArray(salesDeliveryLines.id, ids)))
      const returned = await exec
        .select({
          id: salesReturnLines.salesDeliveryLineId,
          qty: sql<string>`sum(${salesReturnLines.baseQuantity})::text`,
        })
        .from(salesReturnLines)
        .innerJoin(
          salesReturns,
          and(eq(salesReturns.orgId, salesReturnLines.orgId), eq(salesReturns.id, salesReturnLines.salesReturnId))
        )
        .where(
          and(
            eq(salesReturnLines.orgId, orgId),
            inArray(salesReturnLines.salesDeliveryLineId, ids),
            eq(salesReturns.status, "POSTED"),
            excludeReturnId ? sql`${salesReturns.id} <> ${excludeReturnId}` : undefined
          )
        )
        .groupBy(salesReturnLines.salesDeliveryLineId)
      for (const l of delivered) out.set(l.id, { delivered: l.qty, returned: "0" })
      for (const r of returned) {
        const q = out.get(r.id)
        if (q) q.returned = r.qty
      }
      return out
    },

    async findLocation(orgId, locationId, tx) {
      const [loc] = await ex(tx)
        .select({
          id: warehouseLocations.id,
          warehouseId: warehouseLocations.warehouseId,
          isStockable: warehouseLocations.isStockable,
          isActive: warehouseLocations.isActive,
        })
        .from(warehouseLocations)
        .where(and(eq(warehouseLocations.orgId, orgId), eq(warehouseLocations.id, locationId)))
        .limit(1)
      if (!loc || !loc.isActive) return null
      return { id: loc.id, warehouseId: loc.warehouseId, isStockable: loc.isStockable }
    },

    async movementLines(orgId, movementId, tx) {
      return ex(tx)
        .select({
          id: stockMovementLines.id,
          lineNo: stockMovementLines.lineNo,
          itemId: stockMovementLines.itemId,
          batchId: stockMovementLines.batchId,
          quantity: stockMovementLines.quantity,
        })
        .from(stockMovementLines)
        .where(and(eq(stockMovementLines.orgId, orgId), eq(stockMovementLines.movementId, movementId)))
        .orderBy(asc(stockMovementLines.lineNo))
    },

    async allocationsByDeliveryLine(orgId, deliveryLineIds, tx) {
      const out = new Map<string, { id: string; batchId: string | null; quantity: string }[]>()
      if (deliveryLineIds.length === 0) return out
      const rows = await ex(tx)
        .select({
          id: stockMovementLines.id,
          sourceLineId: stockMovementLines.sourceLineId,
          batchId: stockMovementLines.batchId,
          quantity: stockMovementLines.quantity,
        })
        .from(stockMovementLines)
        .where(
          and(eq(stockMovementLines.orgId, orgId), inArray(stockMovementLines.sourceLineId, [...deliveryLineIds]))
        )
        .orderBy(asc(stockMovementLines.lineNo))
      for (const r of rows) {
        if (!r.sourceLineId) continue
        const list = out.get(r.sourceLineId) ?? []
        list.push({ id: r.id, batchId: r.batchId, quantity: r.quantity })
        out.set(r.sourceLineId, list)
      }
      return out
    },

    async returnedByAllocation(orgId, movementLineIds, excludeReturnId, tx) {
      const out = new Map<string, string>()
      if (movementLineIds.length === 0) return out
      const rows = await ex(tx)
        .select({
          id: salesReturnLines.stockMovementLineId,
          qty: sql<string>`sum(${salesReturnLines.baseQuantity})::text`,
        })
        .from(salesReturnLines)
        .innerJoin(
          salesReturns,
          and(eq(salesReturns.orgId, salesReturnLines.orgId), eq(salesReturns.id, salesReturnLines.salesReturnId))
        )
        .where(
          and(
            eq(salesReturnLines.orgId, orgId),
            inArray(salesReturnLines.stockMovementLineId, [...movementLineIds]),
            eq(salesReturns.status, "POSTED"),
            excludeReturnId ? sql`${salesReturns.id} <> ${excludeReturnId}` : undefined
          )
        )
        .groupBy(salesReturnLines.stockMovementLineId)
      for (const r of rows) if (r.id) out.set(r.id, r.qty)
      return out
    },

    async allocationCosts(orgId, movementLineIds, tx) {
      const out = new Map<
        string,
        {
          id: string
          quantity: string
          batchId: string | null
          allocations: { costLayerId: string; allocatedQty: string; allocatedValue: number }[]
        }
      >()
      if (movementLineIds.length === 0) return out
      const rows = await ex(tx)
        .select({
          id: stockMovementLines.id,
          quantity: stockMovementLines.quantity,
          batchId: stockMovementLines.batchId,
          costLayerId: inventoryCostAllocations.costLayerId,
          allocatedQty: inventoryCostAllocations.allocatedQty,
          allocatedValue: inventoryCostAllocations.allocatedValue,
          layerReceivedAt: inventoryCostLayers.receivedAt,
        })
        .from(stockMovementLines)
        .innerJoin(
          inventoryCostAllocations,
          and(
            eq(inventoryCostAllocations.orgId, stockMovementLines.orgId),
            eq(inventoryCostAllocations.outgoingMovementLineId, stockMovementLines.id)
          )
        )
        .innerJoin(inventoryCostLayers, eq(inventoryCostLayers.id, inventoryCostAllocations.costLayerId))
        .where(and(eq(stockMovementLines.orgId, orgId), inArray(stockMovementLines.id, [...movementLineIds])))
        .orderBy(asc(stockMovementLines.lineNo), asc(inventoryCostLayers.receivedAt), asc(inventoryCostLayers.id))
      for (const r of rows) {
        const entry = out.get(r.id) ?? { id: r.id, quantity: r.quantity, batchId: r.batchId, allocations: [] }
        entry.allocations.push({
          costLayerId: r.costLayerId,
          allocatedQty: r.allocatedQty,
          allocatedValue: r.allocatedValue,
        })
        out.set(r.id, entry)
      }
      return out
    },

    async layersOfMovementLines(orgId, movementLineIds, tx) {
      const out = new Map<
        string,
        { id: string; receivedQty: string; remainingQty: string; receivedValue: number; remainingValue: number }[]
      >()
      if (movementLineIds.length === 0) return out
      const rows = await ex(tx)
        .select({
          sourceMovementLineId: inventoryCostLayers.sourceMovementLineId,
          id: inventoryCostLayers.id,
          receivedQty: inventoryCostLayers.receivedQty,
          remainingQty: inventoryCostLayers.remainingQty,
          receivedValue: inventoryCostLayers.receivedValue,
          remainingValue: inventoryCostLayers.remainingValue,
        })
        .from(inventoryCostLayers)
        .where(
          and(eq(inventoryCostLayers.orgId, orgId), inArray(inventoryCostLayers.sourceMovementLineId, [...movementLineIds]))
        )
      for (const r of rows) {
        if (!r.sourceMovementLineId) continue
        const list = out.get(r.sourceMovementLineId) ?? []
        list.push({
          id: r.id,
          receivedQty: r.receivedQty,
          remainingQty: r.remainingQty,
          receivedValue: r.receivedValue,
          remainingValue: r.remainingValue,
        })
        out.set(r.sourceMovementLineId, list)
      }
      return out
    },

    async setLineCost(orgId, lineId, costAmount, tx) {
      await ex(tx)
        .update(salesReturnLines)
        .set({ costAmount, updatedAt: new Date() })
        .where(and(eq(salesReturnLines.orgId, orgId), eq(salesReturnLines.id, lineId)))
    },

    /** R27: a credit note linked to the return (salesReturnId written at creation, #967) blocks its reversal until the note is reversed. */
    async hasLiveCreditNote(orgId, salesReturnId, tx) {
      const [row] = await ex(tx)
        .select({ id: salesCreditNotes.id })
        .from(salesCreditNotes)
        .where(
          and(
            eq(salesCreditNotes.orgId, orgId),
            eq(salesCreditNotes.salesReturnId, salesReturnId),
            sql`${salesCreditNotes.status} <> 'REVERSED'`
          )
        )
        .limit(1)
      return Boolean(row)
    },

    async batchNumbers(orgId, batchIds, tx) {
      const out = new Map<string, string>()
      if (batchIds.length === 0) return out
      const rows = await ex(tx)
        .select({ id: batches.id, batchNumber: batches.batchNumber })
        .from(batches)
        .where(and(eq(batches.orgId, orgId), inArray(batches.id, [...batchIds])))
      for (const r of rows) out.set(r.id, r.batchNumber)
      return out
    },
  }
}
