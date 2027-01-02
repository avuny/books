import { eq } from "drizzle-orm"
import { beforeAll, describe, expect, it } from "vitest"
import type { DashboardWidgetResponse } from "@avuny/contracts"
import { recomputeEntitlements } from "@avuny/entitlements"
import {
  organizationEntitlementOverrides,
  organizationModules,
  purchaseReceiptLines,
  salesInvoices,
  salesOrders,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  uniqueId,
  type TestApp,
} from "../../test-support/index.js"

/**
 * The three data edges the dashboard report named as unproven and the coordinator routed here
 * (8029720512), exercised on real rows.
 *
 * Cases 2 and 3 drive the public API so the counts follow the real purchasing workflow, as
 * `dashboard.attention.int.test.ts` does. Case 1 needs a document whose reversal happened in a
 * later month, which no single API call produces, so its rows are inserted directly the way
 * `dashboard.receivables.int.test.ts` does it.
 */
describe("dashboard data edges on real rows (integration)", { timeout: 180_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  const enableModule = async (orgId: string, key: string) => {
    await db.insert(organizationEntitlementOverrides).values({
      orgId,
      key,
      kind: "module",
      value: true,
      reason: "dashboard edges test",
    })
    await db.insert(organizationModules).values({ orgId, moduleKey: key, enabled: true })
    await recomputeEntitlements(db, orgId, { cause: "dashboard_test" })
  }

  it("a cancelled order leaves the attention list without leaving a row of its own (#218 case 2)", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await enableModule(org.id, "module.purchasing")
    const base = `/organizations/${org.id}`
    const tag = uniqueId()
    const today = new Date().toISOString().slice(0, 10)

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
        json: { code: `W${tag}`.slice(0, 12).toUpperCase(), name: `Warehouse ${tag}`, createDefaultLocation: true },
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
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item${base}/items`, {
        json: {
          name: `Widget ${tag}`,
          categoryId: category.id,
          baseUnitId: unit.id,
          costPrice: "40",
          sellingPrice: "100",
          reorderPoint: "0", // keeps items_below_reorder out of these assertions
          openingStock: { lines: [{ locationId: location.id, quantity: "1", cost: "40" }] },
        },
      }),
      201
    )
    const vendor = expectOk(
      await owner.api.post<{ id: string }>(`/party${base}/parties`, {
        json: { roles: ["VENDOR"], partyType: "ORGANIZATION", displayName: `Vendor ${tag}` },
      }),
      201
    )
    const order = expectOk(
      await owner.api.post<{ id: string; lines: { id: string }[] }>(`/purchaseOrder${base}/purchase-orders`, {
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
      }),
      201
    )
    expectOk(
      await owner.api.post(`/purchaseOrder${base}/purchase-orders/${order.id}/confirm`, { json: {} }),
      200
    )
    expect(await rows()).toMatchObject({ purchase_orders_to_receive: 1 })

    expectOk(
      await owner.api.post(`/purchaseOrder${base}/purchase-orders/${order.id}/cancel`, {
        json: { reason: "supplier withdrew" },
      }),
      200
    )

    // The row is gone, and cancellation did not become an attention item of its own.
    const after = await rows()
    expect(after).not.toHaveProperty("purchase_orders_to_receive")
    expect(Object.keys(after)).toEqual([])
  })

  it("a partial receipt and partial bills split across the two attention rows (#218 case 3)", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    await enableModule(org.id, "module.purchasing")
    const base = `/organizations/${org.id}`
    const tag = uniqueId()
    const today = new Date().toISOString().slice(0, 10)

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
        json: { code: `W${tag}`.slice(0, 12).toUpperCase(), name: `Warehouse ${tag}`, createDefaultLocation: true },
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
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item${base}/items`, {
        json: {
          name: `Widget ${tag}`,
          categoryId: category.id,
          baseUnitId: unit.id,
          costPrice: "40",
          sellingPrice: "100",
          reorderPoint: "0",
          openingStock: { lines: [{ locationId: location.id, quantity: "1", cost: "40" }] },
        },
      }),
      201
    )
    const vendor = expectOk(
      await owner.api.post<{ id: string }>(`/party${base}/parties`, {
        json: { roles: ["VENDOR"], partyType: "ORGANIZATION", displayName: `Vendor ${tag}` },
      }),
      201
    )
    const order = expectOk(
      await owner.api.post<{ id: string; lines: { id: string }[] }>(`/purchaseOrder${base}/purchase-orders`, {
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
      }),
      201
    )
    expectOk(
      await owner.api.post(`/purchaseOrder${base}/purchase-orders/${order.id}/confirm`, { json: {} }),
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
                receivedQty: "6",
                acceptedQty: "6",
                isDirect: true,
              },
            ],
          },
        }
      ),
      201
    )
    expectOk(
      await owner.api.post(`/purchaseReceipt${base}/purchase-receipts/${receipt.id}/post`, { json: {} }),
      200
    )
    const [receiptLine] = await db
      .select({ id: purchaseReceiptLines.id })
      .from(purchaseReceiptLines)
      .where(eq(purchaseReceiptLines.purchaseReceiptId, receipt.id))
    const receiptLineId = receiptLine!.id

    // Four still outstanding on the order, six accepted and not yet billed.
    expect(await rows()).toMatchObject({
      purchase_orders_to_receive: 1,
      receipts_not_billed: 1,
    })

    // Posting a bill needs the supplier's own invoice number, so each bill carries one.
    const bill = async (qty: string, netAmountMinor: string, supplierInvoiceNumber: string) =>
      expectOk(
        await owner.api.post<{ id: string }>(`/vendorBill${base}/vendor-bills`, {
          json: {
            partyId: vendor.id,
            supplierInvoiceNumber,
            invoiceDate: today,
            dueDate: today,
            lines: [{ purchaseReceiptLineId: receiptLineId, billedQty: qty, netAmountMinor }],
          },
        }),
        201
      )

    // A DRAFT bill is not a bill yet: the unbilled row must not move on it.
    const first = await bill("4", "16000", "SUP-0001")
    expect(await rows()).toMatchObject({
      purchase_orders_to_receive: 1,
      receipts_not_billed: 1,
    })

    // Posting four of the six leaves two unbilled, so the row stays.
    expectOk(await owner.api.post(`/vendorBill${base}/vendor-bills/${first.id}/post`, { json: {} }), 200)
    expect(await rows()).toMatchObject({
      purchase_orders_to_receive: 1,
      receipts_not_billed: 1,
    })

    // Billing the rest clears the receipt row; the order is still four short.
    const second = await bill("2", "8000", "SUP-0002")
    expectOk(await owner.api.post(`/vendorBill${base}/vendor-bills/${second.id}/post`, { json: {} }), 200)
    const afterBills = await rows()
    expect(afterBills).toMatchObject({ purchase_orders_to_receive: 1 })
    expect(afterBills).not.toHaveProperty("receipts_not_billed")
  })

  it("a reversal action in a later month changes nothing in that month (#218 case 1)", async () => {
    // A reversal here is a status flip carrying `reversedAt`, not a reversal document with its own
    // accounting date, so "a reversal dated in a different period" cannot be constructed. What can
    // be, and is what the edge is reaching for: the document's own month loses it, and the month
    // the reversal happened in gains nothing from it.
    const { owner, org } = await createUserWithOrganization(t.app)
    await enableModule(org.id, "module.sales")

    const customer = expectOk(
      await owner.api.post<{ id: string }>(`/party/organizations/${org.id}/parties`, {
        json: {
          partyType: "ORGANIZATION",
          displayName: "Reversal Customer",
          legalName: "Reversal Customer Ltd",
          roles: ["CUSTOMER"],
        },
      }),
      201
    )
    const [order] = await db
      .insert(salesOrders)
      .values({
        orgId: org.id,
        number: "SO-000001",
        partyId: customer.id,
        orderDate: "2020-01-01",
        currency: org.defaultCurrency,
      })
      .returning()
    await db.insert(salesInvoices).values({
      orgId: org.id,
      number: "INV-000001",
      salesOrderId: order!.id,
      partyId: customer.id,
      invoiceDate: "2020-01-15",
      dueDate: "2020-01-15",
      currency: org.defaultCurrency,
      subtotalAmount: 10000,
      taxAmount: 0,
      totalAmount: 10000,
      status: "REVERSED",
      reversedAt: new Date("2020-02-10T09:00:00Z"),
      reverseReason: "reversed in the next period",
    })

    const salesFor = async (from: string, to: string) => {
      const w = expectOk(
        await owner.api.get<DashboardWidgetResponse>(
          `/dashboard/organizations/${org.id}/widgets/sales`,
          { query: { range: "custom", from, to, compare: "false" } }
        ),
        200
      )
      return (w.data as { value: string }).value
    }

    // Its own month loses the reversed invoice, and the reversal month gains nothing from it.
    expect(await salesFor("2020-01-01", "2020-01-31")).toBe("0")
    expect(await salesFor("2020-02-01", "2020-02-29")).toBe("0")
  })
})
