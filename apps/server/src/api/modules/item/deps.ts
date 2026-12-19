import { and, eq, isNotNull, or } from "drizzle-orm"
import { billsOfMaterials, bomLines, inventoryItemBatches, inventoryItems, organizations, stockMovementLines, stockMovements } from "@avuny/db"
import { ITEM_OPENING_STOCK_SOURCE_TYPE } from "@avuny/contracts"
import { db } from "../../db.js"
import { getAccountingService } from "../accounting/index.js"
import { activityLogService } from "../activity-log/index.js"
import { getBatchService } from "../batch/index.js"
import { getItemCategoryRepository } from "../item-category/deps.js"
import { getTaxRepository } from "../tax/deps.js"
import { getInventoryCostingService } from "../inventory-costing/index.js"
import { permissionChecker } from "../role/index.js"
import { getStockMovementService } from "../stock-movement/index.js"
import { getUnitCollectionRepository } from "../unit-collection/deps.js"
import { countItemTransactionRows, itemHasAnyTransaction } from "./item-transactions.js"
import { createItemRepository } from "./item.repository.js"
import { createItemService } from "./item.service.js"
import { createItemUnitMigrationService } from "./item-unit-migration.service.js"
import type { ItemUnitMigrationService } from "./item-unit-migration.service.js"
import type { ItemRepository, ItemService } from "./item.types.js"

let _repoInstance: ItemRepository | undefined
let _migrationInstance: ItemUnitMigrationService | undefined
let _serviceInstance: ItemService | undefined

export function getItemRepository(): ItemRepository {
  if (!_repoInstance) _repoInstance = createItemRepository({ db })
  return _repoInstance
}

export function getItemService(): ItemService {
  if (!_serviceInstance) {
    _serviceInstance = createItemService({
      repository: getItemRepository(),
      unitRepository: getUnitCollectionRepository(),
      categoryRepository: getItemCategoryRepository(),
      taxClassRepository: getTaxRepository(),
      stockHistory: {
        async hasMovements(orgId: string, itemId: string): Promise<boolean> {
          const [found] = await db
            .select({ id: stockMovementLines.id })
            .from(stockMovementLines)
            .where(and(eq(stockMovementLines.orgId, orgId), eq(stockMovementLines.itemId, itemId)))
            .limit(1)
          return !!found
        },
        hasAnyTransaction: itemHasAnyTransaction,
      },
      existingStock: {
        async openingPosted(orgId: string, sourceId: string, tx) {
          const [found] = await (tx ?? db)
            .select({ id: stockMovements.id })
            .from(stockMovements)
            .where(and(eq(stockMovements.orgId, orgId), eq(stockMovements.sourceType, ITEM_OPENING_STOCK_SOURCE_TYPE), eq(stockMovements.sourceId, sourceId)))
            .limit(1)
          return !!found
        },
        async hasMovementsAt(orgId: string, itemId: string, locationId: string, tx) {
          const [found] = await (tx ?? db)
            .select({ id: stockMovementLines.id })
            .from(stockMovementLines)
            .where(
              and(
                eq(stockMovementLines.orgId, orgId),
                eq(stockMovementLines.itemId, itemId),
                or(eq(stockMovementLines.toLocationId, locationId), eq(stockMovementLines.fromLocationId, locationId))
              )
            )
            .limit(1)
          return !!found
        },
      },
      bomUsage: {
        // R12: an active BOM "uses" the item as its output or as a component line.
        async hasActiveBomWithOutput(orgId: string, itemId: string, tx) {
          const [found] = await (tx ?? db)
            .select({ id: billsOfMaterials.id })
            .from(billsOfMaterials)
            .leftJoin(bomLines, and(eq(bomLines.bomId, billsOfMaterials.id), eq(bomLines.itemId, itemId)))
            .where(
              and(
                eq(billsOfMaterials.orgId, orgId),
                eq(billsOfMaterials.isActive, true),
                or(eq(billsOfMaterials.outputItemId, itemId), isNotNull(bomLines.id))
              )
            )
            .limit(1)
          return !!found
        },
      },
      activityLog: activityLogService,
      permissions: permissionChecker,
      openingStock: {
        stockMovements: {
          post: (actorId, orgId, input, tx) => getStockMovementService().post(actorId, orgId, input, tx),
        },
        batches: {
          ensureBatches: (orgId, itemId, specs, tx) => getBatchService().ensureBatches(orgId, itemId, specs, tx),
        },
        async findOrgCurrency(orgId: string, tx) {
          const executor = tx ?? db
          const [row] = await executor
            .select({ defaultCurrency: organizations.defaultCurrency })
            .from(organizations)
            .where(eq(organizations.id, orgId))
            .limit(1)
          return row?.defaultCurrency ?? null
        },
        inventoryCosting: {
          service: {
            createCostLayer: (input, tx) => getInventoryCostingService().createCostLayer(input, tx),
          },
          async findInventoryItemId(orgId: string, itemId: string, locationId: string, tx) {
            const executor = tx ?? db
            const [row] = await executor
              .select({ id: inventoryItems.id })
              .from(inventoryItems)
              .where(
                and(
                  eq(inventoryItems.orgId, orgId),
                  eq(inventoryItems.itemId, itemId),
                  eq(inventoryItems.locationId, locationId)
                )
              )
              .limit(1)
            return row?.id ?? null
          },
          async findInventoryItemBatchId(orgId: string, inventoryItemId: string, batchId: string, tx) {
            const executor = tx ?? db
            const [row] = await executor
              .select({ id: inventoryItemBatches.id })
              .from(inventoryItemBatches)
              .where(
                and(
                  eq(inventoryItemBatches.orgId, orgId),
                  eq(inventoryItemBatches.inventoryItemId, inventoryItemId),
                  eq(inventoryItemBatches.batchId, batchId)
                )
              )
              .limit(1)
            return row?.id ?? null
          },
        },
        accounting: {
          postInventoryOpeningBalance: (actorId, orgId, input, tx) =>
            getAccountingService().postInventoryOpeningBalance(actorId, orgId, input, tx),
          initializeChartOfAccounts: (orgId, tx) =>
            getAccountingService().initializeChartOfAccounts(orgId, tx),
        },
      },
    })
  }
  return _serviceInstance
}

/** Rule R-B (unit migration): the preview, the apply, and the audit row they share. */
export function getItemUnitMigrationService(): ItemUnitMigrationService {
  if (!_migrationInstance) {
    _migrationInstance = createItemUnitMigrationService({
      repository: getItemRepository(),
      unitRepository: getUnitCollectionRepository(),
      transactions: {
        hasAny: itemHasAnyTransaction,
        count: countItemTransactionRows,
      },
      activityLog: activityLogService,
      permissions: permissionChecker,
    })
  }
  return _migrationInstance
}

export const itemUnitMigrationService = new Proxy({} as ItemUnitMigrationService, {
  get(_target, prop) {
    return (getItemUnitMigrationService() as any)[prop]
  },
})

export const itemService = new Proxy({} as ItemService, {
  get(_target, prop) {
    return (getItemService() as any)[prop]
  },
})
