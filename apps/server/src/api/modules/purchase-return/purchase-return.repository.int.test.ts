import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { items, purchaseReturnLines, units, warehouseLocations } from "@avuny/db"
import { db } from "../../db.js"
import {
  createPurchaseReturnRepository,
  detailLineSelect,
} from "./purchase-return.repository.js"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #1060 batch (purchase-return): the return detail-lines select read `name` from both
 * the joined item and the joined warehouse location, so the generated SQL carried the
 * same output label twice. Both columns now carry explicit aliases, as a defensive
 * convention: one unambiguous label per column, so no consumer that reads rows by label
 * can mix the item's name up with the location it was returned from.
 *
 * Read the value assertions with their limit, per the earlier #1060 batches: the mapped
 * Drizzle/Neon path maps rows by selected-field position, so duplicate labels do not
 * collapse there and these assertions would pass on the old select too. They are
 * value-shape coverage through the real join, not proof of an old failure. The regression
 * test is the generated-SQL assertion at the bottom: it fails if either alias is removed.
 * A fake-repository unit test cannot see any of this.
 *
 * Seeding follows the purchase-return integration test's arrange flow (seeded defaults,
 * chart of accounts, posted receipt) because a return line's composite foreign keys reach
 * the receipt line, item, warehouse and location; direct inserts would have to fabricate
 * all of them.
 */
describe("purchase return repository against the database", () => {
  let t: TestApp
  let returns: typeof import("./index.js").purchaseReturnService
  let receipts: typeof import("../purchase-receipt/index.js").purchaseReceiptService
  let accounting: ReturnType<typeof import("../accounting/index.js").getAccountingService>
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults

  beforeAll(async () => {
    t = await createTestApp()
    returns = (await import("./index.js")).purchaseReturnService
    receipts = (await import("../purchase-receipt/index.js")).purchaseReceiptService
    accounting = (await import("../accounting/index.js")).getAccountingService()
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
  })

  it("findDetail gives the item and its return location their own names", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db.transaction((tx) => seedDefaults(tx, org.id))
    await db.transaction(async (tx) => {
      const chart = await accounting.initializeChartOfAccounts(org.id, tx)
      if (!chart.success) throw new Error(`chart failed: ${chart.error}`)
    })
    const [bin] = await db
      .select({
        id: warehouseLocations.id,
        name: warehouseLocations.name,
        warehouseId: warehouseLocations.warehouseId,
      })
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

    const tag = uniqueId()
    const itemName = `Royal Cement ${tag}`
    expect(bin!.name).not.toBe(itemName)

    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: `Category ${tag}` },
      }),
      201
    )
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: itemName,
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
    await db
      .update(items)
      .set({ inventoryValuationMethod: "fifo", isBatchTracked: false })
      .where(eq(items.id, item.id))
    const party = expectOk(
      await owner.api.post<{ id: string }>(`/party/organizations/${org.id}/parties`, {
        json: { roles: ["VENDOR"], partyType: "ORGANIZATION", displayName: `Supplier ${tag}` },
      }),
      201
    )
    const order = expectOk(
      await owner.api.post<{ id: string; lines: { id: string }[] }>(
        `/purchaseOrder/organizations/${org.id}/purchase-orders`,
        {
          json: {
            partyId: party.id,
            orderDate: "2026-11-01",
            warehouseId: bin!.warehouseId,
            lines: [
              { itemId: item.id, locationId: bin!.id, unitId: unit!.id, orderedQty: "10", unitPrice: "100" },
            ],
          },
        }
      ),
      201
    )
    expectOk(
      await owner.api.post(`/purchaseOrder/organizations/${org.id}/purchase-orders/${order.id}/confirm`),
      200
    )
    const draft = expectOk(
      await owner.api.post<{ id: string; lines: { id: string }[] }>(
        `/purchaseReceipt/organizations/${org.id}/purchase-orders/${order.id}/receipts`,
        {
          json: {
            receiptDate: "2026-11-05",
            lines: [
              {
                purchaseOrderLineId: order.lines[0]!.id,
                unitId: unit!.id,
                locationId: bin!.id,
                receivedQty: "10",
                acceptedQty: "10",
                isDirect: true,
              },
            ],
          },
        }
      ),
      201
    )
    const posted = await receipts.post(owner.id, org.id, draft.id)
    if (!posted.success) throw new Error(`receipt post failed: ${JSON.stringify(posted)}`)

    const created = await returns.createForReceipt(owner.id, org.id, draft.id, {
      returnDate: "2026-11-10",
      reason: "Damaged",
      lines: [
        {
          purchaseReceiptLineId: draft.lines[0]!.id,
          locationId: bin!.id,
          quantity: "4",
          against: "UNBILLED",
        },
      ],
    })
    if (!created.success) throw new Error(`create failed: ${JSON.stringify(created)}`)

    const detail = await createPurchaseReturnRepository({ db }).findDetail(org.id, created.data.id)
    expect(detail).not.toBeNull()
    expect(detail!.lines).toHaveLength(1)

    const line = detail!.lines[0]!
    expect(line.itemName).not.toBe(line.locationName)
    expect(line.itemName).toBe(itemName)
    expect(line.locationName).toBe(bin!.name)
  })

  it("the generated SQL carries an explicit alias for every joined column", () => {
    // Built from the repository's own select object (not a copy), so removing an
    // alias from the repository fails this. toSQL() renders without executing.
    const sqlText = db.select(detailLineSelect).from(purchaseReturnLines).toSQL().sql
    for (const alias of ["item_name", "unit_symbol", "location_name"]) {
      expect(sqlText).toContain(`as "${alias}"`)
    }
  })
})
