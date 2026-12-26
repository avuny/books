import { beforeAll, describe, expect, it } from "vitest"
import {
  organizationEntitlementOverrides,
  organizationModules,
  purchaseReceiptLines,
} from "@avuny/db"
import { recomputeEntitlements } from "@avuny/entitlements"
import { db } from "../../db.js"
import {
  createPurchaseReceiptRepository,
  detailLineSelect,
} from "./purchase-receipt.repository.js"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #1060 batch (purchase-receipt): the receipt detail-lines select read `name` from both
 * the joined item and the joined warehouse location, so the generated SQL carried the
 * same output label twice. Both columns now carry explicit aliases, as a defensive
 * convention: one unambiguous label per column, so no consumer that reads rows by label
 * can mix the item's name up with the location it was received into.
 *
 * Read the value assertions with their limit, per the earlier #1060 batches: the mapped
 * Drizzle/Neon path maps rows by selected-field position, so duplicate labels do not
 * collapse there and these assertions would pass on the old select too. They are
 * value-shape coverage through the real join, not proof of an old failure. The regression
 * test is the generated-SQL assertion at the bottom: it fails if either alias is removed.
 * A fake-repository unit test cannot see any of this.
 *
 * Seeding goes through the product API (the fresh-org receipt test's flow) because a
 * receipt line's composite foreign keys reach the order line, item, warehouse and
 * location; direct inserts would have to fabricate all of them.
 */
describe("purchase receipt repository against the database", () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("findDetail gives the item and its receiving location their own names", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/organizations/${org.id}`

    // A new organization has purchasing off; the receipt routes need it on.
    await db.insert(organizationEntitlementOverrides).values({
      orgId: org.id,
      key: "module.purchasing",
      kind: "module",
      value: true,
      reason: "purchase-receipt repository test",
    })
    await db.insert(organizationModules).values({
      orgId: org.id,
      moduleKey: "module.purchasing",
      enabled: true,
    })
    await recomputeEntitlements(db, org.id, { cause: "purchase_receipt_repository_test" })

    const tag = uniqueId()
    const today = new Date().toISOString().slice(0, 10)
    const itemName = `Widget ${tag}`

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
    type Loc = { id: string; name: string; warehouseId?: string; isStockable?: boolean }
    const locations = expectOk(
      await owner.api.get<{ items?: Loc[] } | Loc[]>(`/warehouseLocation${base}/locations`),
      200
    )
    const mine = (Array.isArray(locations) ? locations : (locations.items ?? [])).filter(
      (l) => l.warehouseId === warehouse.id
    )
    const location = mine.find((l) => l.isStockable) ?? mine[0]!
    expect(location.name).not.toBe(itemName)

    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item${base}/items`, {
        json: {
          name: itemName,
          categoryId: category.id,
          baseUnitId: unit.id,
          costPrice: "40",
          sellingPrice: "100",
        },
      }),
      201
    )
    const vendor = expectOk(
      await owner.api.post<{ id: string }>(`/party${base}/parties`, {
        json: {
          roles: ["VENDOR"],
          partyType: "ORGANIZATION",
          displayName: `Vendor ${tag}`,
        },
      }),
      201
    )

    const order = expectOk(
      await owner.api.post<{ id: string; lines: { id: string }[] }>(
        `/purchaseOrder${base}/purchase-orders`,
        {
          json: {
            partyId: vendor.id,
            orderDate: today,
            warehouseId: warehouse.id,
            lines: [
              {
                itemId: item.id,
                locationId: location.id,
                unitId: unit.id,
                orderedQty: "10",
                unitPrice: "4000",
              },
            ],
          },
        }
      ),
      201
    )
    expectOk(
      await owner.api.post(`/purchaseOrder${base}/purchase-orders/${order.id}/confirm`, {
        json: {},
      }),
      200
    )

    const receipt = expectOk(
      await owner.api.post<{ id: string }>(
        `/purchaseReceipt${base}/purchase-orders/${order.id}/receipts`,
        {
          json: {
            receiptDate: today,
            lines: [
              {
                purchaseOrderLineId: order.lines[0]!.id,
                unitId: unit.id,
                locationId: location.id,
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

    const detail = await createPurchaseReceiptRepository({ db }).findDetail(org.id, receipt.id)
    expect(detail).not.toBeNull()
    expect(detail!.lines).toHaveLength(1)

    const line = detail!.lines[0]!
    expect(line.itemName).not.toBe(line.locationName)
    expect(line.itemName).toBe(itemName)
    expect(line.locationName).toBe(location.name)
  })

  it("the generated SQL carries an explicit alias for every joined column", () => {
    // Built from the repository's own select object (not a copy), so removing an
    // alias from the repository fails this. toSQL() renders without executing.
    const sqlText = db.select(detailLineSelect).from(purchaseReceiptLines).toSQL().sql
    for (const alias of ["item_name", "unit_symbol", "location_name"]) {
      expect(sqlText).toContain(`as "${alias}"`)
    }
  })
})
