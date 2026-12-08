import { and, eq, sql } from "drizzle-orm"
import { inventoryCostAllocations, inventoryCostEntries, inventoryItemBatches, inventoryItems, organizations, stockMovementLines, type Tx } from "@avuny/db"
import { db } from "../../db.js"
import { getInventoryCostingService } from "../inventory-costing/index.js"
import { getInventoryCostingRepository, getValuationEngine } from "../inventory-costing/deps.js"
import { toEngineMethod } from "../inventory-costing/valuation-engine.js"
import { getBatchService } from "../batch/index.js"
// Adjust to the names the item and warehouse-location barrels export.
import { getItemRepository } from "../item/index.js"
import { getWarehouseLocationService } from "../warehouse-location/index.js"
import { warehouseUsageRegistry } from "../shared/warehouse-usage.js"
import { createStockMovementRepository } from "./stock-movement.repository.js"
import { createStockMovementService } from "./stock-movement.service.js"
import type { StockMovementRepository, StockMovementService } from "./stock-movement.types.js"

/** The inventory row (and batch row) of an item at a location, after the stock lock. */
async function findStockRows(tx: Tx, orgId: string, itemId: string, locationId: string, batchId: string | null) {
  const [inv] = await tx
    .select({ id: inventoryItems.id })
    .from(inventoryItems)
    .where(and(eq(inventoryItems.orgId, orgId), eq(inventoryItems.itemId, itemId), eq(inventoryItems.locationId, locationId)))
    .limit(1)
  if (!inv) throw new Error("Inventory item row missing after stock lock")
  let batchRowId: string | null = null
  if (batchId) {
    const [b] = await tx
      .select({ id: inventoryItemBatches.id })
      .from(inventoryItemBatches)
      .where(
        and(
          eq(inventoryItemBatches.orgId, orgId),
          eq(inventoryItemBatches.inventoryItemId, inv.id),
          eq(inventoryItemBatches.batchId, batchId)
        )
      )
      .limit(1)
    batchRowId = b?.id ?? null
  }
  return { inventoryItemId: inv.id, batchRowId }
}

let _repo: StockMovementRepository | undefined
let _service: StockMovementService | undefined

export function getStockMovementRepository(): StockMovementRepository {
  return (_repo ??= createStockMovementRepository({ db }))
}

