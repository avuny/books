import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm"
import {
  assemblyCostTypes,
  bomCostLines,
  bomLines,
  billsOfMaterials,
  inventoryCostLayers,
  inventoryCostPools,
  inventoryItems,
  items,
  organizations,
  unitCollectionUnits,
  warehouseLocations,
  warehouses,
} from "@avuny/db"
import { db } from "../../db.js"
import { consumeDocumentQuota } from "@avuny/entitlements"
import { activityLogService } from "../activity-log/index.js"
import { getAccountingRepository, getAccountingService } from "../accounting/index.js"
import { getBatchService } from "../batch/index.js"
import { getStockMovementService } from "../stock-movement/index.js"
import { inventoryCostingService } from "../inventory-costing/index.js"
import { permissionChecker } from "../role/index.js"
import { createAssemblyOrderRepository } from "./assembly-order.repository.js"
import { createAssemblyOrderService, type AssemblyOrderService } from "./assembly-order.service.js"
import type {
  AssemblyBomPort,
  AssemblyCostTypePort,
  AssemblyInventoryPort,
  AssemblyItemPort,
  AssemblyLocationPort,
  AssemblyOrderRepository,
  AssemblyOrgPort,
} from "./assembly-order.types.js"

let _repo: AssemblyOrderRepository | undefined
let _service: AssemblyOrderService | undefined

const itemPort: AssemblyItemPort = {
  async findItem(orgId, itemId, tx) {
    const [row] = await (tx ?? db)
      .select({
        isActive: items.isActive,
        isInventoryTracked: items.isInventoryTracked,
        canAssembled: items.canAssembled,
        isBatchTracked: items.isBatchTracked,
        isExpiryTracked: items.isExpiryTracked,
        baseUnitId: items.baseUnitId,
        unitCollectionId: items.unitCollectionId,
        costPrice: items.costPrice,
        name: items.name,
      })
      .from(items)
      .where(and(eq(items.orgId, orgId), eq(items.id, itemId)))
      .limit(1)
    return row ?? null
  },
  async resolveUnitFactor(orgId, item, unitId, tx) {
    if (unitId === item.baseUnitId) return "1"
    const [row] = await (tx ?? db)
      .select({ conversionFactor: unitCollectionUnits.conversionFactor })
      .from(unitCollectionUnits)
      .where(and(eq(unitCollectionUnits.unitCollectionId, item.unitCollectionId), eq(unitCollectionUnits.unitId, unitId)))
      .limit(1)
    return row?.conversionFactor ?? null
  },
}

const locationPort: AssemblyLocationPort = {
  async findWarehouse(orgId, warehouseId, tx) {
    const [row] = await (tx ?? db)
      .select({ isActive: warehouses.isActive })
      .from(warehouses)
      .where(and(eq(warehouses.orgId, orgId), eq(warehouses.id, warehouseId)))
      .limit(1)
    return row ?? null
  },
  async findLocation(orgId, locationId, tx) {
    const [row] = await (tx ?? db)
      .select({
        warehouseId: warehouseLocations.warehouseId,
        isStockable: warehouseLocations.isStockable,
        isActive: warehouseLocations.isActive,
        isBlocked: warehouseLocations.isBlocked,
      })
      .from(warehouseLocations)
      .where(and(eq(warehouseLocations.orgId, orgId), eq(warehouseLocations.id, locationId)))
      .limit(1)
    return row ?? null
  },
}

