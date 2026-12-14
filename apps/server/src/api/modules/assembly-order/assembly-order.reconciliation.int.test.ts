import { beforeAll, describe, expect, it } from "vitest"
import { ASSEMBLY_RECONCILIATION_INVARIANT_IDS } from "@avuny/contracts/assembly-order"
import { createTestApp, createUserWithOrganization, expectFailure, expectOk, type TestApp } from "../../test-support/index.js"

/**
 * The read only reconciliation route (SPEC section 10, AC15). The invariants themselves are asserted
 * against real posted and reversed orders by assertAssemblyReconciled in the post and reverse suites.
 */
describe("assembly-order reconciliation route (integration)", { timeout: 120_000 }, () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  it("rejects unauthenticated requests", async () => {
    expectFailure(
      await t.anonymous.get(
        "/assemblyOrder/organizations/00000000-0000-0000-0000-000000000000/assembly-orders/reconciliation"
      ),
      401
    )
  })

  it("passes on a fresh organization and returns every invariant", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const res = expectOk(
      await owner.api.get<any>(`/assemblyOrder/organizations/${org.id}/assembly-orders/reconciliation`),
      200
    )
    expect(res.ok).toBe(true)
    expect(res.invariants.map((i: any) => i.id)).toEqual([...ASSEMBLY_RECONCILIATION_INVARIANT_IDS])
    expect(res.invariants.every((i: any) => i.status === "pass" && i.offenderCount === 0)).toBe(true)
    expect(typeof res.checkedAt).toBe("string")
  })
})
