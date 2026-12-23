import { beforeAll, describe, expect, it } from "vitest"
import type { DashboardWidgetResponse } from "@avuny/contracts"
import { and, eq } from "drizzle-orm"
import { items } from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #992 on real rows: the items list says when an item is below its own reorder point, and can be
 * narrowed to exactly those items.
 *
 * The rule is the dashboard's (#991/#1100): active and inventory tracked only, on hand summed over
 * the real warehouses, strictly below the item's own reorder point, and an item that never had a
 * stock row counts as zero on hand. The last assertion is the one that matters: the dashboard
 * counter and the list filter return the same items, so the two surfaces cannot drift apart again.
 */
describe(
  "items list below reorder point (integration)",
  { timeout: 120_000 },
  () => {
    let t: TestApp
    let db: typeof import("../../db.js").db

    beforeAll(async () => {
      t = await createTestApp()
      db = (await import("../../db.js")).db
    })

    it("flags the items below their own reorder point and filters to exactly those", async () => {
      const { owner, org } = await createUserWithOrganization(t.app)
      const base = `/organizations/${org.id}`
      const tag = uniqueId()

      const unit = expectOk(
        await owner.api.post<{ id: string }>(`/unit${base}/units`, {
          json: { name: `Piece ${tag}`, symbol: `pc${tag}`.slice(0, 8), type: "count" },
        }),
        201
      )
      const category = expectOk(
        await owner.api.post<{ id: string }>(`/itemCategory${base}/item-categories`, {
          json: { name: `Category ${tag}` },
        }),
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
          | { items?: { id: string; warehouseId?: string; isStockable?: boolean }[] }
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

      // No opening stock at all, so no inventory_items row: zero on hand, the #991 shape.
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

      const low = await make("Low", "3", "10") // 3 < 10
      const atPoint = await make("AtPoint", "10", "10") // 10 is not below 10
      await make("Enough", "50", "10")
      const noPointItem = await make("NoPoint", "1", null)
      const bare = await makeWithoutStock("Never", "10")
      const inactive = await make("Inactive", "1", "10")

      await db
        .update(items)
        .set({ isActive: false })
        .where(and(eq(items.orgId, org.id), eq(items.id, inactive.id)))

      const list = expectOk(
        await owner.api.get<{
          items: {
            id: string
            reorderPoint?: string | null
            isBelowReorderPoint: boolean
            availableQuantity?: string | null
          }[]
          total: number
        }>(`/item${base}/items?pageSize=50`),
        200
      )

      const byId = new Map(list.items.map((row) => [row.id, row]))
      expect(byId.get(low.id)?.isBelowReorderPoint).toBe(true)
      expect(byId.get(low.id)?.reorderPoint).toBe("10.000000")
      expect(byId.get(bare.id)?.isBelowReorderPoint).toBe(true)
      // Strictly below: an item exactly at its reorder point is not flagged.
      expect(byId.get(atPoint.id)?.isBelowReorderPoint).toBe(false)
      expect(byId.get(atPoint.id)?.reorderPoint).toBe("10.000000")
      expect(byId.get(inactive.id)?.isBelowReorderPoint).toBe(false)
      // An item with no reorder point has no threshold to be below.
      expect(byId.get(noPointItem.id)?.reorderPoint).toBeNull()
      expect(byId.get(noPointItem.id)?.isBelowReorderPoint).toBe(false)

      const filtered = expectOk(
        await owner.api.get<{
          items: { id: string; isBelowReorderPoint: boolean }[]
          total: number
        }>(`/item${base}/items?pageSize=50&belowReorderPoint=true`),
        200
      )
      expect(filtered.total).toBe(2)
      expect(filtered.items.map((row) => row.id).sort()).toEqual(
        [low.id, bare.id].sort()
      )
      expect(filtered.items.every((row) => row.isBelowReorderPoint)).toBe(true)

      // The invariant: the dashboard counter and the list filter are the same set of items.
      const widget = expectOk(
        await owner.api.get<DashboardWidgetResponse>(
          `/dashboard/organizations/${org.id}/widgets/stock_snapshot`
        ),
        200
      )
      const snapshot = widget.data as { belowReorder: number }
      expect(snapshot.belowReorder).toBe(filtered.total)
    })
  }
)
