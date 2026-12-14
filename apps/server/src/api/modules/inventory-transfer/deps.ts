import { and, eq, or } from "drizzle-orm"
import { WAREHOUSE_TYPE_PHYSICAL } from "@avuny/contracts/warehouse"
import {
  items,
  unitCollectionUnits,
  unitConversions,
  warehouses,
  warehouseLocations,
  type Tx,
} from "@avuny/db"
import { db } from "../../db.js"
import { activityLogService } from "../activity-log/index.js"
import { batchService } from "../batch/index.js"
import { lookupFactor } from "../unit-conversion/unit-conversion.rules.js"
import { inventoryCostingService } from "../inventory-costing/index.js"
import { permissionChecker } from "../role/index.js"
import { getStockMovementRepository, stockMovementService } from "../stock-movement/index.js"
import { warehouseLocationService } from "../warehouse-location/index.js"
import { createInventoryTransferRepository } from "./inventory-transfer.repository.js"
import { createInventoryTransferService, type InventoryTransferService } from "./inventory-transfer.service.js"
import type {
  InventoryTransferRepository,
  TransferItemPort,
  TransferLossCostPort,
  TransferLocationPort,
  TransferStockPort,
} from "./inventory-transfer.types.js"

let _repo: InventoryTransferRepository | undefined
let _service: InventoryTransferService | undefined

export function getInventoryTransferRepository(): InventoryTransferRepository {
  return (_repo ??= createInventoryTransferRepository({ db }))
}

/** Exported so the unit-resolution integration test drives the same port the service does (#568). */
export const itemAdapter: TransferItemPort = {
  async findPolicy(orgId: string, itemId: string, tx?: Tx) {
    const [item] = await (tx ?? db)
      .select({ isBatchTracked: items.isBatchTracked, isExpiryTracked: items.isExpiryTracked })
      .from(items)
      .where(and(eq(items.orgId, orgId), eq(items.id, itemId)))
      .limit(1)
    return item ?? null
  },
  async resolveUnitConversion(orgId: string, itemId: string, unitId: string, tx?: Tx) {
    const exec = tx ?? db
    const [item] = await exec
      .select({
        isActive: items.isActive,
        isInventoryTracked: items.isInventoryTracked,
        baseUnitId: items.baseUnitId,
        unitCollectionId: items.unitCollectionId,
        unitMode: items.unitMode,
      })
      .from(items)
      .where(and(eq(items.orgId, orgId), eq(items.id, itemId)))
      .limit(1)
    if (!item) return { ok: false, reason: "item_not_found" }
    if (!item.isActive) return { ok: false, reason: "item_inactive" }
    if (!item.isInventoryTracked) return { ok: false, reason: "item_not_stocked" }
    if (unitId === item.baseUnitId)
      return { ok: true, baseUnitId: item.baseUnitId, factor: "1", factorSource: "base", derivedFrom: null }
    // A collection item answers from its own collection and never from a global rule (#568). A
    // single-unit item still carries a hidden one-unit collection, so the mode decides, not the id.
    if (item.unitMode === "collection" && item.unitCollectionId) {
      const [row] = await exec
        .select({ conversionFactor: unitCollectionUnits.conversionFactor })
        .from(unitCollectionUnits)
        .where(
          and(eq(unitCollectionUnits.unitCollectionId, item.unitCollectionId), eq(unitCollectionUnits.unitId, unitId))
        )
        .limit(1)
      if (!row) return { ok: false, reason: "unit_not_in_collection" }
      return {
        ok: true,
        baseUnitId: item.baseUnitId,
        factor: row.conversionFactor,
        factorSource: "collection",
        derivedFrom: null,
      }
    }
    // A single-unit item accepts any unit an active global conversion connects to its base unit.
    const [rule] = await exec
      .select({ fromUnitId: unitConversions.fromUnitId, toUnitId: unitConversions.toUnitId, factor: unitConversions.factor })
      .from(unitConversions)
      .where(
        and(
          eq(unitConversions.orgId, orgId),
          eq(unitConversions.isActive, true),
          or(
            and(eq(unitConversions.fromUnitId, item.baseUnitId), eq(unitConversions.toUnitId, unitId)),
            and(eq(unitConversions.fromUnitId, unitId), eq(unitConversions.toUnitId, item.baseUnitId))
          )
        )
      )
      .limit(1)
    if (!rule) return { ok: false, reason: "unit_not_in_collection" }
    // One rule, one answer: lookupFactor answers "how many base units is one of this unit" and
    // inverts with the conversion module's own rounding when the stored rule runs the other way.
    const resolved = lookupFactor([{ ...rule, isActive: true }], unitId, item.baseUnitId)
    if (!resolved) return { ok: false, reason: "unit_not_in_collection" }
    const factor = resolved.factor
    return {
      ok: true,
      baseUnitId: item.baseUnitId,
      factor,
      factorSource: "global",
      derivedFrom: { fromUnitId: rule.fromUnitId, toUnitId: rule.toUnitId },
    }
  },
}

