import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { inventoryItems, items, organizationEntitlementOverrides, organizationModules, units, warehouseLocations } from "@avuny/db"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

/**
 * The inbound projections reconcile to the purchase documents that move them (#661 B4, criterion 1).
 *
 * `inventory_projection.reconciliation.int.test.ts` asserts the counters at the port and at the
 * reader. This file drives the documents themselves through the real services, because the deltas
 * live in the document code: an order raises on-order, a shipment moves it to in-transit, a receipt
 * clears in-transit for a shipped line (or on-order for a direct one), and cancelling an order
 * releases what is left. If any of those deltas is missed or double-counted, the counters drift away
 * from what the documents say and no other job notices.
 *
 * The chain asserted here: order 10, confirm, ship 6, receive 4 of the 6, receive the remaining 2,
 * cancel the order. After each step the location's `on_order_qty` and `in_transit_qty` must equal
 * what the documents say is still expected, and the item-stock reader must report the same numbers.
 */
describe("inbound projections against purchase documents (integration)", { timeout: 180_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let stock: typeof import("../stock-movement/index.js").stockMovementService
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    stock = (await import("../stock-movement/index.js")).stockMovementService
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
  })

  /** A fresh organization with purchasing on, one stockable bin, one item and one supplier. */
  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/organizations/${org.id}`

    // A new organization has purchasing off; the purchase routes need it on.
    await db.insert(organizationEntitlementOverrides).values({
      orgId: org.id,
      key: "module.purchasing",
      kind: "module",
      value: true,
      reason: "inbound projection test",
    })
    await db.insert(organizationModules).values({
      orgId: org.id,
      moduleKey: "module.purchasing",
      enabled: true,
    })
    await recomputeEntitlements(db, org.id, { cause: "inbound_projection_test" })

    await db.transaction((tx) => seedDefaults(tx, org.id))
    const [bin] = await db
      .select({ id: warehouseLocations.id, warehouseId: warehouseLocations.warehouseId })
      .from(warehouseLocations)
      .where(
        and(
          eq(warehouseLocations.orgId, org.id),
          eq(warehouseLocations.isStockable, true),
          isNull(warehouseLocations.systemRole)
        )
      )
      .limit(1)
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory${base}/item-categories`, {
        json: { name: `Cement ${uniqueId()}` },
      }),
      201
    )
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item${base}/items`, {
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
    // The item API makes every inventory tracked item batch tracked; this chain posts without batches.
    await db.update(items).set({ isBatchTracked: false }).where(eq(items.id, item.id))

    const supplier = expectOk(
      await owner.api.post<{ id: string }>(`/party${base}/parties`, {
        json: {
          roles: ["VENDOR"],
          partyType: "ORGANIZATION",
          displayName: `Supplier ${uniqueId()}`,
        },
      }),
      201
    )

    return {
      owner,
      org,
      base,
      itemId: item.id,
      unitId: unit!.id,
      binId: bin!.id,
      warehouseId: bin!.warehouseId,
      supplierId: supplier.id,
    }
  }

  const countersOf = async (orgId: string, itemId: string, locationId: string) => {
    const [row] = await db
      .select({
        onOrder: inventoryItems.onOrderQty,
        inTransit: inventoryItems.inTransitQty,
        onHand: inventoryItems.onHandQty,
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

  /** The counters, and the same numbers as the item-stock reader reports them. */
  const expectCounters = async (
    a: { org: { id: string }; itemId: string; binId: string },
    expected: { onOrder: number; inTransit: number }
  ) => {
    const row = await countersOf(a.org.id, a.itemId, a.binId)
    expect(Number(row?.onOrder ?? 0)).toBeCloseTo(expected.onOrder, 6)
    expect(Number(row?.inTransit ?? 0)).toBeCloseTo(expected.inTransit, 6)
    const read = await stock.getItemStock(a.org.id, a.itemId)
    expect(read.success).toBe(true)
    if (read.success) {
      expect(Number(read.data.onOrder)).toBeCloseTo(expected.onOrder, 6)
      expect(Number(read.data.inTransit)).toBeCloseTo(expected.inTransit, 6)
    }
  }

  it("keeps on-order and in-transit equal to what the documents say through order, partial shipment, partial receipt and cancel", async () => {
    const a = await arrange()
    const today = new Date().toISOString().slice(0, 10)

    // 1. The order raises on-order by the ordered quantity.
    const order = expectOk(
      await a.owner.api.post<{ id: string; lines: { id: string }[] }>(
        `/purchaseOrder${a.base}/purchase-orders`,
        {
          json: {
            partyId: a.supplierId,
            orderDate: today,
            warehouseId: a.warehouseId,
            lines: [
              {
                itemId: a.itemId,
                locationId: a.binId,
                unitId: a.unitId,
                orderedQty: "10",
                unitPrice: "1000",
                discountAmount: "0",
                taxRateBps: 0,
              },
            ],
          },
        }
      ),
      201
    )
    const orderLineId = order.lines[0]!.id
    expectOk(await a.owner.api.post(`/purchaseOrder${a.base}/purchase-orders/${order.id}/confirm`, {}), 200)
    await expectCounters(a, { onOrder: 10, inTransit: 0 })

    // 2. Shipping six moves six from on-order to in-transit: the org still expects ten, but six of
    // them are now on a truck rather than on the order.
    const shipment = expectOk(
      await a.owner.api.post<{ id: string }>(
        `/purchaseShipment${a.base}/purchase-orders/${order.id}/shipments`,
        {
          json: {
            shipmentDate: today,
            lines: [{ purchaseOrderLineId: orderLineId, unitId: a.unitId, shippedQty: "6" }],
          },
        }
      ),
      201
    )
    expectOk(await a.owner.api.post(`/purchaseShipment${a.base}/purchase-shipments/${shipment.id}/post`, {}), 200)
    await expectCounters(a, { onOrder: 4, inTransit: 6 })

    // 3. Receiving four of the six clears in-transit by four and leaves the other two on the truck.
    const receipt = expectOk(
      await a.owner.api.post<{ id: string }>(`/purchaseReceipt${a.base}/purchase-orders/${order.id}/receipts`, {
        json: {
          receiptDate: today,
          lines: [
            {
              purchaseOrderLineId: orderLineId,
              unitId: a.unitId,
              locationId: a.binId,
              receivedQty: "4",
              acceptedQty: "4",
              rejectedQty: "0",
              isDirect: false,
            },
          ],
        },
      }),
      201
    )
    expectOk(await a.owner.api.post(`/purchaseReceipt${a.base}/purchase-receipts/${receipt.id}/post`, {}), 200)
    await expectCounters(a, { onOrder: 4, inTransit: 2 })
    const afterFirstReceipt = await countersOf(a.org.id, a.itemId, a.binId)
    expect(Number(afterFirstReceipt!.onHand)).toBeCloseTo(4, 6)

    // 4. Receiving the last two empties in-transit without touching on-order.
    const secondReceipt = expectOk(
      await a.owner.api.post<{ id: string }>(`/purchaseReceipt${a.base}/purchase-orders/${order.id}/receipts`, {
        json: {
          receiptDate: today,
          lines: [
            {
              purchaseOrderLineId: orderLineId,
              unitId: a.unitId,
              locationId: a.binId,
              receivedQty: "2",
              acceptedQty: "2",
              rejectedQty: "0",
              isDirect: false,
            },
          ],
        },
      }),
      201
    )
    expectOk(await a.owner.api.post(`/purchaseReceipt${a.base}/purchase-receipts/${secondReceipt.id}/post`, {}), 200)
    await expectCounters(a, { onOrder: 4, inTransit: 0 })
    const afterSecondReceipt = await countersOf(a.org.id, a.itemId, a.binId)
    expect(Number(afterSecondReceipt!.onHand)).toBeCloseTo(6, 6)

    // The four still open stay on order: they are expected and nothing has shipped for them.
    // The order itself can no longer be cancelled once it has fulfillment (the service answers
    // PURCHASE_ORDER_HAS_FULFILLMENT and points at close), so the cancel delta is exercised on a
    // second order that never ships.
    const second = expectOk(
      await a.owner.api.post<{ id: string }>(`/purchaseOrder${a.base}/purchase-orders`, {
        json: {
          partyId: a.supplierId,
          orderDate: today,
          warehouseId: a.warehouseId,
          lines: [
            {
              itemId: a.itemId,
              locationId: a.binId,
              unitId: a.unitId,
              orderedQty: "3",
              unitPrice: "1000",
              discountAmount: "0",
              taxRateBps: 0,
            },
          ],
        },
      }),
      201
    )
    expectOk(await a.owner.api.post(`/purchaseOrder${a.base}/purchase-orders/${second.id}/confirm`, {}), 200)
    await expectCounters(a, { onOrder: 7, inTransit: 0 })

    // 5. Cancelling the unfulfilled order releases exactly the on-order it raised.
    expectOk(await a.owner.api.post(`/purchaseOrder${a.base}/purchase-orders/${second.id}/cancel`, {}), 200)
    await expectCounters(a, { onOrder: 4, inTransit: 0 })
    const atEnd = await countersOf(a.org.id, a.itemId, a.binId)
    expect(Number(atEnd!.onHand)).toBeCloseTo(6, 6)

    // 6. Closing the fulfilled order releases the four it will never receive, which is the other
    // release path: a fulfilled order cannot be cancelled, it can only be closed.
    expectOk(await a.owner.api.post(`/purchaseOrder${a.base}/purchase-orders/${order.id}/close`, {}), 200)
    await expectCounters(a, { onOrder: 0, inTransit: 0 })
    const closed = await countersOf(a.org.id, a.itemId, a.binId)
    expect(Number(closed!.onHand)).toBeCloseTo(6, 6)
  })
})
