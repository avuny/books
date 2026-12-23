import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { salesDeliveryLines, units, warehouseLocations } from "@avuny/db"
import { db } from "../../db.js"
import {
  createSalesDeliveryRepository,
  detailLineSelect,
} from "./sales-delivery.repository.js"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #1060 batch (sales-delivery): the delivery detail-lines select read `name` from both
 * the joined item and the joined warehouse location, so the generated SQL carried the
 * same output label twice. Every joined column now carries an explicit alias, as a
 * defensive convention: one unambiguous label per column, so no consumer that reads
 * rows by label can mix the item's name up with the location it was delivered from.
 *
 * Read the value assertions with their limit, per the earlier #1060 batches: the mapped
 * Drizzle/Neon path maps rows by selected-field position, so duplicate labels do not
 * collapse there and these assertions would pass on the old select too. They are
 * value-shape coverage through the real join, not proof of an old failure. The regression
 * test is the generated-SQL assertion at the bottom: it fails if any alias is removed.
 * A fake-repository unit test cannot see any of this.
 *
 * Seeding follows the sales-delivery allocation integration test's arrange flow (chart
 * of accounts, item with opening stock, customer, confirmed order, posted delivery)
 * because a delivery line's composite foreign keys reach the order line, item,
 * warehouse and location; direct inserts would have to fabricate all of them.
 */
describe("sales delivery repository against the database", () => {
  let t: TestApp
  let accounting: ReturnType<typeof import("../accounting/index.js").getAccountingService>

  beforeAll(async () => {
    t = await createTestApp()
    accounting = (await import("../accounting/index.js")).getAccountingService()
  })

  it("findDetail gives the item and its delivery location their own names", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    // Delivery posting writes COGS journals. Organization creation seeds inventory defaults, not the ledger.
    const chart = await db.transaction((tx) => accounting.initializeChartOfAccounts(org.id, tx))
    if (!chart.success) throw new Error(`chart of accounts failed: ${JSON.stringify(chart)}`)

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
    if (!bin) throw new Error("the new organization has no stockable location")
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    if (!unit) throw new Error("no seeded unit")

    const tag = uniqueId()
    const itemName = `Delivered widget ${tag}`
    expect(bin.name).not.toBe(itemName)
    const today = new Date().toISOString().slice(0, 10)

    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: `Deliveries ${tag}` },
      }),
      201
    )
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: itemName,
          categoryId: category.id,
          baseUnitId: unit.id,
          sellingPrice: "100",
          costPrice: "40",
          canAssembled: false,
          isReturnable: true,
          isInventoryTracked: true,
          isExpiryTracked: false,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
          openingStock: { lines: [{ locationId: bin.id, quantity: "50", cost: "40" }] },
        },
      }),
      201
    )
    const customer = expectOk(
      await owner.api.post<{ id: string }>(`/party/organizations/${org.id}/parties`, {
        json: { roles: ["CUSTOMER"], partyType: "ORGANIZATION", displayName: `Customer ${tag}` },
      }),
      201
    )
    const order = expectOk(
      await owner.api.post<{ id: string; lines: { id: string }[] }>(
        `/salesOrder/organizations/${org.id}/sales-orders`,
        {
          json: {
            partyId: customer.id,
            orderDate: today,
            warehouseId: bin.warehouseId,
            lines: [
              {
                itemId: item.id,
                locationId: bin.id,
                unitId: unit.id,
                orderedQty: "4",
                unitPrice: "10000",
              },
            ],
          },
        }
      ),
      201
    )
    expectOk(await owner.api.post(`/salesOrder/organizations/${org.id}/sales-orders/${order.id}/confirm`), 200)
    const delivery = expectOk(
      await owner.api.post<{ id: string; lines: { id: string }[] }>(
        `/salesDelivery/organizations/${org.id}/sales-orders/${order.id}/deliveries`,
        {
          json: {
            deliveryDate: today,
            lines: [{ salesOrderLineId: order.lines[0]!.id, quantity: "4" }],
          },
        }
      ),
      201
    )
    expectOk(
      await owner.api.post(`/salesDelivery/organizations/${org.id}/sales-deliveries/${delivery.id}/post`),
      200
    )

    const detail = await createSalesDeliveryRepository({ db }).findDetail(org.id, delivery.id)
    expect(detail).not.toBeNull()
    expect(detail!.lines).toHaveLength(1)

    const line = detail!.lines[0]!
    expect(line.itemName).not.toBe(line.locationName)
    expect(line.itemName).toBe(itemName)
    expect(line.locationName).toBe(bin.name)
  })

  it("the generated SQL carries an explicit alias for every joined column", () => {
    // Built from the repository's own select object (not a copy), so removing an
    // alias from the repository fails this. toSQL() renders without executing.
    const sqlText = db.select(detailLineSelect).from(salesDeliveryLines).toSQL().sql
    for (const alias of ["item_name", "unit_symbol", "location_name"]) {
      expect(sqlText).toContain(`as "${alias}"`)
    }
  })
})