const stockAdapter: TransferStockPort = {
  post: (actorId, orgId, input, tx) => stockMovementService.post(actorId, orgId, input, tx),
  reverse: (actorId, orgId, movementId, input, tx) => stockMovementService.reverse(actorId, orgId, movementId, input, tx),
  listAllocatable: (orgId, itemId, locationId, tx) => batchService.listAllocatable(orgId, itemId, locationId, tx),
  async transitLocationId(orgId, tx) {
    const ids = await getStockMovementRepository().findSystemLocationIds(orgId, tx)
    return ids.transit ?? null
  },
}

const locationAdapter: TransferLocationPort = {
  async assertIntent(orgId, locationId, intent, tx) {
    const res = await warehouseLocationService.assertPostable(orgId, locationId, intent, tx)
    if (res.success) return { ok: true }
    const code = String((res as any).error)
    if (code.endsWith("NOT_PICKABLE")) return { ok: false, reason: "not_pickable" }
    if (code.endsWith("NOT_RECEIVABLE")) return { ok: false, reason: "not_receivable" }
    return { ok: false, reason: "blocked" }
  },
  async validateLocation(orgId: string, warehouseId: string, locationId: string, tx?: Tx) {
    const exec = tx ?? db
    const [wh] = await exec
      .select({ type: warehouses.type, isActive: warehouses.isActive })
      .from(warehouses)
      .where(and(eq(warehouses.orgId, orgId), eq(warehouses.id, warehouseId)))
      .limit(1)
    if (!wh || !wh.isActive) return { ok: false, reason: "warehouse_not_found" }
    if (wh.type !== WAREHOUSE_TYPE_PHYSICAL) return { ok: false, reason: "warehouse_not_physical" }
    const [loc] = await exec
      .select({
        warehouseId: warehouseLocations.warehouseId,
        isStockable: warehouseLocations.isStockable,
        isActive: warehouseLocations.isActive,
        isBlocked: warehouseLocations.isBlocked,
      })
      .from(warehouseLocations)
      .where(and(eq(warehouseLocations.orgId, orgId), eq(warehouseLocations.id, locationId)))
      .limit(1)
    if (!loc || !loc.isActive) return { ok: false, reason: "location_not_found" }
    if (loc.warehouseId !== warehouseId) return { ok: false, reason: "location_not_in_warehouse" }
    if (!loc.isStockable) return { ok: false, reason: "location_not_stockable" }
    if (loc.isBlocked) return { ok: false, reason: "location_blocked" }
    return { ok: true }
  },
}

const lossCostAdapter: TransferLossCostPort = {
  async writeOff(orgId, p, tx) {
    // Consuming the transit layers is the write-off: the value leaves them and lands on the loss line.
    // No layer is derived, because a loss has no destination to carry the value to.
    const { uncoveredQty } = await inventoryCostingService.consumeLayersOfSourceLine(
      {
        orgId,
        sourceMovementLineId: p.dispatchMovementLineId,
        qty: p.qty,
        outgoingMovementLineId: p.movementLineId,
      },
      tx
    )
    return { uncoveredQty }
  },
  async isWeightedAverage(orgId, itemId, tx) {
    const [row] = await (tx ?? db)
      .select({ method: items.inventoryValuationMethod })
      .from(items)
      .where(and(eq(items.orgId, orgId), eq(items.id, itemId)))
      .limit(1)
    return row?.method === "weighted_average"
  },
}

export function getInventoryTransferService(): InventoryTransferService {
  return (_service ??= createInventoryTransferService({
    repository: getInventoryTransferRepository(),
    items: itemAdapter,
    locations: locationAdapter,
    stock: stockAdapter,
    lossCost: lossCostAdapter,
    permissions: permissionChecker,
    activityLog: { record: (entry) => activityLogService.log(entry as any) },
  }))
}

export const inventoryTransferService = new Proxy({} as InventoryTransferService, {
  get(_target, prop) {
    return (getInventoryTransferService() as any)[prop]
  },
})
