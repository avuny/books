import { beforeAll, describe, expect, it } from "vitest"
import { randomUUID } from "node:crypto"
import { createTestApp, createUserWithOrganization, expectFailure, type TestApp } from "../../test-support/index.js"

/**
 * Scope: authentication, tenancy, validation and the early rejection of an unknown stock location.
 * The full journey (order, delivery, invoice, payment, reversal) needs a seeded catalog with stock and is the QS-5
 * staging measurement; it is tracked in docs/modules/sales-quick-sale/PROGRESS.md.
 */
describe("pos-sale routes (integration)", () => {
  let t: TestApp
  const nil = "00000000-0000-0000-0000-000000000000"
  const line = () => ({ itemId: randomUUID(), quantity: "1", unitId: randomUUID(), locationId: randomUUID(), unitPrice: "1000" })
  const sale = () => ({ idempotencyKey: randomUUID(), lines: [line()], paymentMethod: "CASH" })

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("rejects unauthenticated requests", async () => {
    expectFailure(await t.anonymous.post(`/posSale/organizations/${nil}/pos-sales`, { json: sale() }), 401)
  })

  it("validates the body with 422", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const url = `/posSale/organizations/${org.id}/pos-sales`
    expectFailure(await owner.api.post(url, { json: {} }), 422)
    expectFailure(await owner.api.post(url, { json: { ...sale(), lines: [] } }), 422)
    expectFailure(await owner.api.post(url, { json: { ...sale(), paymentMethod: "CHEQUE" } }), 422)
    expectFailure(await owner.api.post(url, { json: { ...sale(), idempotencyKey: "x" } }), 422)
  })

  it("rejects an unknown stock location before anything is created", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    expectFailure(await owner.api.post(`/posSale/organizations/${org.id}/pos-sales`, { json: sale() }), 422, "SALES_ORDER_LOCATION_NOT_FOUND")
  })

  it("does not let another organization's user sell", async () => {
    const a = await createUserWithOrganization(t.app)
    const b = await createUserWithOrganization(t.app)
    const res = await b.owner.api.post(`/posSale/organizations/${a.org.id}/pos-sales`, { json: sale() })
    expect([403, 404]).toContain(res.status)
    expect(res.body?.success).toBe(false)
  })

  it("lists the sales history and rejects reads without authentication", async () => {
    expectFailure(await t.anonymous.get(`/posSale/organizations/${nil}/pos-sales`), 401)
    const { owner, org } = await createUserWithOrganization(t.app)
    const res = await owner.api.get<any>(`/posSale/organizations/${org.id}/pos-sales`)
    expect(res.status).toBe(200)
    expect((res.body as { data?: { items?: unknown[] } } | undefined)?.data?.items).toEqual([])
  })

  it("rejects an advance without authentication and 404s for an unknown sale (#1549)", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    expectFailure(await t.anonymous.post(`/posSale/organizations/${org.id}/pos-sales/${nil}/advance`, {}), 401)
    expectFailure(await owner.api.post(`/posSale/organizations/${org.id}/pos-sales/${nil}/advance`, {}), 404, "POS_SALE_NOT_FOUND")
  })

  it("returns 404 for a receipt of an unknown sale", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    expectFailure(await owner.api.get(`/posSale/organizations/${org.id}/pos-sales/${nil}/receipt`), 404, "POS_SALE_NOT_FOUND")
  })
})
