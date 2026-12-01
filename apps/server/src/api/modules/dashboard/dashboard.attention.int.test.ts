import { beforeAll, describe, expect, it } from "vitest"
import type { DashboardWidgetResponse } from "@avuny/contracts"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  organizationEntitlementOverrides,
  organizationModules,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

/**
 * TEST-PLAN W11 on a real database, for the rows that need real purchasing and stock documents:
 * purchase orders to receive, receipts not billed, draft bills and items below reorder. Each step
 * goes through the public API, so the counts follow the real workflow: confirm an order, post the
 * receipt, bill it, post the bill.
 */
describe(
  "dashboard attention rows on real purchasing rows (integration)",
  { timeout: 180_000 },
  () => {
    let t: TestApp
    let db: typeof import("../../db.js").db

    beforeAll(async () => {
      t = await createTestApp()
      db = (await import("../../db.js")).db
    })

    it("follows an order from confirmed to received and billed", async () => {
      const { owner, org } = await createUserWithOrganization(t.app)
      // A new org has purchasing off. The attention handler correctly omits those rows
      // unless both the entitlement and the organization module are enabled.
      await db.insert(organizationEntitlementOverrides).values({
        orgId: org.id,
        key: "module.purchasing",
        kind: "module",
        value: true,
        reason: "dashboard attention test",
      })
      await db.insert(organizationModules).values({
        orgId: org.id,
        moduleKey: "module.purchasing",
        enabled: true,
      })
      await recomputeEntitlements(db, org.id, { cause: "dashboard_test" })
      const base = `/organizations/${org.id}`
      const tag = uniqueId()
      const today = new Date().toISOString().slice(0, 10)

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
        await owner.api.get<{ items?: Loc[] } | Loc[]>(
          `/warehouseLocation${base}/locations`
        ),
        200
      )
      const mine = (
        Array.isArray(locations) ? locations : (locations.items ?? [])
      ).filter((l) => l.warehouseId === warehouse.id)
      const location = mine.find((l) => l.isStockable) ?? mine[0]!
      const item = expectOk(
        await owner.api.post<{ id: string }>(`/item${base}/items`, {
          json: {
            name: `Widget ${tag}`,
            categoryId: category.id,
            baseUnitId: unit.id,
            costPrice: "40",
            sellingPrice: "100",
            reorderPoint: "50", // 3 on hand now, 13 after the receipt: below in both states
            openingStock: {
              lines: [{ locationId: location.id, quantity: "3", cost: "40" }],
            },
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

      const rows = async () => {
        const w = expectOk(
          await owner.api.get<DashboardWidgetResponse>(
            `/dashboard/organizations/${org.id}/widgets/attention`
          ),
          200
        )
        const list = (w.data as { rows: { key: string; count: number }[] }).rows
        return Object.fromEntries(list.map((r) => [r.key, r.count]))
      }

      // Before any order: only the item below its reorder point.
      expect(await rows()).toMatchObject({ items_below_reorder: 1 })
      expect(await rows()).not.toHaveProperty("purchase_orders_to_receive")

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
        await owner.api.post(
          `/purchaseOrder${base}/purchase-orders/${order.id}/confirm`,
          { json: {} }
        ),
        200
      )
      expect(await rows()).toMatchObject({
        purchase_orders_to_receive: 1,
        items_below_reorder: 1,
      })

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
      expect(await rows()).toMatchObject({
        draft_purchase_receipts: 1,
        purchase_orders_to_receive: 1,
      })
      expectOk(
        await owner.api.post(
          `/purchaseReceipt${base}/purchase-receipts/${receipt.id}/post`,
          { json: {} }
        ),
        200
      )
      const afterReceipt = await rows()
      expect(afterReceipt).toMatchObject({
        receipts_not_billed: 1,
        items_below_reorder: 1,
      })
      expect(afterReceipt).not.toHaveProperty("purchase_orders_to_receive")
      expect(afterReceipt).not.toHaveProperty("draft_purchase_receipts")

      const bill = expectOk(
        await owner.api.post<{ id: string }>(
          `/vendorBill${base}/vendor-bills/from-receipt`,
          {
            json: {
              purchaseReceiptId: receipt.id,
              invoiceDate: today,
              supplierInvoiceNumber: `SUP-${tag}`,
            },
          }
        ),
        201
      )
      // A draft bill does not bill the receipt yet.
      expect(await rows()).toMatchObject({
        draft_vendor_bills: 1,
        receipts_not_billed: 1,
      })
      expectOk(
        await owner.api.post(
          `/vendorBill${base}/vendor-bills/${bill.id}/post`,
          { json: {} }
        ),
        200
      )
      const done = await rows()
      expect(done).not.toHaveProperty("receipts_not_billed")
      expect(done).not.toHaveProperty("draft_vendor_bills")
      expect(done).toMatchObject({ items_below_reorder: 1 })
    })
  }
)
