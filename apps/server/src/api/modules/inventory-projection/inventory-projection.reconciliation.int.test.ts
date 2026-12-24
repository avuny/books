import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { inventoryItems, items, units, warehouseLocations } from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * The inbound projections reconcile to the documents that move them (#661 B4, criterion 1).
 *
 * `inventory_items.on_order_qty` and `inventory_items.in_transit_qty` are the stock an organization
 * expects rather than holds. Three writers move them through one port
 * (`inventory-projection`): a purchase order raises on-order, a purchase shipment moves it to
 * in-transit, a receipt clears it. Nothing in the schema ties either counter to those documents, and
 * before this file no test in the server referenced either column at all, so a cancel or a partial
 * receipt that missed a delta would leave a counter permanently wrong and no job would fail.
 *
 * The last test pins the rule that matters for a branch total: in-transit is **two** sources. Supplier
 * shipments live in `in_transit_qty`; stock moving between warehouses does not, it sits on hand at the
 * system `transit` location, and the item-stock reader adds both while excluding system warehouses from
 * on-hand. A branch total that read only the projection would undercount by the transfers in flight.
 *
 * The transfer leg posts through the real stock movement service, which takes row locks, and the Neon
 * HTTP proxy alone has no sessions, so those tests run only when LOCAL_NEON_WS_PORT points at the
 * wsproxy service (CI sets it; see docs/TESTING.md), the same gate the costing tests use.
 */
const realTx = Boolean(process.env.LOCAL_NEON_WS_PORT)

describe("inbound projection reconciliation (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let stock: typeof import("../stock-movement/index.js").stockMovementService
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults
  let projection: import("../inventory-projection/index.js").InventoryProjectionPort

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    stock = (await import("../stock-movement/index.js")).stockMovementService
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
    const { createInventoryProjection } = await import("../inventory-projection/index.js")
    projection = createInventoryProjection({ db })
  })

  /** A fresh organization, one stockable bin, the system transit location and one item. */
  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db.transaction((tx) => seedDefaults(tx, org.id))
    const locations = await db
      .select({
        id: warehouseLocations.id,
        warehouseId: warehouseLocations.warehouseId,
        systemRole: warehouseLocations.systemRole,
        isStockable: warehouseLocations.isStockable,
      })
      .from(warehouseLocations)
      .where(and(eq(warehouseLocations.orgId, org.id), eq(warehouseLocations.isStockable, true)))
    const bin = locations.find((l) => l.systemRole === null && l.isStockable)
    const transit = locations.find((l) => l.systemRole === "transit")
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Royal Cement",
          categoryId: category.id,
          baseUnitId: unit!.id,
          canAssembled: false,
          isReturnable: true,
          isInventoryTracked: true,
          isExpiryTracked: false,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
        },
      }),
      201
    )
    // The item API makes every inventory tracked item batch tracked; this file posts without batches.
    await db
      .update(items)
      .set({ isBatchTracked: false, isExpiryTracked: false })
      .where(eq(items.id, item.id))

    return {
      owner,
      org,
      itemId: item.id,
      binId: bin!.id,
      binWarehouseId: bin!.warehouseId,
      transitId: transit!.id,
      transitWarehouseId: transit!.warehouseId,
    }
  }

  const countersOf = async (orgId: string, itemId: string, locationId: string) => {
    const [row] = await db
      .select({
        onOrder: inventoryItems.onOrderQty,
        inTransit: inventoryItems.inTransitQty,
        onHand: inventoryItems.onHandQty,
        reserved: inventoryItems.reservedQty,
      })
      .from(inventoryItems)
      .where(
        and(
          eq(inventoryItems.orgId, orgId),
          eq(inventoryItems.itemId, itemId),
          eq(inventoryItems.locationId, locationId)
        )
      )
    return row
  }

  it("creates the row on a positive delta and merges several deltas for one location into one write", async () => {
    const a = await arrange()
    const key = { itemId: a.itemId, warehouseId: a.binWarehouseId, locationId: a.binId }

    await db.transaction((tx) =>
      projection.applyInboundDeltas(
        a.org.id,
        [
          { ...key, onOrderDelta: "10" },
          { ...key, inTransitDelta: "4" },
        ],
        tx
      )
    )
    let row = await countersOf(a.org.id, a.itemId, a.binId)
    expect(Number(row!.onOrder)).toBeCloseTo(10, 6)
    expect(Number(row!.inTransit)).toBeCloseTo(4, 6)
    // The projection never invents stock it holds.
    expect(Number(row!.onHand)).toBeCloseTo(0, 6)

    await db.transaction((tx) =>
      projection.applyInboundDeltas(
        a.org.id,
        [
          { ...key, onOrderDelta: "2.5" },
          { ...key, inTransitDelta: "1.5" },
        ],
        tx
      )
    )
    row = await countersOf(a.org.id, a.itemId, a.binId)
    expect(Number(row!.onOrder)).toBeCloseTo(12.5, 6)
    expect(Number(row!.inTransit)).toBeCloseTo(5.5, 6)

    // Signed deltas bring both counters back to zero and leave the row in place.
    await db.transaction((tx) =>
      projection.applyInboundDeltas(
        a.org.id,
        [{ ...key, onOrderDelta: "-12.5", inTransitDelta: "-5.5" }],
        tx
      )
    )
    row = await countersOf(a.org.id, a.itemId, a.binId)
    expect(Number(row!.onOrder)).toBeCloseTo(0, 6)
    expect(Number(row!.inTransit)).toBeCloseTo(0, 6)
  })

  it("refuses a decrement with no row to decrement instead of writing a negative counter", async () => {
    const a = await arrange()
    await expect(
      db.transaction((tx) =>
        projection.applyInboundDeltas(
          a.org.id,
          [{ itemId: a.itemId, warehouseId: a.binWarehouseId, locationId: a.binId, onOrderDelta: "-1" }],
          tx
        )
      )
    ).rejects.toThrow(/no row to decrement/)
    expect(await countersOf(a.org.id, a.itemId, a.binId)).toBeUndefined()
  })

  it.skipIf(!realTx)(
    "counts supplier in-transit and stock sitting at the transit location together, and keeps on-hand off the system warehouse",
    async () => {
      const a = await arrange()

      // Ten units received into the real bin, four on order, five shipped and not yet received.
      const received = await stock.post(a.owner.id, a.org.id, {
        type: "purchase",
        lines: [
          {
            itemId: a.itemId,
            toLocationId: a.binId,
            quantity: "10",
            cost: { source: "DOCUMENT", totalValueMinor: "1000" },
          },
        ],
      })
      expect(received.success).toBe(true)
      await db.transaction((tx) =>
        projection.applyInboundDeltas(
          a.org.id,
          [
            { itemId: a.itemId, warehouseId: a.binWarehouseId, locationId: a.binId, onOrderDelta: "4" },
            { itemId: a.itemId, warehouseId: a.binWarehouseId, locationId: a.binId, inTransitDelta: "5" },
          ],
          tx
        )
      )

      // Three of them move to the transit location: stock on hand at a system warehouse.
      const moved = await stock.post(a.owner.id, a.org.id, {
        type: "transfer",
        lines: [
          { itemId: a.itemId, fromLocationId: a.binId, toLocationId: a.transitId, quantity: "3" },
        ],
      })
      expect(moved.success).toBe(true)

      const counters = await countersOf(a.org.id, a.itemId, a.binId)
      expect(Number(counters!.onHand)).toBeCloseTo(7, 6)
      expect(Number(counters!.onOrder)).toBeCloseTo(4, 6)
      // The projection column is untouched by a transfer; the movement posted to the transit location.
      expect(Number(counters!.inTransit)).toBeCloseTo(5, 6)
      const transit = await countersOf(a.org.id, a.itemId, a.transitId)
      expect(Number(transit!.onHand)).toBeCloseTo(3, 6)

      const stockRead = await stock.getItemStock(a.org.id, a.itemId)
      expect(stockRead.success).toBe(true)
      const dto = stockRead.success ? stockRead.data : undefined
      expect(dto).toBeDefined()
      // In transit is the supplier projection plus the transfers in flight, and on hand is the real
      // warehouses only: a branch total that read the projection alone would say 5 here, not 8.
      expect(Number(dto!.inTransit)).toBeCloseTo(8, 6)
      expect(Number(dto!.onHand)).toBeCloseTo(7, 6)
      expect(Number(dto!.onOrder)).toBeCloseTo(4, 6)
    }
  )
})
