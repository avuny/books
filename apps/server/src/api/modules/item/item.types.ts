import type { ItemCategoryRepository } from "../item-category/item-category.repository.js"
import type { UnitCollectionRepository } from "../unit-collection/unit-collection.repository.js"
import type { ItemRepository } from "./item.repository.js"
import type { ItemRules } from "./item.rules.js"
import type { createItemService } from "./item.service.js"
import type { ActivityLog, ActivityLogEntry } from "../activity-log/activity-log.port.js"
import type { PermissionChecker } from "../role/index.js"
import type { ItemOpeningStockDeps } from "./item-opening-stock.js"
import type { Tx } from "@avuny/db"

export type { ItemRepository, PermissionChecker }
export type ItemService = ReturnType<typeof createItemService>

/**
 * Port to the (future) inventory module. Until stock movements exist, the Dummy answers
 * "no history", so unit/tracking fields stay editable and items stay deletable.
 */
export interface ItemStockHistory {
  hasMovements(orgId: string, itemId: string): Promise<boolean>
  /**
   * True when the item is in ANY transaction row (posted movements, opening stock, document lines in
   * any status including draft and cancelled, batches, BOM lines). Falls back to hasMovements when absent.
   */
  hasAnyTransaction?(orgId: string, itemId: string, tx?: Tx): Promise<boolean>
}

/** Port to the bill of materials module for SPEC R12 (active BOM using the item as output). */
export interface ItemBomUsage {
  hasActiveBomWithOutput(orgId: string, itemId: string, tx?: Tx): Promise<boolean>
}

/** Ports for opening stock of an item that already exists (data-exchange import). */
export interface ItemExistingStock {
  /** True when an item_opening movement with this source id already exists (a retried import row). */
  openingPosted(orgId: string, sourceId: string, tx: Tx): Promise<boolean>
  /** True when the item has any stock movement line into or out of this location. */
  hasMovementsAt(orgId: string, itemId: string, locationId: string, tx: Tx): Promise<boolean>
}

export type { ActivityLog, ActivityLogEntry }

export interface ItemServiceDeps {
  repository: ItemRepository
  permissions?: PermissionChecker
  /** Only what item creation needs from the unit module. */
  unitRepository: Pick<
    UnitCollectionRepository,
    "findUnitsByIds" | "findCollection" | "insertCollection" | "insertCollectionUnits" | "listCollectionUnits"
  >
  /** Only what the item needs from the category module. */
  categoryRepository: Pick<ItemCategoryRepository, "findById">
  /**
   * Only what the item needs from the tax module: the class a line resolves
   * through (#1654). Absent in tests that never set a class.
   */
  taxClassRepository?: { findClass: (orgId: string, id: string) => Promise<unknown | null> }
  stockHistory?: ItemStockHistory
  /** Absent in tests that do not touch assembly: treated as "no active BOM". */
  bomUsage?: ItemBomUsage
  activityLog?: ActivityLog
  /** Pure business rules. Defaults to the real ones; inject a fake to test orchestration alone. */
  rules?: ItemRules
  openingStock?: ItemOpeningStockDeps
  existingStock?: ItemExistingStock
  /**
   * Whether Advanced Inventory is on for the organization, which decides if batch tracking is a
   * choice or follows inventory tracking (#824). Defaults to the real module gate.
   */
  batchModuleEnabled?: (orgId: string) => Promise<boolean>
}
