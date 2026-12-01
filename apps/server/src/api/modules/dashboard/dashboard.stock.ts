import { and, asc, eq, sql } from "drizzle-orm"
import {
  inventoryItems,
  itemInventorySettings,
  items,
  warehouses,
  type DB,
} from "@avuny/db"
import { ok } from "@avuny/utils"
import type { WidgetHandler } from "./dashboard.service.js"

export interface LowStockItem {
  itemId: string
  name: string
  sku: string | null
  /** Base unit quantity, a decimal string. */
  onHand: string
  reorderPoint: string
}

export interface StockSnapshot {
  belowReorder: number
  zeroOrNegative: number
  lowest: LowStockItem[]
}

/** What W12 reads. Quantities only, never a value (SPEC 4). */
export interface DashboardStock {
  snapshot(orgId: string): Promise<StockSnapshot>
}

const LIST_SIZE = 5

/**
 * On hand is summed over all locations of the real warehouses (system warehouses are left out, as
 * the stock balance list does by default). Only active, inventory tracked items count. The reorder
 * point is the organization wide default of the item; per warehouse overrides are not used in v1.
 */
export function createDashboardStock(db: DB): DashboardStock {
  return {
    async snapshot(orgId) {
      const stock = db
        .select({
          itemId: inventoryItems.itemId,
          qty: sql<string>`sum(${inventoryItems.onHandQty})`.as("qty"),
        })
        .from(inventoryItems)
        .innerJoin(
          warehouses,
          and(
            eq(warehouses.orgId, inventoryItems.orgId),
            eq(warehouses.id, inventoryItems.warehouseId)
          )
        )
        .innerJoin(
          items,
          and(
            eq(items.orgId, inventoryItems.orgId),
            eq(items.id, inventoryItems.itemId)
          )
        )
        .where(
          and(
            eq(inventoryItems.orgId, orgId),
            eq(warehouses.isSystem, false),
            eq(items.isActive, true),
            eq(items.isInventoryTracked, true)
          )
        )
        .groupBy(inventoryItems.itemId)
        .as("stock")

      const [counts] = await db
        .select({
          below: sql<number>`count(*) filter (where ${itemInventorySettings.reorderPoint} is not null and ${stock.qty} < ${itemInventorySettings.reorderPoint})::int`,
          empty: sql<number>`count(*) filter (where ${stock.qty} <= 0)::int`,
        })
        .from(stock)
        .leftJoin(
          itemInventorySettings,
          and(
            eq(itemInventorySettings.orgId, orgId),
            eq(itemInventorySettings.itemId, stock.itemId)
          )
        )

      const lowest = await db
        .select({
          itemId: stock.itemId,
          name: items.name,
          sku: items.sku,
          onHand: stock.qty,
          reorderPoint: itemInventorySettings.reorderPoint,
        })
        .from(stock)
        .innerJoin(
          itemInventorySettings,
          and(
            eq(itemInventorySettings.orgId, orgId),
            eq(itemInventorySettings.itemId, stock.itemId)
          )
        )
        .innerJoin(
          items,
          and(eq(items.orgId, orgId), eq(items.id, stock.itemId))
        )
        .where(sql`${stock.qty} < ${itemInventorySettings.reorderPoint}`)
        .orderBy(
          asc(sql`${stock.qty} - ${itemInventorySettings.reorderPoint}`),
          asc(items.name)
        )
        .limit(LIST_SIZE)

      return {
        belowReorder: Number(counts?.below ?? 0),
        zeroOrNegative: Number(counts?.empty ?? 0),
        lowest: lowest.map((r) => ({
          itemId: r.itemId,
          name: r.name,
          sku: r.sku,
          onHand: String(r.onHand),
          reorderPoint: String(r.reorderPoint),
        })),
      }
    },
  }
}

export function createStockHandlers(stock: DashboardStock) {
  const stock_snapshot: WidgetHandler = async (ctx) =>
    ok({ data: { ...(await stock.snapshot(ctx.orgId)) } })
  return { stock_snapshot } satisfies Record<string, WidgetHandler>
}
