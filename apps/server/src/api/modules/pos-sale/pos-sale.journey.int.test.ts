import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { and, eq } from "drizzle-orm"
import {
  customerPayments,
  itemUnitPrices,
  posSales,
  salesDeliveries,
  salesInvoices,
  salesOrders,
  unitConversions,
} from "@avuny/db"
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

/**
 * Drive a sale the way the cashier's client does since #1549: the create request runs the order, and each
 * advance request runs the next document, until the sale is no longer PROCESSING.
 */
async function runSale(f: { owner: any; url: string }, body: Record<string, unknown>): Promise<Sale> {
  let sale = expectOk(await f.owner.api.post(f.url, { json: body }), 201) as Sale
  while (sale.status === "PROCESSING") {
    sale = expectOk(await f.owner.api.post(`${f.url}/${sale.id}/advance`, {}), 200) as Sale
  }
  return sale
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
    const made = await runSale(f, body)
    expect(made.status).toBe("COMPLETED")
    expect(made.isWalkIn).toBe(true)
    for (const id of [made.salesOrderId, made.salesDeliveryId, made.salesInvoiceId, made.customerPaymentId]) expect(id).toBeTruthy()
  })

  it("returns the same sale for a retry with the same key and a conflict when the sale changed", async () => {
    const f = await fixture()
    const body = f.sale()
    const first = await runSale(f, body)
    const again = await runSale(f, body)
    expect(again.id).toBe(first.id)
    expect(again.salesInvoiceId).toBe(first.salesInvoiceId)
    const other = { ...body, lines: [{ ...body.lines[0]!, quantity: "3" }] }
    expectFailure(await f.owner.api.post(f.url, { json: other }), 409, "POS_SALE_IDEMPOTENCY_CONFLICT")
  })

  it("completes a card sale on the Card Clearing account", async () => {
    const f = await fixture()
    const made = await runSale(f, f.sale({ paymentMethod: "CARD" }))
    expect(made.status).toBe("COMPLETED")
    expect(made.customerPaymentId).toBeTruthy()
  })

  it("reverses everything when the stock is not enough", async () => {
    const f = await fixture()
    const body = f.sale({}, "1000")
    // The create only prices and records the sale; the order is the first step, so the stock failure lands
    // on the advance request that tries to make it (#1549).
    const created = expectOk(await f.owner.api.post<Sale>(f.url, { json: body }), 201)
    const res = await f.owner.api.post(`${f.url}/${created.id}/advance`, {})
    expect(res.status).toBe(422)
    expect((res.body as { code?: string }).code).toBe("POS_SALE_COMPENSATED")
    // Retrying the same sale, by advancing it or by re-sending the same key, never charges anything.
    const retryAdvance = await f.owner.api.post(`${f.url}/${created.id}/advance`, {})
    expect(retryAdvance.status).toBe(422)
    const retryCreate = await f.owner.api.post(f.url, { json: body })
    expect(retryCreate.status).toBe(422)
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
    const made = await runSale(f, f.sale({ lines: lines("12") }))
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
    const made = await runSale(f, f.sale({ lines: lines("20000") }))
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
    const made = await runSale(f, f.sale({ lines: lines("288") }))
    expect(made.status).toBe("COMPLETED")
    expectFailure(await f.owner.api.post(f.url, { json: f.sale({ lines: lines("287") }) }), 422, "POS_SALE_PRICE_MISMATCH")
  })
  it("keeps an abandoned sale resumable at the step it stopped on and never posts a document twice (#1549)", async () => {
    const f = await fixture()
    const db = (await import("../../db.js")).db
    const body = f.sale()

    // Stop right after the create. The sale exists, is visibly unfinished, and says so in the history list.
    let sale = expectOk(await f.owner.api.post<Sale>(f.url, { json: body }), 201)
    expect(sale.status).toBe("PROCESSING")
    expect(sale.salesOrderId).toBeNull()
    expect(sale.salesDeliveryId).toBeNull()
    expect(sale.salesInvoiceId).toBeNull()
    expect(sale.customerPaymentId).toBeNull()
    const listed = expectOk(
      await f.owner.api.get<{ items: { id: string; status: string; total: string | null; currency: string | null }[] }>(
        `/posSale/organizations/${f.org.id}/pos-sales`
      ),
      200
    )
    const unfinished = listed.items.find((i) => i.id === sale.id)
    expect(unfinished?.status).toBe("PROCESSING")
    // 2 x 2000 minor units. Nothing is posted yet (#1549), so the figure comes from the lines the create
    // priced, not from a document - the cashier reading a PROCESSING row still needs to know the amount.
    expect(unfinished?.total).toBe("4000")
    expect(unfinished?.currency).toBeTruthy()

    // Resume: every request continues at the first step with no document, and what is already posted stays.
    sale = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
    expect(sale.salesOrderId).toBeTruthy()
    const orderId = sale.salesOrderId
    sale = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
    expect(sale.salesOrderId).toBe(orderId)
    expect(sale.salesDeliveryId).toBeTruthy()
    const deliveryId = sale.salesDeliveryId
    sale = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
    expect(sale.salesDeliveryId).toBe(deliveryId)
    expect(sale.salesInvoiceId).toBeTruthy()
    sale = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
    expect(sale.status).toBe("COMPLETED")
    for (const id of [sale.salesOrderId, sale.salesDeliveryId, sale.salesInvoiceId, sale.customerPaymentId]) expect(id).toBeTruthy()

    // Exactly one document of each kind for this organization: nothing was posted twice on the way.
    const count = async (table: typeof salesOrders | typeof salesDeliveries | typeof salesInvoices | typeof customerPayments) =>
      (await db.select().from(table).where(eq(table.orgId, f.org.id))).length
    expect(await count(salesOrders)).toBe(1)
    expect(await count(salesDeliveries)).toBe(1)
    expect(await count(salesInvoices)).toBe(1)
    expect(await count(customerPayments)).toBe(1)

    // One more advance on a finished sale changes nothing and posts nothing.
    const after = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
    expect(after.status).toBe("COMPLETED")
    expect(after.salesInvoiceId).toBe(sale.salesInvoiceId)
    expect(await count(salesInvoices)).toBe(1)

    // The finished sale reads its total from the invoice, and it is the same figure the PROCESSING row
    // showed, so the amount does not change under the cashier when the last step lands.
    const finished = expectOk(
      await f.owner.api.get<{ items: { id: string; status: string; total: string | null }[] }>(
        `/posSale/organizations/${f.org.id}/pos-sales`
      ),
      200
    ).items.find((i) => i.id === sale.id)
    expect(finished?.status).toBe("COMPLETED")
    expect(finished?.total).toBe("4000")
  })

  it("resumes a sale that failed at a step at that step, not from the beginning (#1549)", async () => {
    const f = await fixture()
    const db = (await import("../../db.js")).db
    const body = f.sale()
    let sale = expectOk(await f.owner.api.post<Sale>(f.url, { json: body }), 201)
    sale = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
    sale = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
    expect(sale.salesDeliveryId).toBeTruthy()
    const orderId = sale.salesOrderId
    const deliveryId = sale.salesDeliveryId

    // What an interrupted or failed step leaves behind: FAILED at the invoice, the two earlier documents intact.
    await db
      .update(posSales)
      .set({ status: "FAILED", failedStep: "INVOICE", errorCode: "TRANSIENT", claimedUntil: null })
      .where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, sale.id)))

    const resumed = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
    expect(resumed.salesOrderId).toBe(orderId)
    expect(resumed.salesDeliveryId).toBe(deliveryId)
    expect(resumed.salesInvoiceId).toBeTruthy()
    const done = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
    expect(done.status).toBe("COMPLETED")
    expect((await db.select().from(salesOrders).where(eq(salesOrders.orgId, f.org.id))).length).toBe(1)
    expect((await db.select().from(salesDeliveries).where(eq(salesDeliveries.orgId, f.org.id))).length).toBe(1)
  })
})
