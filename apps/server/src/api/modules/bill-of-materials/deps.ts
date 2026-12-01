import { and, desc, eq, isNull, ne, sql } from "drizzle-orm"
import {
  assemblyCostTypes,
  assemblyOrders,
  inventoryCostLayers,
  inventoryCostPools,
  inventoryItems,
  items,
  organizations,
  unitCollectionUnits,
  type Tx,
} from "@avuny/db"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { permissionChecker } from "../role/index.js"
import { createBillOfMaterialsRepository } from "./bill-of-materials.repository.js"
import { createBillOfMaterialsService, type BillOfMaterialsService } from "./bill-of-materials.service.js"
import type {
  BillOfMaterialsRepository,
  BomAvailabilityPort,
  BomCostPort,
  BomCostTypePort,
  BomItemPort,
  BomOrderUsagePort,
  BomOrgPort,
} from "./bill-of-materials.types.js"

let _repo: BillOfMaterialsRepository | undefined
let _service: BillOfMaterialsService | undefined

const itemPort: BomItemPort = {
  async findItem(orgId, itemId, tx) {
    const [item] = await (tx ?? db)
      .select({
        isActive: items.isActive,
        isInventoryTracked: items.isInventoryTracked,
        canAssembled: items.canAssembled,
        baseUnitId: items.baseUnitId,
        unitCollectionId: items.unitCollectionId,
        costPrice: items.costPrice,
        name: items.name,
      })
      .from(items)
      .where(and(eq(items.orgId, orgId), eq(items.id, itemId)))
      .limit(1)
    return item ?? null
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

const costTypePort: BomCostTypePort = {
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

const availabilityPort: BomAvailabilityPort = {
  async availableBaseQty(orgId, itemId, warehouseId, tx) {
    const [row] = await (tx ?? db)
      .select({
        available: sql<string>`coalesce(sum(${inventoryItems.onHandQty} - ${inventoryItems.reservedQty}), 0)`,
      })
      .from(inventoryItems)
      .where(
        and(
          eq(inventoryItems.orgId, orgId),
          eq(inventoryItems.itemId, itemId),
          eq(inventoryItems.warehouseId, warehouseId)
        )
      )
    return row?.available ?? "0"
  },
}

const costPort: BomCostPort = {
  async lastUnitCostMinor(orgId, itemId, tx) {
    // Org-wide WAC pool (scope_warehouse_id is null in v1): the last actual unit cost, minor per base unit.
    const [row] = await (tx ?? db)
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
    if (row?.lastUnitCost) return row.lastUnitCost
    // FIFO items have no pool: the last actual cost is the newest layer's received value over qty.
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

/** An assembly order in any status except CANCELLED references its BOM (SPEC R34, BOM delete rule). */
const orderUsagePort: BomOrderUsagePort = {
  async isReferenced(orgId, bomId, tx) {
    const [row] = await (tx ?? db)
      .select({ id: assemblyOrders.id })
      .from(assemblyOrders)
      .where(
        and(
          eq(assemblyOrders.orgId, orgId),
          eq(assemblyOrders.bomId, bomId),
          ne(assemblyOrders.status, "CANCELLED")
        )
      )
      .limit(1)
    return row !== undefined
  },
}

const orgPort: BomOrgPort = {
  async findCurrency(orgId, tx) {
    const [row] = await (tx ?? db)
      .select({ defaultCurrency: organizations.defaultCurrency })
      .from(organizations)
      .where(eq(organizations.id, orgId))
      .limit(1)
    return row?.defaultCurrency ?? null
  },
}

export function getBillOfMaterialsRepository(): BillOfMaterialsRepository {
  return (_repo ??= createBillOfMaterialsRepository({ db }))
}

export function getBillOfMaterialsService(): BillOfMaterialsService {
  return (_service ??= createBillOfMaterialsService({
    repository: getBillOfMaterialsRepository(),
    items: itemPort,
    costTypes: costTypePort,
    availability: availabilityPort,
    costs: costPort,
    orderUsage: orderUsagePort,
    orgs: orgPort,
    permissions: permissionChecker,
    activityLog: { record: (entry) => activityLogService.log(entry as any) },
  }))
}

/** Lazy singleton: safe to import at module load before the db is configured. */
export const billOfMaterialsService = new Proxy({} as BillOfMaterialsService, {
  get(_target, prop) {
    return (getBillOfMaterialsService() as any)[prop]
  },
})
