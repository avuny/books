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
      // On hand per item, summed over the locations of the real warehouses. A tracked item that has
      // never had a stock row produces no row here; the join below reads that as zero on hand.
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
        .where(
          and(
            eq(inventoryItems.orgId, orgId),
            eq(warehouses.isSystem, false)
          )
        )
        .groupBy(inventoryItems.itemId)
        .as("stock")

      // Driven from items, not from the balance table: an active tracked item with no stock row is at
      // zero on hand and has to be counted, the way the items list already shows it (#991).
      const tracked = db
        .select({
          itemId: items.id,
          name: items.name,
          sku: items.sku,
          qty: sql<string>`coalesce(${stock.qty}, 0)`.as("qty"),
          reorderPoint: itemInventorySettings.reorderPoint,
        })
        .from(items)
        .leftJoin(stock, eq(stock.itemId, items.id))
        .leftJoin(
          itemInventorySettings,
          and(
            eq(itemInventorySettings.orgId, orgId),
            eq(itemInventorySettings.itemId, items.id)
          )
        )
        .where(
          and(
            eq(items.orgId, orgId),
            eq(items.isActive, true),
            eq(items.isInventoryTracked, true)
          )
        )
        .as("tracked")

      const [counts] = await db
        .select({
          below: sql<number>`count(*) filter (where ${tracked.reorderPoint} is not null and ${tracked.qty} < ${tracked.reorderPoint})::int`,
          empty: sql<number>`count(*) filter (where ${tracked.qty} <= 0)::int`,
        })
        .from(tracked)

      const lowest = await db
        .select({
          itemId: tracked.itemId,
          name: tracked.name,
          sku: tracked.sku,
          onHand: tracked.qty,
          reorderPoint: tracked.reorderPoint,
        })
        .from(tracked)
        .where(
          sql`${tracked.reorderPoint} is not null and ${tracked.qty} < ${tracked.reorderPoint}`
        )
        .orderBy(
          asc(sql`${tracked.qty} - ${tracked.reorderPoint}`),
          asc(tracked.name)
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
