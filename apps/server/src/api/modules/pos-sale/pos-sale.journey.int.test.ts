import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { and, eq } from "drizzle-orm"
import {
  customerPayments,
  itemUnitPrices,
  organizationUserRoles,
  organizationUsers,
  posSales,
  rolePermissions,
  roles,
  salesDeliveries,
  salesInvoices,
  salesOrders,
  unitConversions,
} from "@avuny/db"
import { parsePermissionKey, type PermissionKey, type PosSaleTaxStatus } from "@avuny/contracts"
import { createTestApp, createUser, createUserWithOrganization, expectFailure, expectOk, uniqueId, type TestApp } from "../../test-support/index.js"
import { POS_SALE_REQUIRED_PERMISSIONS } from "./pos-sale.preflight.js"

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


  /** A signed-in cashier whose only grants are the given keys, on a fresh role in this org (#1858). */
  async function cashierWithGrants(orgId: string, keys: readonly PermissionKey[]) {
    const db = (await import("../../db.js")).db
    const user = await createUser(t.app)
    const [member] = await db
      .insert(organizationUsers)
      .values({ orgId, userId: user.id, type: "managed", username: `m${uniqueId()}` })
      .returning()
    const [role] = await db.insert(roles).values({ orgId, name: `Cashier ${uniqueId()}` }).returning()
    if (keys.length) {
      await db.insert(rolePermissions).values(
        keys.map((key) => ({ roleId: role!.id, effect: "allow" as const, ...parsePermissionKey(key) })) as never
      )
    }
    await db.insert(organizationUserRoles).values({ orgId, orgUserId: member!.id, roleId: role!.id })
    return { user, roleId: role!.id }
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

  /**
   * Abandonment at every boundary, not two of them (#1557 review): the sale stops after 1, 2 or 3 posted
   * documents - after the order, after the delivery, after the invoice with the payment still outstanding -
   * and each case has to stay resumable, keep exactly one of every document it already posted, and post only
   * what is missing when the cashier presses again.
   */
  for (const posted of [1, 2, 3] as const) {
    it(`abandons after ${posted} posted document(s) and resumes posting only what is missing (#1557)`, async () => {
      const f = await fixture()
      const db = (await import("../../db.js")).db
      let sale = expectOk(await f.owner.api.post<Sale>(f.url, { json: f.sale() }), 201)
      for (let i = 0; i < posted; i++) {
        sale = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
      }
      expect(sale.status).toBe("PROCESSING")

      const count = async (table: typeof salesOrders | typeof salesDeliveries | typeof salesInvoices | typeof customerPayments) =>
        (await db.select().from(table).where(eq(table.orgId, f.org.id))).length
      const postedDocs = async () => ({
        orders: await count(salesOrders),
        deliveries: await count(salesDeliveries),
        invoices: await count(salesInvoices),
        payments: await count(customerPayments),
      })

      // What was posted before the cashier walked away: one of each step up to the boundary, nothing after it.
      expect(await postedDocs()).toEqual({
        orders: 1,
        deliveries: posted >= 2 ? 1 : 0,
        invoices: posted >= 3 ? 1 : 0,
        payments: 0,
      })
      const before = {
        order: sale.salesOrderId,
        delivery: sale.salesDeliveryId,
        invoice: sale.salesInvoiceId,
      }

      while (sale.status === "PROCESSING") {
        sale = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
      }
      expect(sale.status).toBe("COMPLETED")
      // Every document exists exactly once, and the ones posted before the abandonment are the same rows.
      expect(await postedDocs()).toEqual({ orders: 1, deliveries: 1, invoices: 1, payments: 1 })
      if (before.order) expect(sale.salesOrderId).toBe(before.order)
      if (before.delivery) expect(sale.salesDeliveryId).toBe(before.delivery)
      if (before.invoice) expect(sale.salesInvoiceId).toBe(before.invoice)
    })
  }

  /**
   * The lost response (#1557 review): the server commits a step, the answer never reaches the client, and the
   * client sends the same advance again. Nothing is posted twice - and because each advance runs "the next
   * document", the retry continues at the step after the committed one rather than replaying it, which is what
   * the charge button's "will not be charged twice" rests on.
   */
  it("retries after a step that completed without posting the document again (#1557)", async () => {
    const f = await fixture()
    const db = (await import("../../db.js")).db
    const sale = expectOk(await f.owner.api.post<Sale>(f.url, { json: f.sale() }), 201)

    const committed = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
    expect(committed.salesOrderId).toBeTruthy()
    // The step lease is released when the step ends, so the client's retry is not refused as "in progress".
    const [row] = await db.select().from(posSales).where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, sale.id)))
    expect(row?.claimedUntil).toBeNull()

    const retried = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
    const count = async (table: typeof salesOrders | typeof salesDeliveries) =>
      (await db.select().from(table).where(eq(table.orgId, f.org.id))).length
    expect(await count(salesOrders)).toBe(1)
    expect(retried.salesOrderId).toBe(committed.salesOrderId)
    // The retry moved the sale forward instead of replaying the order: the delivery is the new document.
    expect(retried.salesDeliveryId).toBeTruthy()
    expect(await count(salesDeliveries)).toBe(1)
  })

  /**
   * The lost recording (#1557 review): the document committed and the write that remembers it did not. That is
   * the failure a Worker invocation dying mid-step leaves behind, and it is what used to produce a second
   * document. The step's id is fixed before the create, so the retry adopts the order that exists instead of
   * posting another one.
   */
  it("recovers a step whose recording was lost instead of posting the document twice (#1557)", async () => {
    const f = await fixture()
    const db = (await import("../../db.js")).db
    const created = expectOk(await f.owner.api.post<Sale>(f.url, { json: f.sale() }), 201)
    const posted = expectOk(await f.owner.api.post<Sale>(`${f.url}/${created.id}/advance`, {}), 200)
    expect(posted.salesOrderId).toBeTruthy()
    const orderId = posted.salesOrderId

    // The document is committed; the sale row never learned about it.
    await db
      .update(posSales)
      .set({ salesOrderId: null, status: "PROCESSING", claimedUntil: null })
      .where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, created.id)))

    const resumed = expectOk(await f.owner.api.post<Sale>(`${f.url}/${created.id}/advance`, {}), 200)
    // The same order, adopted through the step's fixed id - not a second one.
    expect(resumed.salesOrderId).toBe(orderId)
    expect((await db.select().from(salesOrders).where(eq(salesOrders.orgId, f.org.id))).length).toBe(1)
  })

  /**
   * Baskets of three, five and twenty lines, so the per-request counts in the DB_TIMING_LOG output say where
   * the subrequest budget actually runs out (#1557 review) and whether the batched reads in #1574 removed the
   * per-line growth (#1573). A quick sale carries one document tax classification, so lines are the only
   * dimension that grows a step. Nothing is asserted about the counts here: the middleware prints them and
   * they are read from the job log, which is how the before-table on #1573 was taken.
   */
  for (const lineCount of [3, 5, 20] as const) {
    it(`completes a ${lineCount}-line sale, so the per-request counts cover a bigger basket (#1557)`, async () => {
      const f = await fixture()
      const lines = Array.from({ length: lineCount }, () => ({
        itemId: f.item.id,
        quantity: "1",
        unitId: f.unit.id,
        locationId: f.location.id,
        unitPrice: "2000",
        taxRateBps: 0,
      }))
      const made = await runSale(f, { idempotencyKey: randomUUID(), paymentMethod: "CASH", lines })
      expect(made.status).toBe("COMPLETED")
    })
  }

  it("cancels a sale mid-flight, reverses what it posted, and nothing posts after it (#1613 review)", async () => {
    const f = await fixture()
    const db = (await import("../../db.js")).db

    // A sale driven one step in: the create only prices and records the sale, and one advance posts the order, so
    // the order exists and the delivery/invoice/payment do not. That is the window the cancel route exists for, and
    // the window a client retry used to keep posting into after a cancel.
    let sale = expectOk(await f.owner.api.post<Sale>(f.url, { json: f.sale() }), 201)
    expect(sale.status).toBe("PROCESSING")
    expect(sale.salesOrderId).toBeNull()
    sale = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
    expect(sale.salesOrderId).toBeTruthy()
    expect(sale.salesDeliveryId).toBeNull()
    expect(sale.salesInvoiceId).toBeNull()

    const cancelled = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/cancel`, {}), 200)
    expect(cancelled.status).toBe("CANCELLED")

    // The documents it posted are reversed, not left standing: the order it created is cancelled.
    const [order] = await db.select().from(salesOrders).where(eq(salesOrders.id, sale.salesOrderId!))
    expect(order?.status).toBe("CANCELLED")

    // The client's next step is refused, and it is refused as a cancelled sale rather than run and completed.
    expectFailure(await f.owner.api.post(`${f.url}/${sale.id}/advance`, {}), 409, "POS_SALE_ALREADY_CANCELLED")
    const [row] = await db.select().from(posSales).where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, sale.id)))
    expect(row?.status).toBe("CANCELLED")
    // Nothing posted into the sale after the cancel, so no invoice and no payment exist for it.
    expect((await db.select().from(salesInvoices).where(eq(salesInvoices.orgId, f.org.id))).length).toBe(0)
    expect((await db.select().from(customerPayments).where(eq(customerPayments.orgId, f.org.id))).length).toBe(0)

    // A second cancel is the same answer as the first: the cashier sees success, not an error.
    const again = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/cancel`, {}), 200)
    expect(again.status).toBe("CANCELLED")
  })

  it("a failed step leaves no lease behind, so the cashier can cancel it at once (#1624 review)", async () => {
    const f = await fixture()
    const db = (await import("../../db.js")).db
    const { createPosSaleStore } = await import("./pos-sale.repository.js")

    // One document posted, then the next step fails the way the engine records it: status FAILED, step and code
    // written, and - the point of this case - no lease left over from the runner that failed.
    let sale = expectOk(await f.owner.api.post<Sale>(f.url, { json: f.sale() }), 201)
    sale = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
    expect(sale.salesOrderId).toBeTruthy()
    const [row] = await db.select().from(posSales).where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, sale.id)))
    const store = createPosSaleStore({
      db,
      partyId: row!.partyId,
      createdBy: row!.createdBy,
      taxStatus: row!.taxStatus as PosSaleTaxStatus,
      resolvedRequest: row!.resolvedRequest!,
    })
    // The failure is written by the runner that holds the lease (#1672), so the test takes the lease first, the way
    // the engine does before it runs a step.
    const token = await store.claim(f.org.id, sale.id)
    expect(token).toBeTruthy()
    await store.markFailed(f.org.id, sale.id, "DELIVERY", "TRANSIENT", token!)
    const [failed] = await db.select().from(posSales).where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, sale.id)))
    expect(failed?.status).toBe("FAILED")
    expect(failed?.claimedUntil).toBeNull()

    // So a cancel takes the sale immediately instead of being told a step is still running for the rest of a
    // lease nobody holds, and the documents it posted are reversed. Without the cleared lease this call answers 409
    // POS_SALE_IN_PROGRESS for the remaining seconds of the failed runner's lease.
    const cancelled = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/cancel`, {}), 200)
    expect(cancelled.status).toBe("CANCELLED")
  })

  it("a late runner cannot write over a cancellation it outlived (#1624 review)", async () => {
    const f = await fixture()
    const db = (await import("../../db.js")).db
    const { createPosSaleStore } = await import("./pos-sale.repository.js")

    // One document posted, then the row's lease put into the past with a direct update, which is the state a step
    // slower than the fifteen-second lease leaves behind. No sleep: the clock is what the test moves.
    let sale = expectOk(await f.owner.api.post<Sale>(f.url, { json: f.sale() }), 201)
    sale = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/advance`, {}), 200)
    expect(sale.salesOrderId).toBeTruthy()
    const [row] = await db.select().from(posSales).where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, sale.id)))
    const store = createPosSaleStore({
      db,
      partyId: row!.partyId,
      createdBy: row!.createdBy,
      taxStatus: row!.taxStatus as PosSaleTaxStatus,
      resolvedRequest: row!.resolvedRequest!,
    })
    // The runner that posted the order holds the lease, and its lease then runs out under it.
    const lateToken = await store.claim(f.org.id, sale.id)
    expect(lateToken).toBeTruthy()
    await db
      .update(posSales)
      .set({ claimedUntil: new Date(Date.now() - 60_000) })
      .where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, sale.id)))

    const cancelled = expectOk(await f.owner.api.post<Sale>(`${f.url}/${sale.id}/cancel`, {}), 200)
    expect(cancelled.status).toBe("CANCELLED")

    // The runner that outlived its lease now finishes its step. Every write it makes must be refused, so the row
    // keeps CANCELLED instead of becoming FAILED (which a retry would then claim and post documents on) or
    // COMPLETED (which would show a sale the documents of which are reversed).
    expect(await store.recordStep(f.org.id, sale.id, "INVOICE", randomUUID(), lateToken!)).toBe(false)
    expect(await store.markFailed(f.org.id, sale.id, "INVOICE", "TRANSIENT", lateToken!)).toBe(false)
    expect(await store.markCompleted(f.org.id, sale.id, lateToken!)).toBe(false)
    const [after] = await db.select().from(posSales).where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, sale.id)))
    expect(after?.status).toBe("CANCELLED")
    expect(after?.salesInvoiceId).toBeNull()
  })

  it("a runner whose lease expired cannot clear the lease a cancel took mid-reversal (#1672)", async () => {
    const f = await fixture()
    const db = (await import("../../db.js")).db
    const { createPosSaleStore } = await import("./pos-sale.repository.js")

    // A sale with nothing posted yet: the lease is the whole subject of this case, so no document is left behind
    // by it. No sleep anywhere - the clock is what the test moves.
    const sale = expectOk(await f.owner.api.post<Sale>(f.url, { json: f.sale() }), 201)
    const [row] = await db.select().from(posSales).where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, sale.id)))
    const store = createPosSaleStore({
      db,
      partyId: row!.partyId,
      createdBy: row!.createdBy,
      taxStatus: row!.taxStatus as PosSaleTaxStatus,
      resolvedRequest: row!.resolvedRequest!,
    })

    // A step request takes the lease and then runs past it: responses of 3.8 to 13.6 seconds were measured on this
    // Worker on 2026-12-16, so a step slower than the fifteen-second lease is ordinary under load, not exotic.
    const lateToken = await store.claim(f.org.id, sale.id)
    expect(lateToken).toBeTruthy()
    await db
      .update(posSales)
      .set({ claimedUntil: new Date(Date.now() - 60_000) })
      .where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, sale.id)))

    // A cancel takes the now-free lease and begins reversing. This is the lease it holds while the reversal runs.
    const cancelToken = await store.claimLease(f.org.id, sale.id)
    expect(cancelToken).toBeTruthy()
    expect(cancelToken).not.toBe(lateToken)

    // The first runner finishes its step and releases - on the ordinary path, because one request runs one step.
    // Before #1672 this cleared whatever lease was on the row, the cancel's, and the next advance then posted a
    // document the reversal had already passed.
    await store.release(f.org.id, sale.id, lateToken!)
    const [held] = await db.select().from(posSales).where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, sale.id)))
    expect(held?.claimedUntil).not.toBeNull()
    expect(held?.claimToken).toBe(cancelToken)

    // So a second request cannot claim underneath the reversal, and the expired runner cannot record a step it
    // posted after the reversal read the row.
    expect(await store.claim(f.org.id, sale.id)).toBeNull()
    expect(await store.recordStep(f.org.id, sale.id, "ORDER", randomUUID(), lateToken!)).toBe(false)

    // The cancel still holds the lease, so its status write is the one that lands, and the row ends clean: nothing
    // recorded, no lease, no token.
    expect(await store.markCancelled(f.org.id, sale.id, cancelToken!)).toBe(true)
    const [after] = await db.select().from(posSales).where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, sale.id)))
    expect(after?.status).toBe("CANCELLED")
    expect(after?.claimedUntil).toBeNull()
    expect(after?.claimToken).toBeNull()
    expect(after?.salesOrderId).toBeNull()
  })

  it("keeps the status another writer set when a cancel loses the race (#1613 review)", async () => {
    const f = await fixture()
    const db = (await import("../../db.js")).db
    const { createPosSaleStore } = await import("./pos-sale.repository.js")

    // A sale that completed after the cancel read its status. The guarded writes are what stop the cancel from
    // overwriting COMPLETED: both refuse, and the row keeps the status the other writer set.
    const sale = await runSale(f, f.sale())
    expect(sale.status).toBe("COMPLETED")
    const [row] = await db.select().from(posSales).where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, sale.id)))
    const store = createPosSaleStore({
      db,
      partyId: row!.partyId,
      createdBy: row!.createdBy,
      taxStatus: row!.taxStatus as PosSaleTaxStatus,
      resolvedRequest: row!.resolvedRequest!,
    })
    expect(await store.claimLease(f.org.id, sale.id)).toBeNull()
    expect(await store.markCancelled(f.org.id, sale.id, randomUUID())).toBe(false)
    const [after] = await db.select().from(posSales).where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, sale.id)))
    expect(after?.status).toBe("COMPLETED")
  })

  it("refuses a cashier missing confirm:sales-order up front, writing no order and no sale (#1858)", async () => {
    const f = await fixture()
    const db = (await import("../../db.js")).db
    // Every selling-path grant except the one the QA role in #1858 lacked.
    const cashier = await cashierWithGrants(
      f.org.id,
      POS_SALE_REQUIRED_PERMISSIONS.filter((key) => key !== "confirm:sales-order")
    )
    const res = await cashier.user.api.post(f.url, { json: f.sale() })
    expectFailure(res, 403, "ROLE_PERMISSION_DENIED")
    // The message names the missing grant in the shape the register reads (#1888).
    expect((res.body as { message?: string }).message).toContain("(missing confirm:sales-order)")
    // Refused before anything was written: no order document, and not even the sale row.
    expect(await db.select().from(salesOrders).where(eq(salesOrders.orgId, f.org.id))).toEqual([])
    expect(await db.select().from(posSales).where(eq(posSales.orgId, f.org.id))).toEqual([])
  })

  it("refuses advance when a grant is revoked between create and advance, writing no document (#1858)", async () => {
    const f = await fixture()
    const db = (await import("../../db.js")).db
    const cashier = await cashierWithGrants(f.org.id, POS_SALE_REQUIRED_PERMISSIONS)
    const created = expectOk(await cashier.user.api.post<Sale>(f.url, { json: f.sale() }), 201)
    expect(created.status).toBe("PROCESSING")
    expect(created.salesOrderId).toBeNull()
    // The admin takes the confirm grant away while the sale is in flight.
    const { action, resource } = parsePermissionKey("confirm:sales-order")
    await db
      .delete(rolePermissions)
      .where(and(eq(rolePermissions.roleId, cashier.roleId), eq(rolePermissions.action, action), eq(rolePermissions.resource, resource)))
    const res = await cashier.user.api.post(`${f.url}/${created.id}/advance`, {})
    expectFailure(res, 403, "ROLE_PERMISSION_DENIED")
    expect((res.body as { message?: string }).message).toContain("(missing confirm:sales-order)")
    // The step never ran: no order document exists and the sale still waits at its first step.
    expect(await db.select().from(salesOrders).where(eq(salesOrders.orgId, f.org.id))).toEqual([])
    const [row] = await db.select().from(posSales).where(and(eq(posSales.orgId, f.org.id), eq(posSales.id, created.id)))
    expect(row?.status).toBe("PROCESSING")
    expect(row?.salesOrderId).toBeNull()
  })

})