export function getStockMovementService(): StockMovementService {
  return (_service ??= createStockMovementService({
    repository: getStockMovementRepository(),
    // The same gate every posting module uses; resolved lazily to avoid an import cycle.
    locations: {
      assertPostable: (orgId, locationId, intent, tx) =>
        getWarehouseLocationService().assertPostable(orgId, locationId, intent, tx),
    },
    batches: {
      findForPosting: (orgId, batchIds, tx) => getBatchService().findForPosting(orgId, batchIds, tx),
      listAllocatable: (orgId, itemId, locationId, tx) =>
        getBatchService().listAllocatable(orgId, itemId, locationId, tx),
    },
    // Costs value-in lines through the valuation engine. The engine is built lazily, like the others.
    costing: {
      async isWeightedAverage(orgId, itemId, tx) {
        return (await getInventoryCostingRepository().findValuationMethod(orgId, itemId, tx)) === "weighted_average"
      },
      async issueLine(line, tx) {
        let currency = line.currency
        if (!currency) {
          const [org] = await tx
            .select({ currency: organizations.defaultCurrency })
            .from(organizations)
            .where(eq(organizations.id, line.orgId))
            .limit(1)
          currency = org?.currency ?? "USD"
        }
        const method = toEngineMethod(await getInventoryCostingRepository().findValuationMethod(line.orgId, line.itemId, tx))
        let inventoryItemId = ""
        let inventoryItemBatchId: string | null = null
        if (method === "FIFO") {
          // A FIFO issue takes the layers of the inventory row the stock leaves from.
          if (!line.fromLocationId) throw new Error("A FIFO issue needs the location the stock leaves")
          const rows = await findStockRows(tx, line.orgId, line.itemId, line.fromLocationId, line.batchId ?? null)
          inventoryItemId = rows.inventoryItemId
          inventoryItemBatchId = rows.batchRowId
        }
        const res = await getValuationEngine().issue(
          {
            method,
            orgId: line.orgId,
            inventoryItemId,
            inventoryItemBatchId,
            outgoingMovementLineId: line.movementLineId,
            quantity: line.quantity,
            itemId: line.itemId,
            currency,
            effectiveAt: line.postedAt,
          },
          tx
        )
        return res.ok ? { ok: true, valueMinor: res.totalValueMinor } : { ok: false, error: res.error, msg: res.msg }
      },
      async reverseLine(line, tx) {
        const original = await getInventoryCostingRepository().findEntryByMovementLine(
          line.orgId,
          line.reversesMovementLineId,
          tx
        )
        if (!original) {
          return {
            ok: false,
            error: "COST_SOURCE_NOT_FOUND" as const,
            msg: "The cost entry of the movement line being reversed was not found",
          }
        }
        const res = await getValuationEngine().reverseWac(
          {
            orgId: line.orgId,
            itemId: line.itemId,
            movementLineId: line.movementLineId,
            reversesEntryId: original.id,
            quantity: line.quantity,
            currency: original.currency,
            effectiveAt: line.postedAt,
          },
          tx
        )
        return res.ok ? { ok: true } : { ok: false, error: res.error, msg: res.msg }
      },
      async moveLine(line, tx) {
        const find = async (locationId: string) => {
          const [inv] = await tx
            .select({ id: inventoryItems.id })
            .from(inventoryItems)
            .where(
              and(
                eq(inventoryItems.orgId, line.orgId),
                eq(inventoryItems.itemId, line.itemId),
                eq(inventoryItems.locationId, locationId)
              )
            )
            .limit(1)
          if (!inv) throw new Error("Inventory item row missing after stock lock")
          let batchRowId: string | null = null
          if (line.batchId) {
            const [b] = await tx
              .select({ id: inventoryItemBatches.id })
              .from(inventoryItemBatches)
              .where(
                and(
                  eq(inventoryItemBatches.orgId, line.orgId),
                  eq(inventoryItemBatches.inventoryItemId, inv.id),
                  eq(inventoryItemBatches.batchId, line.batchId)
                )
              )
              .limit(1)
            batchRowId = b?.id ?? null
          }
          return { inventoryItemId: inv.id, batchRowId }
        }
        const from = await find(line.fromLocationId)
        const to = await find(line.toLocationId)
        const engine = getValuationEngine()
        const res = await engine.move(
          {
            method: toEngineMethod(await getInventoryCostingRepository().findValuationMethod(line.orgId, line.itemId, tx)),
            orgId: line.orgId,
            fromInventoryItemId: from.inventoryItemId,
            fromBatchId: from.batchRowId,
            toInventoryItemId: to.inventoryItemId,
            toBatchId: to.batchRowId,
            itemId: line.itemId,
            movementLineId: line.movementLineId,
            quantity: line.quantity,
            strict: line.strict,
          },
          tx
        )
        return res.ok ? { ok: true } : { ok: false, error: res.error, msg: res.msg }
      },
      async receiveLine(line, tx) {
        // INHERITED cost from a movement (assembly produce from its consume, R19): the value the
        // engine recorded on that movement's value-out lines, from FIFO allocations and WAC issues.
        let inherited: { valueMinor: bigint; originCostLayerId: string | null } | undefined
        if (line.cost?.source === "INHERITED" && line.cost.fromMovementId) {
          const [alloc] = await tx
            .select({ value: sql<string>`coalesce(sum(${inventoryCostAllocations.allocatedValue}), 0)` })
            .from(inventoryCostAllocations)
            .innerJoin(
              stockMovementLines,
              and(
                eq(stockMovementLines.id, inventoryCostAllocations.outgoingMovementLineId),
                eq(stockMovementLines.orgId, inventoryCostAllocations.orgId)
              )
            )
            .where(and(eq(stockMovementLines.movementId, line.cost.fromMovementId), eq(stockMovementLines.orgId, line.orgId)))
          const [issue] = await tx
            .select({ value: sql<string>`coalesce(sum(-${inventoryCostEntries.valueDelta}), 0)` })
            .from(inventoryCostEntries)
            .innerJoin(
              stockMovementLines,
              and(
                eq(stockMovementLines.id, inventoryCostEntries.movementLineId),
                eq(stockMovementLines.orgId, inventoryCostEntries.orgId)
              )
            )
            .where(
              and(
                eq(stockMovementLines.movementId, line.cost.fromMovementId),
                eq(stockMovementLines.orgId, line.orgId),
                eq(inventoryCostEntries.kind, "ISSUE")
              )
            )
          inherited = { valueMinor: BigInt(alloc?.value ?? "0") + BigInt(issue?.value ?? "0"), originCostLayerId: null }
        }
        const [inv] = await tx
          .select({ id: inventoryItems.id })
          .from(inventoryItems)
          .where(
            and(
              eq(inventoryItems.orgId, line.orgId),
              eq(inventoryItems.itemId, line.itemId),
              eq(inventoryItems.locationId, line.toLocationId)
            )
          )
          .limit(1)
        if (!inv) throw new Error("Inventory item row missing after stock lock")
        let inventoryItemBatchId: string | null = null
        if (line.batchId) {
          const [b] = await tx
            .select({ id: inventoryItemBatches.id })
            .from(inventoryItemBatches)
            .where(
              and(
                eq(inventoryItemBatches.orgId, line.orgId),
                eq(inventoryItemBatches.inventoryItemId, inv.id),
                eq(inventoryItemBatches.batchId, line.batchId)
              )
            )
            .limit(1)
          inventoryItemBatchId = b?.id ?? null
        }
        let currency = line.currency
        if (!currency) {
          const [org] = await tx
            .select({ currency: organizations.defaultCurrency })
            .from(organizations)
            .where(eq(organizations.id, line.orgId))
            .limit(1)
          currency = org?.currency ?? "USD"
        }
        const engine = getValuationEngine()
        const res = await engine.receive(
          {
            method: toEngineMethod(await getInventoryCostingRepository().findValuationMethod(line.orgId, line.itemId, tx)),
            orgId: line.orgId,
            inventoryItemId: inv.id,
            itemId: line.itemId,
            inventoryItemBatchId,
            sourceMovementLineId: line.movementLineId,
            quantity: line.quantity,
            currency,
            receivedAt: line.receivedAt,
            cost: line.cost,
            inherited,
          },
          tx
        )
        return res.ok
          ? { ok: true, valueMinor: res.cost.valueMinor, layerId: res.layerId || null }
          : { ok: false, error: res.error, msg: res.msg }
      },
    },
    // See ITEM_CHANGES.md: findStockPolicies is a small query to add to the item repository.
    items: {
      findPolicies: (orgId, itemIds, tx) => getItemRepository().findStockPolicies(orgId, itemIds, tx),
    },
  }))
}

export const stockMovementService = new Proxy({} as StockMovementService, {
  get(_target, prop) {
    return (getStockMovementService() as any)[prop]
  },
})

/**
 * Register the stock-movement provider with the warehouse usage guard. The API bootstrap
 * (`routes.ts`) calls this once at startup: the dependency is written down there, in the
 * composition root that knows every module, instead of relying on this module having been
 * imported first (#944, Bot-001 review). This module owns the stock answers the guard asks
 * for (inventory_items balances and stock_movement_lines history). The service is built
 * lazily on first use, so registering touches no database; `register` dedupes by name, so a
 * hot reload is safe. Until a provider is registered the guard refuses the write.
 */
export function registerStockMovementUsageProvider(): void {
  warehouseUsageRegistry.register({
    name: "stock-movement",
    locationUsage: (orgId, ids, tx) => getStockMovementService().locationUsage(orgId, ids, tx),
    warehouseUsage: (orgId, warehouseId, tx) => getStockMovementService().warehouseUsage(orgId, warehouseId, tx),
  })
}