const bomPort: AssemblyBomPort = {
  async findBom(orgId, bomId, tx) {
    const run = tx ?? db
    const [bom] = await run
      .select({
        id: billsOfMaterials.id,
        outputItemId: billsOfMaterials.outputItemId,
        outputBaseQty: billsOfMaterials.outputBaseQty,
        isActive: billsOfMaterials.isActive,
      })
      .from(billsOfMaterials)
      .where(and(eq(billsOfMaterials.orgId, orgId), eq(billsOfMaterials.id, bomId)))
      .limit(1)
    if (!bom) return null
    const [lines, costLines] = await Promise.all([
      run
        .select({
          id: bomLines.id,
          itemId: bomLines.itemId,
          unitId: bomLines.unitId,
          qty: bomLines.qty,
          conversionFactorSnapshot: bomLines.conversionFactorSnapshot,
          baseQty: bomLines.baseQty,
          scrapPercent: bomLines.scrapPercent,
          notes: bomLines.notes,
        })
        .from(bomLines)
        .where(and(eq(bomLines.orgId, orgId), eq(bomLines.bomId, bomId))),
      run
        .select({
          costTypeId: bomCostLines.costTypeId,
          description: bomCostLines.description,
          quantity: bomCostLines.quantity,
          rateMinor: bomCostLines.rateMinor,
          amountMinor: bomCostLines.amountMinor,
          scalesWithQty: bomCostLines.scalesWithQty,
        })
        .from(bomCostLines)
        .where(and(eq(bomCostLines.orgId, orgId), eq(bomCostLines.bomId, bomId))),
    ])
    return {
      ...bom,
      lines: lines.map((l) => ({ ...l, conversionFactorSnapshot: l.conversionFactorSnapshot ?? "1" })),
      costLines,
    }
  },
  async findDefaultBomId(orgId, outputItemId, tx) {
    const [row] = await (tx ?? db)
      .select({ id: billsOfMaterials.id })
      .from(billsOfMaterials)
      .where(
        and(
          eq(billsOfMaterials.orgId, orgId),
          eq(billsOfMaterials.outputItemId, outputItemId),
          eq(billsOfMaterials.isActive, true),
          eq(billsOfMaterials.isDefault, true)
        )
      )
      .limit(1)
    return row?.id ?? null
  },
}

const costTypePort: AssemblyCostTypePort = {
  async findActive(orgId, costTypeId, tx) {
    const [row] = await (tx ?? db)
      .select({ id: assemblyCostTypes.id, name: assemblyCostTypes.name })
      .from(assemblyCostTypes)
      .where(
        and(
          eq(assemblyCostTypes.orgId, orgId),
          eq(assemblyCostTypes.id, costTypeId),
          eq(assemblyCostTypes.isActive, true)
        )
      )
      .limit(1)
    return row ?? null
  },
}

const inventoryPort: AssemblyInventoryPort = {
  async availableBaseQty(orgId, itemId, locationId, tx) {
    const [row] = await (tx ?? db)
      .select({
        available: sql<string>`coalesce(sum(${inventoryItems.onHandQty} - ${inventoryItems.reservedQty}), 0)`,
      })
      .from(inventoryItems)
      .where(
        and(
          eq(inventoryItems.orgId, orgId),
          eq(inventoryItems.itemId, itemId),
          eq(inventoryItems.locationId, locationId)
        )
      )
    return row?.available ?? "0"
  },
  async lastUnitCostMinor(orgId, itemId, tx) {
    const [pool] = await (tx ?? db)
      .select({ lastUnitCost: inventoryCostPools.lastUnitCost })
      .from(inventoryCostPools)
      .where(
        and(
          eq(inventoryCostPools.orgId, orgId),
          eq(inventoryCostPools.itemId, itemId),
          isNull(inventoryCostPools.scopeWarehouseId)
        )
      )
      .limit(1)
    if (pool?.lastUnitCost) return pool.lastUnitCost
    const [layer] = await (tx ?? db)
      .select({
        unitCost: sql<string>`${inventoryCostLayers.receivedValue} / nullif(${inventoryCostLayers.receivedQty}, 0)`,
      })
      .from(inventoryCostLayers)
      .where(and(eq(inventoryCostLayers.orgId, orgId), eq(inventoryCostLayers.itemId, itemId)))
      .orderBy(desc(inventoryCostLayers.receivedAt))
      .limit(1)
    return layer?.unitCost ?? null
  },
}

const orgPort: AssemblyOrgPort = {
  async findSettings(orgId, tx) {
    const [row] = await (tx ?? db)
      .select({ currency: organizations.defaultCurrency, timezone: organizations.timezone })
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1)
    if (!row?.currency || !row.timezone) return null
    return { currency: row.currency, timezone: row.timezone }
  },
}

const batchPort = {
  listAllocatable: (orgId: string, itemId: string, locationId: string, tx?: any) =>
    getBatchService().listAllocatable(orgId, itemId, locationId, tx),
  findForPosting: (orgId: string, ids: readonly string[], tx?: any) => getBatchService().findForPosting(orgId, ids, tx),
  ensureBatches: async (orgId: string, itemId: string, specs: readonly { number: string; manufacturedOn?: string | null; expiresOn?: string | null }[], tx?: any) => {
    const res = await getBatchService().ensureBatches(orgId, itemId, specs as any, tx)
    return res.success ? { success: true as const, data: res.data } : { success: false as const }
  },
}

