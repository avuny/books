import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { itemUnitPrices, unitConversions } from "@avuny/db"
import { createTestApp, createUserWithOrganization, expectFailure, expectOk, uniqueId, type TestApp } from "../../test-support/index.js"

// #1549: DB_TIMING_LOG makes the request middleware (db-timing.ts) print httpCalls and txCalls for the
// POST below. That count is the "before" number for the subrequest-budget fix; this file sets it so the
// measurement runs in the ordinary integration job, with no workflow change.
process.env.DB_TIMING_LOG = "1"

interface Sale {
  id: string
  status: string
  isWalkIn: boolean
  salesOrderId: string | null
  salesDeliveryId: string | null
  salesInvoiceId: string | null
  customerPaymentId: string | null
}

/** Quick sale on real rows: a catalog item with opening stock, then cash and card sales through the whole chain. */
describe("pos-sale journey (integration)", { timeout: 120_000 }, () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  async function fixture(itemPrices: Record<string, unknown> = { costPrice: "10", sellingPrice: "20" }) {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/organizations/${org.id}`
    const tag = uniqueId()
    const unit = expectOk(
      await owner.api.post<{ id: string }>(`/unit${base}/units`, { json: { name: `Piece ${tag}`, symbol: `pc${tag}`.slice(0, 8), type: "count" } }),
      201
    )
    const category = expectOk(await owner.api.post<{ id: string }>(`/itemCategory${base}/item-categories`, { json: { name: `Cat ${tag}` } }), 201)
    const warehouse = expectOk(
      await owner.api.post<{ id: string }>(`/warehouse${base}/warehouses`, {
        json: { code: `W${tag}`.slice(0, 12).toUpperCase(), name: `WH ${tag}`, createDefaultLocation: true },
      }),
      201
    )
    const locs = expectOk(
      await owner.api.get<{ items?: { id: string; warehouseId?: string; isStockable?: boolean }[] } | { id: string; warehouseId?: string; isStockable?: boolean }[]>(
        `/warehouseLocation${base}/locations`
      ),
      200
    )
    const all = Array.isArray(locs) ? locs : (locs.items ?? [])
    const mine = all.filter((l) => l.warehouseId === warehouse.id)
    const location = mine.find((l) => l.isStockable) ?? mine[0]!
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item${base}/items`, {
        json: {
          name: `Widget ${tag}`,
          categoryId: category.id,
          baseUnitId: unit.id,
          ...itemPrices,
          openingStock: { lines: [{ locationId: location.id, quantity: "50", cost: "1000" }] },
        },
      }),
      201
    )
    const url = `/posSale${base}/pos-sales`
    const sale = (over: Record<string, unknown> = {}, qty = "2") => ({
      idempotencyKey: randomUUID(),
      paymentMethod: "CASH",
      lines: [{ itemId: item.id, quantity: qty, unitId: unit.id, locationId: location.id, unitPrice: "2000", taxRateBps: 0 }],
      ...over,
    })
    return { owner, url, sale, org, category, item, unit, location }
  }

  it("completes a cash sale: order, delivery, invoice and payment, walk-in customer", async () => {
    const f = await fixture()
    const body = f.sale()
    const made = expectOk(await f.owner.api.post<Sale>(f.url, { json: body }), 201)
    expect(made.status).toBe("COMPLETED")
    expect(made.isWalkIn).toBe(true)
    for (const id of [made.salesOrderId, made.salesDeliveryId, made.salesInvoiceId, made.customerPaymentId]) expect(id).toBeTruthy()
  })

  it("returns the same sale for a retry with the same key and a conflict when the sale changed", async () => {
    const f = await fixture()
    const body = f.sale()
    const first = expectOk(await f.owner.api.post<Sale>(f.url, { json: body }), 201)
    const again = expectOk(await f.owner.api.post<Sale>(f.url, { json: body }), 201)
    expect(again.id).toBe(first.id)
    expect(again.salesInvoiceId).toBe(first.salesInvoiceId)
    const other = { ...body, lines: [{ ...body.lines[0]!, quantity: "3" }] }
    expectFailure(await f.owner.api.post(f.url, { json: other }), 409, "POS_SALE_IDEMPOTENCY_CONFLICT")
  })

  it("completes a card sale on the Card Clearing account", async () => {
    const f = await fixture()
    const made = expectOk(await f.owner.api.post<Sale>(f.url, { json: f.sale({ paymentMethod: "CARD" }) }), 201)
    expect(made.status).toBe("COMPLETED")
    expect(made.customerPaymentId).toBeTruthy()
  })

  it("reverses everything when the stock is not enough", async () => {
    const f = await fixture()
    const body = f.sale({}, "1000")
    const res = await f.owner.api.post(f.url, { json: body })
    expect(res.status).toBe(422)
    expect((res.body as { code?: string }).code).toBe("POS_SALE_COMPENSATED")
    const retry = await f.owner.api.post(f.url, { json: body })
    expect(retry.status).toBe(422)
  })

  it("rejects a client price that conflicts with the stored selling price", async () => {
    const f = await fixture()
    const body = f.sale()
    const changed = { ...body, lines: [{ ...body.lines[0]!, unitPrice: "1999" }] }
    expectFailure(await f.owner.api.post(f.url, { json: changed }), 422, "POS_SALE_PRICE_MISMATCH")
  })

  it("rejects a free-form discount and a client tax rate until their rule sources exist", async () => {
    const f = await fixture()
    const body = f.sale()
    const discounted = { ...body, lines: [{ ...body.lines[0]!, discountAmount: "50" }] }
    expectFailure(await f.owner.api.post(f.url, { json: discounted }), 422, "POS_SALE_DISCOUNT_BLOCKED")
    const taxed = { ...body, lines: [{ ...body.lines[0]!, taxRateBps: 1400 }] }
    expectFailure(await f.owner.api.post(f.url, { json: taxed }), 422, "POS_SALE_TAX_NOT_CONFIGURED")
  })

  it("sells the base unit at a price kept only in the per-unit table (bug #995)", async () => {
    const f = await fixture({ costPrice: "0.09" }) // items.selling_price stays NULL, as in QA
    const db = (await import("../../db.js")).db
    // The write API rejects base rows in item_unit_prices, but QA hit one in the data.
    await db.insert(itemUnitPrices).values({ orgId: f.org.id, itemId: f.item.id, unitId: f.unit.id, sellingPrice: "0.12" })
    const lines = (unitPrice: string) => [
      { itemId: f.item.id, quantity: "2", unitId: f.unit.id, locationId: f.location.id, unitPrice, taxRateBps: 0 },
    ]
    const made = expectOk(await f.owner.api.post<Sale>(f.url, { json: f.sale({ lines: lines("12") }) }), 201)
    expect(made.status).toBe("COMPLETED")
    expect(made.salesInvoiceId).toBeTruthy()
    // A wrong client price is still rejected against the per-unit row.
    expectFailure(await f.owner.api.post(f.url, { json: f.sale({ lines: lines("13") }) }), 422, "POS_SALE_PRICE_MISMATCH")
  })

  it("completes a quick sale in a globally convertible unit on a single-unit item (#1369)", async () => {
    const f = await fixture()
    const db = (await import("../../db.js")).db
    const base = `/organizations/${f.org.id}`
    const tag = uniqueId()
    const box = expectOk(
      await f.owner.api.post<{ id: string }>(`/unit${base}/units`, { json: { name: `Box ${tag}`, symbol: `bx${tag}`.slice(0, 8), type: "count" } }),
      201
    )
    // A single-unit item carries a hidden one-unit collection, so the only rule that can price
    // another unit for it is a global conversion to its base unit (#568, #1368). Stored as
    // "1 from = factor to": one box is ten pieces, so a box costs ten times the base price.
    await db.insert(unitConversions).values({ orgId: f.org.id, fromUnitId: box.id, toUnitId: f.unit.id, factor: "10" })
    const lines = (unitPrice: string) => [
      { itemId: f.item.id, quantity: "1", unitId: box.id, locationId: f.location.id, unitPrice, taxRateBps: 0 },
    ]
    const made = expectOk(await f.owner.api.post<Sale>(f.url, { json: f.sale({ lines: lines("20000") }) }), 201)
    expect(made.status).toBe("COMPLETED")
    for (const id of [made.salesOrderId, made.salesDeliveryId, made.salesInvoiceId, made.customerPaymentId]) expect(id).toBeTruthy()
    // The price is the server's, resolved from the base price and the factor: a client price one
    // minor unit away is refused, so the completed sale above cannot have been accepted on trust.
    expectFailure(await f.owner.api.post(f.url, { json: f.sale({ lines: lines("19999") }) }), 422, "POS_SALE_PRICE_MISMATCH")
  })

  it("derives a non-base price from a stored base row when the item column is null (bug #995)", async () => {
    const f = await fixture()
    const db = (await import("../../db.js")).db
    const base = `/organizations/${f.org.id}`
    const tag = uniqueId()
    const bag = expectOk(
      await f.owner.api.post<{ id: string }>(`/unit${base}/units`, { json: { name: `Bag ${tag}`, symbol: `bg${tag}`.slice(0, 8), type: "count" } }),
      201
    )
    const collection = expectOk(
      await f.owner.api.post<{ id: string }>(`/unitCollection${base}/unit-collections`, {
        json: { baseUnitId: f.unit.id, name: `Pack ${tag}`, units: [{ unitId: bag.id, conversionFactor: "24" }] },
      }),
      201
    )
    const item = expectOk(
      await f.owner.api.post<{ id: string }>(`/item${base}/items`, {
        json: {
          name: `Packed widget ${tag}`,
          categoryId: f.category.id,
          unitCollectionId: collection.id,
          openingStock: { lines: [{ locationId: f.location.id, quantity: "240", cost: "2160" }] },
        },
      }),
      201
    )
    // Only a stored base row prices this item: the non-base unit derives base x factor.
    await db.insert(itemUnitPrices).values({ orgId: f.org.id, itemId: item.id, unitId: f.unit.id, sellingPrice: "0.12" })
    const lines = (unitPrice: string) => [
      { itemId: item.id, quantity: "1", unitId: bag.id, locationId: f.location.id, unitPrice, taxRateBps: 0 },
    ]
    const made = expectOk(await f.owner.api.post<Sale>(f.url, { json: f.sale({ lines: lines("288") }) }), 201)
    expect(made.status).toBe("COMPLETED")
    expectFailure(await f.owner.api.post(f.url, { json: f.sale({ lines: lines("287") }) }), 422, "POS_SALE_PRICE_MISMATCH")
  })

  /**
   * The standalone create: a plain POST /sales-orders at 1, 3, 5 and 20 lines. Measured separately from the
   * POS order step, which also confirms the order. Counts are read from the DB_TIMING_LOG line for the route.
   */
  for (const lineCount of [1, 3, 5, 20] as const) {
    it(`creates a plain sales order with ${lineCount} lines, for the create endpoint's own count`, async () => {
      const f = await fixture()
      const customer = expectOk(
        await f.owner.api.post<{ id: string }>(`/party/organizations/${f.org.id}/parties`, {
          json: { partyType: "ORGANIZATION", displayName: `Customer ${uniqueId()}`, legalName: "Customer Ltd", roles: ["CUSTOMER"] },
        }),
        201
      )
      const lines = Array.from({ length: lineCount }, () => ({
        itemId: f.item.id,
        locationId: f.location.id,
        unitId: f.unit.id,
        orderedQty: "1",
        unitPrice: "2000",
        taxRateBps: 0,
      }))
      expectOk(
        await f.owner.api.post(`/salesOrder/organizations/${f.org.id}/sales-orders`, {
          json: { partyId: customer.id, orderDate: "2026-12-15", lines },
        }),
        201
      )
    })
  }
})
