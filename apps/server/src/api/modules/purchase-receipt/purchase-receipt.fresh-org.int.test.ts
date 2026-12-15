import { beforeAll, describe, expect, it } from "vitest"
import { organizationEntitlementOverrides, organizationModules } from "@avuny/db"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #1552, the combination the per-PR evidence could not cover.
 *
 * The fix came in two halves merged separately: a new organization is created with its chart of
 * accounts (PR #1580), and a receipt that cannot post to accounting now names the missing mapping
 * instead of asking for a retry (PR #1579). Each half had its own test; neither proved the pair -
 * an organization created the way the product creates one, then a goods receipt posted against it.
 *
 * Nothing in this file seeds accounting, and the item is created without opening stock, because
 * opening stock initializes the chart itself (`item-opening-stock.ts`). If this test passes, the
 * chart came from creation and nowhere else.
 */
describe(
  "a goods receipt posts in an organization created through the product (integration, #1552)",
  { timeout: 180_000 },
  () => {
    let t: TestApp
    let db: typeof import("../../db.js").db

    beforeAll(async () => {
      t = await createTestApp()
      db = (await import("../../db.js")).db
    })

    it("creates the organization with a chart, then posts a receipt against it", async () => {
      const { owner, org } = await createUserWithOrganization(t.app)
      const base = `/organizations/${org.id}`

      // A new organization has purchasing off; the receipt routes need it on.
      await db.insert(organizationEntitlementOverrides).values({
        orgId: org.id,
        key: "module.purchasing",
        kind: "module",
        value: true,
        reason: "fresh-org receipt test",
      })
      await db.insert(organizationModules).values({
        orgId: org.id,
        moduleKey: "module.purchasing",
        enabled: true,
      })
      await recomputeEntitlements(db, org.id, { cause: "fresh_org_receipt_test" })

      // The first half, asserted through the product's own read path before anything else happens:
      // an organization that came out of creation with no chart would fail here.
      const chart = expectOk(
        await owner.api.get<{ items?: { code: string }[] } | { code: string }[]>(
          `/accounting${base}/accounts`
        ),
        200
      )
      const accounts = Array.isArray(chart) ? chart : (chart.items ?? [])
      expect(accounts.length, "creation must give the organization a chart of accounts").toBeGreaterThan(0)

      const tag = uniqueId()
      const today = new Date().toISOString().slice(0, 10)

      const unit = expectOk(
        await owner.api.post<{ id: string }>(`/unit${base}/units`, {
          json: { name: `Piece ${tag}`, symbol: `pc${tag}`.slice(0, 8), type: "count" },
        }),
        201
      )
      const category = expectOk(
        await owner.api.post<{ id: string }>(
          `/itemCategory${base}/item-categories`,
          { json: { name: `Category ${tag}` } }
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
      type Loc = { id: string; warehouseId?: string; isStockable?: boolean }
      const locations = expectOk(
        await owner.api.get<{ items?: Loc[] } | Loc[]>(`/warehouseLocation${base}/locations`),
        200
      )
      const mine = (Array.isArray(locations) ? locations : (locations.items ?? [])).filter(
        (l) => l.warehouseId === warehouse.id
      )
      const location = mine.find((l) => l.isStockable) ?? mine[0]!

      // No `openingStock`: that would initialize the chart on its own and make this test prove
      // nothing about creation.
      const item = expectOk(
        await owner.api.post<{ id: string }>(`/item${base}/items`, {
          json: {
            name: `Widget ${tag}`,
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

      // The second half: the post that used to fail with "Nothing was changed. Please try again".
      const posted = expectOk(
        await owner.api.post<{
          status: string
          stockMovementId: string | null
          journalEntryId: string | null
        }>(`/purchaseReceipt${base}/purchase-receipts/${receipt.id}/post`, { json: {} }),
        200
      )
      expect(posted.status).toBe("POSTED")
      expect(posted.stockMovementId, "the receipt moved stock").not.toBeNull()
      // The journal is the step that needed an account mapping. Its presence is what proves the
      // chart from creation was enough, not merely that the accounts exist.
      expect(posted.journalEntryId, "the receipt posted a journal against the creation-time chart").not.toBeNull()
    })
  }
)