const itemExpiryPort = {
  async findExpirySettings(orgId: string, itemId: string, tx?: any) {
    const { itemExpirySettings } = await import("@avuny/db")
    const [row] = await (tx ?? db)
      .select({
        defaultShelfLifeValue: itemExpirySettings.defaultShelfLifeValue,
        defaultShelfLifeUnit: itemExpirySettings.defaultShelfLifeUnit,
      })
      .from(itemExpirySettings)
      .where(and(eq(itemExpirySettings.orgId, orgId), eq(itemExpirySettings.itemId, itemId)))
      .limit(1)
    return row ?? null
  },
}

const stockPort = {
  post: (actorId: string | null, orgId: string, input: any, tx: any, opts?: { engineCosted?: boolean }) =>
    getStockMovementService().post(actorId, orgId, input, tx, opts),
  reverse: (actorId: string | null, orgId: string, movementId: string, input: { note?: string | undefined }, tx: any) =>
    getStockMovementService().reverse(actorId, orgId, movementId, input, tx),
}

const costingPort = {
  getLayersBySourceLine: (orgId: string, sourceMovementLineId: string, tx: any) =>
    inventoryCostingService.getLayersBySourceLine(orgId, sourceMovementLineId, tx),
  consumeLayersOfSourceLine: (
    input: { orgId: string; sourceMovementLineId: string; qty: string; outgoingMovementLineId: string },
    tx: any
  ) => inventoryCostingService.consumeLayersOfSourceLine(input, tx),
  restoreAllocationsOfLine: (orgId: string, outgoingMovementLineId: string, tx: any) =>
    inventoryCostingService.restoreAllocationsOfLine(orgId, outgoingMovementLineId, tx),
  async isWeightedAverage(orgId: string, itemId: string, tx: any) {
    const [row] = await (tx ?? db)
      .select({ method: items.inventoryValuationMethod })
      .from(items)
      .where(and(eq(items.orgId, orgId), eq(items.id, itemId)))
      .limit(1)
    return row?.method === "weighted_average"
  },
}

const accountingPort = {
  async isPeriodClosed(orgId: string, date: string, tx?: any) {
    return (await getAccountingRepository().findClosedPeriodContaining(orgId, date, tx)) !== null
  },
  async hasMapping(orgId: string, mappingKey: string, tx?: any) {
    const rows = await getAccountingRepository().findMappings(orgId, [mappingKey as never], tx)
    return rows.length > 0
  },
  postBusinessEvent: (actorId: string | null, orgId: string, event: any, tx?: any) =>
    getAccountingService().postBusinessEvent(actorId, orgId, event, tx),
  reverseJournalEntry: (actorId: string, orgId: string, id: string, input: { description?: string }, tx?: any) =>
    getAccountingService().reverseJournalEntry(actorId, orgId, id, input, tx),
}

export function getAssemblyOrderRepository(): AssemblyOrderRepository {
  return (_repo ??= createAssemblyOrderRepository({ db }))
}

export function getAssemblyOrderService(): AssemblyOrderService {
  return (_service ??= createAssemblyOrderService({
    repository: getAssemblyOrderRepository(),
    items: itemPort,
    locations: locationPort,
    boms: bomPort,
    costTypes: costTypePort,
    inventory: inventoryPort,
    orgs: orgPort,
    batches: batchPort,
    itemExpiry: itemExpiryPort,
    stock: stockPort,
    costing: costingPort,
    accounting: accountingPort,
    quota: {
      consume: (tx, input) =>
        consumeDocumentQuota(tx, { ...input, quotaKey: "limit.assembly_orders_per_month", source: "user" }),
    },
    permissions: permissionChecker,
    activityLog: { record: (entry) => activityLogService.log(entry as any) },
  }))
}

/** Lazy singleton: safe to import at module load before the db is configured. */
export const assemblyOrderService = new Proxy({} as AssemblyOrderService, {
  get(_target, prop) {
    return (getAssemblyOrderService() as any)[prop]
  },
})

export { inArray }
