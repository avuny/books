import { beforeAll, describe, expect, it } from "vitest"
import type { DashboardWidgetResponse } from "@avuny/contracts"
import { and, eq } from "drizzle-orm"
import { inventoryItems, items } from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

/**
 * TEST-PLAN W12 on a real database: the stock snapshot counts active, inventory tracked items whose
 * on hand (summed over real warehouses) is below the organization wide reorder point, counts items at
 * zero or below, and lists the furthest below first. Items without a reorder point, with enough stock
 * or inactive stay out of the counts.
 *
 * #991: an item that has never had a stock row is at zero on hand, exactly as the items list shows it,
 * so it counts as zero or negative and as below reorder point. Before the fix the balance table drove
 * the whole query and such an item was dropped before counting.
 */
describe(
  "dashboard stock snapshot on real rows (integration)",
  { timeout: 120_000 },
  () => {
    let t: TestApp
    let db: typeof import("../../db.js").db

    beforeAll(async () => {
      t = await createTestApp()
      db = (await import("../../db.js")).db
    })

    it("counts items below reorder and at zero, and ranks the furthest below first", async () => {
      const { owner, org } = await createUserWithOrganization(t.app)
      const base = `/organizations/${org.id}`
      const tag = uniqueId()

      const unit = expectOk(
        await owner.api.post<{ id: string }>(`/unit${base}/units`, {
          json: {
            name: `Piece ${tag}`,
            symbol: `pc${tag}`.slice(0, 8),
            type: "count",
          },
        }),
        201
      )
      const category = expectOk(
        await owner.api.post<{ id: string }>(
          `/itemCategory${base}/item-categories`,
          {
            json: { name: `Category ${tag}` },
          }
        ),
        201
      )
      const warehouse = expectOk(
        await owner.api.post<{ id: string }>(`/warehouse${base}/warehouses`, {
          json: {
            code: `W${tag}`.slice(0, 12).toUpperCase(),
            name: `Warehouse ${tag}`,
            createDefaultLocation: true,
          },
        }),
        201
      )
      const locations = expectOk(
        await owner.api.get<
          | {
              items?: {
                id: string
                warehouseId?: string
                isStockable?: boolean
              }[]
            }
          | { id: string; warehouseId?: string; isStockable?: boolean }[]
        >(`/warehouseLocation${base}/locations`),
        200
      )
      const all = Array.isArray(locations) ? locations : (locations.items ?? [])
      const mine = all.filter((l) => l.warehouseId === warehouse.id)
      const location = mine.find((l) => l.isStockable) ?? mine[0]
      expect(location).toBeDefined()

      const make = async (
        name: string,
        quantity: string,
        reorderPoint: string | null
      ) =>
        expectOk(
          await owner.api.post<{ id: string }>(`/item${base}/items`, {
            json: {
              name: `${name} ${tag}`,
              categoryId: category.id,
              baseUnitId: unit.id,
              costPrice: "10",
              sellingPrice: "20",
              ...(reorderPoint ? { reorderPoint } : {}),
              openingStock: {
                lines: [{ locationId: location!.id, quantity, cost: "10" }],
              },
            },
          }),
          201
        )

      // No opening stock at all, so no inventory_items row: the case from #991.
      const makeWithoutStock = async (name: string, reorderPoint: string) =>
        expectOk(
          await owner.api.post<{ id: string }>(`/item${base}/items`, {
            json: {
              name: `${name} ${tag}`,
              categoryId: category.id,
              baseUnitId: unit.id,
              costPrice: "10",
              sellingPrice: "20",
              reorderPoint,
            },
          }),
          201
        )

      const low = await make("Low", "3", "10") // 7 below
      const empty = await make("Empty", "5", "10") // goes to 0 below, 10 below
      await make("Enough", "50", "10")
      await make("NoPoint", "1", null)
      const inactive = await make("Inactive", "1", "10")
      const bare = await makeWithoutStock("Never", "10") // no stock row, so zero on hand

      await db
        .update(inventoryItems)
        .set({ onHandQty: "0" })
        .where(
          and(
            eq(inventoryItems.orgId, org.id),
            eq(inventoryItems.itemId, empty.id)
          )
        )
      await db
        .update(items)
        .set({ isActive: false })
        .where(and(eq(items.orgId, org.id), eq(items.id, inactive.id)))

      const widget = expectOk(
        await owner.api.get<DashboardWidgetResponse>(
          `/dashboard/organizations/${org.id}/widgets/stock_snapshot`
        ),
        200
      )
      const data = widget.data as {
        belowReorder: number
        zeroOrNegative: number
        lowest: {
          itemId: string
          name: string
          onHand: string
          reorderPoint: string
        }[]
      }
      // The scenario from #991 is real: the item has no balance row at all.
      const bareRows = await db
        .select({ id: inventoryItems.id })
        .from(inventoryItems)
        .where(
          and(
            eq(inventoryItems.orgId, org.id),
            eq(inventoryItems.itemId, bare.id)
          )
        )
      expect(bareRows).toHaveLength(0)

      // empty and bare are both 10 below, so the name breaks the tie.
      expect(data.belowReorder).toBe(3)
      expect(data.zeroOrNegative).toBe(2)
      expect(data.lowest.map((r) => r.itemId)).toEqual([
        empty.id,
        bare.id,
        low.id,
      ])
      expect(data.lowest.map((r) => Number(r.onHand))).toEqual([0, 0, 3])
      expect(data.lowest.map((r) => Number(r.reorderPoint))).toEqual([
        10, 10, 10,
      ])
      expect(JSON.stringify(data)).not.toMatch(/value|cost|price/i)
    })
  }
)
