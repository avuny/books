import { beforeAll, describe, expect, it } from "vitest"
import { createTestApp, createUserWithOrganization, expectFailure, expectOk, type TestApp } from "../../test-support/index.js"

/**
 * The read only report routes (SPEC section 10 items 1 to 3): auth, the empty shape on a fresh organization and
 * the not-found path. The numbers themselves are covered by the unit spec against a fake repository.
 */
describe("assembly-order reports routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("rejects unauthenticated requests", async () => {
    const base = "/assemblyOrder/organizations/00000000-0000-0000-0000-000000000000/assembly-orders"
    expectFailure(await t.anonymous.get(`${base}/reports/orders-summary`), 401)
    expectFailure(await t.anonymous.get(`${base}/reports/component-usage`), 401)
    expectFailure(await t.anonymous.get(`${base}/11111111-1111-4111-8111-111111111111/cost-breakdown`), 401)
  })

  it("returns an empty orders summary on a fresh organization", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const res = expectOk(
      await owner.api.get<any>(`/assemblyOrder/organizations/${org.id}/assembly-orders/reports/orders-summary`),
      200
    )
    expect(res.rows).toEqual([])
    expect(res.totalOrders).toBe(0)
    expect(res.totalCostMinor).toBe("0")
  })

  it("returns an empty component usage on a fresh organization", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const res = expectOk(
      await owner.api.get<any>(`/assemblyOrder/organizations/${org.id}/assembly-orders/reports/component-usage`),
      200
    )
    expect(res.rows).toEqual([])
    expect(res.total).toBe(0)
  })

  it("returns an empty absorption report on a fresh organization", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    // Runs the real SQL, including the per cost type query with its group by: the fake repository in
    // the unit spec cannot catch a statement Postgres refuses.
    const res = expectOk(
      await owner.api.get<any>(`/assemblyOrder/organizations/${org.id}/assembly-orders/reports/absorption`),
      200
    )
    // A fresh organization now comes out of creation with its chart of accounts and default
    // mappings (#1552), so the absorbed account is mapped rather than missing. Nothing has moved
    // yet, so the two sides of the check agree at zero.
    expect(res.absorbedAccount).not.toBeNull()
    expect(res.absorbedMinor).toBe("0")
    expect(res.actualMinor).toBe("0")
    // Nothing to report is complete: an organization with no cost types must not read as incomplete.
    expect(res.actualComplete).toBe(true)
    expect(res.accounts).toEqual([])
    expect(res.incomplete).toEqual([])
    expect(res.accountCheck).toBe("MATCH")
    expect(res.variance).toBe("NONE")
  })

  it("returns not found for a cost breakdown of an order that does not exist", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    expectFailure(
      await owner.api.get(
        `/assemblyOrder/organizations/${org.id}/assembly-orders/11111111-1111-4111-8111-111111111111/cost-breakdown`
      ),
      404
    )
  })
})
