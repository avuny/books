import { and, asc, count, desc, eq, gte, ilike, inArray, isNull, lte, or, sql } from "drizzle-orm"
import { ASSEMBLY_ORDER_NUMBER_PREFIX } from "@avuny/contracts"
import {
  assemblyCostTypes,
  assemblyOrderComponents,
  assemblyOrderConsumptions,
  assemblyOrderCostLines,
  assemblyOrderOutputs,
  assemblyOrders,
  batches,
  billsOfMaterials,
  items,
  stockMovementLines,
  stockMovements,
  units,
  warehouseLocations,
  warehouses,
  type DB,
  type Tx,
} from "@avuny/db"
import { isUniqueViolation } from "../shared/pg-errors.js"
import type { AssemblyOrderAggregate, AssemblyOrderRepository } from "./assembly-order.types.js"

export function createAssemblyOrderRepository({ db }: { db: DB }): AssemblyOrderRepository {
  const ex = (tx?: Tx) => tx ?? db

  const nameMap = async <T extends { id: string; v: string | null }>(rows: T[]) =>
    new Map(rows.filter((r) => r.v !== null).map((r) => [r.id, r.v as string]))

  return {
    transaction<T>(fn: (tx: Tx) => Promise<T>): Promise<T> {
      return db.transaction(fn)
    },

    async nextNumber(orgId, tx) {
      await tx.execute(sql`select pg_advisory_xact_lock(hashtext(${"assembly_order:" + orgId}))`)
      const [row] = await tx
        .select({
          max: sql<string | null>`max(substring(${assemblyOrders.number} from ${"^" + ASSEMBLY_ORDER_NUMBER_PREFIX + "([0-9]+)$"})::bigint)`,
        })
        .from(assemblyOrders)
        .where(eq(assemblyOrders.orgId, orgId))
      const next = BigInt(row?.max ?? 0) + 1n
      return `${ASSEMBLY_ORDER_NUMBER_PREFIX}${next.toString().padStart(6, "0")}`
    },

    async list(orgId, f, tx) {
      const outputFilter = f.outputItemId
        ? sql`exists (select 1 from ${assemblyOrderOutputs} o where o.assembly_order_id = ${assemblyOrders.id} and o.org_id = ${orgId} and o.item_id = ${f.outputItemId})`
        : undefined
      const where = and(
        eq(assemblyOrders.orgId, orgId),
        f.status ? eq(assemblyOrders.status, f.status) : undefined,
        f.from ? gte(assemblyOrders.assemblyDate, f.from) : undefined,
        f.to ? lte(assemblyOrders.assemblyDate, f.to) : undefined,
        f.warehouseId ? eq(assemblyOrders.warehouseId, f.warehouseId) : undefined,
        f.search ? ilike(assemblyOrders.number, `%${f.search}%`) : undefined,
        outputFilter
      )
      const [rows, [t]] = await Promise.all([
        ex(tx)
          .select()
          .from(assemblyOrders)
          .where(where)
          .orderBy(desc(assemblyOrders.assemblyDate), desc(assemblyOrders.number))
          .offset(f.offset)
          .limit(f.limit),
        ex(tx).select({ n: count() }).from(assemblyOrders).where(where),
      ])
      return { rows, total: Number(t?.n ?? 0) }
    },

    async findById(orgId, id, tx) {
      const [row] = await ex(tx)
        .select()
        .from(assemblyOrders)
        .where(and(eq(assemblyOrders.orgId, orgId), eq(assemblyOrders.id, id)))
        .limit(1)
      return row ?? null
    },

    async lockById(orgId, id, tx) {
      const [row] = await tx
        .select()
        .from(assemblyOrders)
        .where(and(eq(assemblyOrders.orgId, orgId), eq(assemblyOrders.id, id)))
        .for("update")
        .limit(1)
      return row ?? null
    },

    async findAggregate(orgId, id, tx): Promise<AssemblyOrderAggregate | null> {
      const order = await this.findById(orgId, id, tx)
      if (!order) return null
      const [components, outputs, costLines, consumptions] = await Promise.all([
        ex(tx)
          .select()
          .from(assemblyOrderComponents)
          .where(and(eq(assemblyOrderComponents.orgId, orgId), eq(assemblyOrderComponents.assemblyOrderId, id)))
          .orderBy(asc(assemblyOrderComponents.lineNo)),
        ex(tx)
          .select()
          .from(assemblyOrderOutputs)
          .where(and(eq(assemblyOrderOutputs.orgId, orgId), eq(assemblyOrderOutputs.assemblyOrderId, id)))
          .orderBy(asc(assemblyOrderOutputs.lineNo)),
        ex(tx)
          .select()
          .from(assemblyOrderCostLines)
          .where(and(eq(assemblyOrderCostLines.orgId, orgId), eq(assemblyOrderCostLines.assemblyOrderId, id)))
          .orderBy(asc(assemblyOrderCostLines.lineNo)),
        ex(tx)
          .select()
          .from(assemblyOrderConsumptions)
          .where(and(eq(assemblyOrderConsumptions.orgId, orgId), eq(assemblyOrderConsumptions.assemblyOrderId, id))),
      ])
      return { order, components, outputs, costLines, consumptions }
    },

    async outputSummaries(orgId, orderIds, tx) {
      if (!orderIds.length) return []
      return ex(tx)
        .select({
          assemblyOrderId: assemblyOrderOutputs.assemblyOrderId,
          itemId: assemblyOrderOutputs.itemId,
          qty: assemblyOrderOutputs.qty,
          unitId: assemblyOrderOutputs.unitId,
        })
        .from(assemblyOrderOutputs)
        .where(
          and(
            eq(assemblyOrderOutputs.orgId, orgId),
            inArray(assemblyOrderOutputs.assemblyOrderId, [...new Set(orderIds)])
          )
        )
    },

    async insert(orgId, header, number, components, outputs, costLines, tx) {
      try {
        const [row] = await tx
          .insert(assemblyOrders)
          .values({ ...header, orgId, number })
          .returning()
        if (!row) throw new Error("Assembly order insert returned no row")
        if (components.length)
          await tx.insert(assemblyOrderComponents).values(components.map((c) => ({ ...c, orgId, assemblyOrderId: row.id })))
        if (outputs.length)
          await tx.insert(assemblyOrderOutputs).values(outputs.map((o) => ({ ...o, orgId, assemblyOrderId: row.id })))
        if (costLines.length)
          await tx.insert(assemblyOrderCostLines).values(costLines.map((c) => ({ ...c, orgId, assemblyOrderId: row.id })))
        return { ok: true as const, row }
      } catch (err) {
        if (isUniqueViolation(err, "ux_assembly_order_org_number")) return { ok: false as const, reason: "number_taken" as const }
        throw err
      }
    },

    async updateHeader(orgId, id, patch, tx) {
      const [row] = await tx
        .update(assemblyOrders)
        .set({ ...patch, updatedAt: new Date() })
        .where(and(eq(assemblyOrders.orgId, orgId), eq(assemblyOrders.id, id)))
        .returning()
      return row ?? null
    },

    async replaceChildren(orgId, orderId, parts, tx) {
      if (parts.components !== undefined) {
        await tx
          .delete(assemblyOrderComponents)
          .where(and(eq(assemblyOrderComponents.orgId, orgId), eq(assemblyOrderComponents.assemblyOrderId, orderId)))
        if (parts.components.length)
          await tx.insert(assemblyOrderComponents).values(parts.components.map((c) => ({ ...c, orgId, assemblyOrderId: orderId })))
      }
      if (parts.outputs !== undefined) {
        await tx
          .delete(assemblyOrderOutputs)
          .where(and(eq(assemblyOrderOutputs.orgId, orgId), eq(assemblyOrderOutputs.assemblyOrderId, orderId)))
        if (parts.outputs.length)
          await tx.insert(assemblyOrderOutputs).values(parts.outputs.map((o) => ({ ...o, orgId, assemblyOrderId: orderId })))
      }
      if (parts.costLines !== undefined) {
        await tx
          .delete(assemblyOrderCostLines)
          .where(and(eq(assemblyOrderCostLines.orgId, orgId), eq(assemblyOrderCostLines.assemblyOrderId, orderId)))
        if (parts.costLines.length)
          await tx.insert(assemblyOrderCostLines).values(parts.costLines.map((c) => ({ ...c, orgId, assemblyOrderId: orderId })))
      }
    },

    async insertConsumptions(orgId, rows, tx) {
      if (rows.length === 0) return
      await tx.insert(assemblyOrderConsumptions).values(rows.map((r) => ({ ...r, orgId })) as any)
    },
    async updateOutputResult(orgId, outputId, patch, tx) {
      await tx
        .update(assemblyOrderOutputs)
        .set({ ...patch, updatedAt: new Date() } as any)
        .where(and(eq(assemblyOrderOutputs.orgId, orgId), eq(assemblyOrderOutputs.id, outputId)))
    },
    async markPosted(orgId, id, patch, tx) {
      await tx
        .update(assemblyOrders)
        .set({ ...patch, updatedAt: new Date() } as any)
        .where(and(eq(assemblyOrders.orgId, orgId), eq(assemblyOrders.id, id)))
    },
    async markReversed(orgId, id, patch, tx) {
      await tx
        .update(assemblyOrders)
        .set({ ...patch, updatedAt: new Date() } as any)
        .where(and(eq(assemblyOrders.orgId, orgId), eq(assemblyOrders.id, id)))
    },
    async findOutputUsages(orgId, output, tx) {
      // R28.2: any posted outbound line of the output item from its location (and batch, when
      // tracked) after the produce movement. The produce line itself is inbound, so it never
      // matches; reversal lines of unrelated movements still count as usage.
      const produce = await tx
        .select({ postedAt: stockMovements.postedAt })
        .from(stockMovements)
        .where(and(eq(stockMovements.orgId, orgId), eq(stockMovements.id, output.produceMovementId)))
        .limit(1)
      const since = produce[0]?.postedAt
      if (!since) return []
      const rows = await tx
        .selectDistinct({ sourceType: stockMovements.sourceType, sourceRef: stockMovements.sourceRef })
        .from(stockMovementLines)
        .innerJoin(
          stockMovements,
          and(
            eq(stockMovementLines.orgId, stockMovements.orgId),
            eq(stockMovementLines.movementId, stockMovements.id)
          )
        )
        .where(
          and(
            eq(stockMovementLines.orgId, orgId),
            eq(stockMovementLines.itemId, output.itemId),
            eq(stockMovementLines.fromLocationId, output.toLocationId),
            output.batchId ? eq(stockMovementLines.batchId, output.batchId) : undefined,
            gte(stockMovements.postedAt, since)
          )
        )
      return rows
    },
    async markCancelled(orgId, id, now, tx) {
      await tx
        .update(assemblyOrders)
        .set({ status: "CANCELLED", cancelledAt: now, updatedAt: now })
        .where(and(eq(assemblyOrders.orgId, orgId), eq(assemblyOrders.id, id)))
    },

    async deleteDraft(orgId, id, tx) {
      // Children cascade (draft lines only; consumptions are restrict and only exist after post).
      await tx.delete(assemblyOrders).where(and(eq(assemblyOrders.orgId, orgId), eq(assemblyOrders.id, id)))
    },

    async itemNames(orgId, ids, tx) {
      if (!ids.length) return new Map()
      const rows = await ex(tx)
        .select({ id: items.id, v: items.name })
        .from(items)
        .where(and(eq(items.orgId, orgId), inArray(items.id, [...new Set(ids)])))
      return nameMap(rows)
    },
    async unitSymbols(orgId, ids, tx) {
      if (!ids.length) return new Map()
      const rows = await ex(tx)
        .select({ id: units.id, v: units.symbol })
        .from(units)
        .where(and(or(eq(units.orgId, orgId), isNull(units.orgId)), inArray(units.id, [...new Set(ids)])))
      return nameMap(rows)
    },
    async locationNames(orgId, ids, tx) {
      if (!ids.length) return new Map()
      const rows = await ex(tx)
        .select({ id: warehouseLocations.id, v: warehouseLocations.name })
        .from(warehouseLocations)
        .where(and(eq(warehouseLocations.orgId, orgId), inArray(warehouseLocations.id, [...new Set(ids)])))
      return nameMap(rows)
    },
    async warehouseNames(orgId, ids, tx) {
      if (!ids.length) return new Map()
      const rows = await ex(tx)
        .select({ id: warehouses.id, v: warehouses.name })
        .from(warehouses)
        .where(and(eq(warehouses.orgId, orgId), inArray(warehouses.id, [...new Set(ids)])))
      return nameMap(rows)
    },
    async costTypeNames(orgId, ids, tx) {
      if (!ids.length) return new Map()
      const rows = await ex(tx)
        .select({ id: assemblyCostTypes.id, v: assemblyCostTypes.name })
        .from(assemblyCostTypes)
        .where(and(eq(assemblyCostTypes.orgId, orgId), inArray(assemblyCostTypes.id, [...new Set(ids)])))
      return nameMap(rows)
    },
    async batchNumbers(orgId, ids, tx) {
      if (!ids.length) return new Map()
      const rows = await ex(tx)
        .select({ id: batches.id, v: batches.batchNumber })
        .from(batches)
        .where(and(eq(batches.orgId, orgId), inArray(batches.id, [...new Set(ids)])))
      return nameMap(rows)
    },
    async bomCodes(orgId, ids, tx) {
      if (!ids.length) return new Map()
      const rows = await ex(tx)
        .select({ id: billsOfMaterials.id, v: billsOfMaterials.code })
        .from(billsOfMaterials)
        .where(and(eq(billsOfMaterials.orgId, orgId), inArray(billsOfMaterials.id, [...new Set(ids)])))
      return nameMap(rows)
    },
  }
}
