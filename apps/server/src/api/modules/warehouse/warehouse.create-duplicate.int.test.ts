import { beforeAll, describe, expect, it } from "vitest"
import { eq } from "drizzle-orm"
import { warehouses } from "@avuny/db"
import { WarehouseErrorCode as Code } from "@avuny/contracts"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * The duplicate-key paths of the warehouse write routes, on a real database (#1472).
 *
 * The existing coverage stops at a repository mock that returns `code_taken`, so nothing proved the
 * driver's unique violation reaches that branch and becomes a named conflict. The report on #1472 saw
 * a bare `500 SERVER_ERROR` for a duplicate code while unit, item and category named the field, so
 * these cases post real duplicates through the route and assert the envelope a caller actually gets.
 */
describe("warehouse duplicate keys (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
  })

  const warehousesOf = async (orgId: string) =>
    db
      .select({ id: warehouses.id, code: warehouses.code, name: warehouses.name })
      .from(warehouses)
      .where(eq(warehouses.orgId, orgId))

  it("names the conflict when the code is already taken", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/warehouse/organizations/${org.id}/warehouses`

    expectOk(
      await owner.api.post(base, { json: { code: "QAW1", name: "QA Warehouse One", type: "physical" } }),
      201
    )

    expectFailure(
      await owner.api.post(base, { json: { code: "QAW1", name: "QA Warehouse Two", type: "physical" } }),
      409,
      Code.WAREHOUSE_CODE_TAKEN
    )

    // The refused create wrote nothing: one row carries the code and it is the first one. Every
    // organization also carries the system warehouses (TRANSIT, VIRTUAL, WH), so the assertion is on
    // the code under test rather than on the whole list.
    const rows = await warehousesOf(org.id)
    expect(rows.filter((r) => r.code === "QAW1")).toHaveLength(1)
    expect(rows.some((r) => r.code === "QAW1" && r.name === "QA Warehouse Two")).toBe(false)
  })

  it("treats a case variant as the same code, because the index is on lower(code)", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/warehouse/organizations/${org.id}/warehouses`

    expectOk(
      await owner.api.post(base, { json: { code: "QAW2", name: "QA Warehouse One", type: "physical" } }),
      201
    )

    expectFailure(
      await owner.api.post(base, { json: { code: "qaw2", name: "QA Warehouse Two", type: "physical" } }),
      409,
      Code.WAREHOUSE_CODE_TAKEN
    )

    const rows = await warehousesOf(org.id)
    expect(rows.filter((r) => r.code.toUpperCase() === "QAW2")).toHaveLength(1)
  })

  it("names the conflict when an update moves a warehouse onto a taken code", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    const base = `/warehouse/organizations/${org.id}/warehouses`

    expectOk(await owner.api.post(base, { json: { code: "QAW3", name: "First", type: "physical" } }), 201)
    const second = expectOk<{ id: string }>(
      await owner.api.post(base, { json: { code: "QAW4", name: "Second", type: "physical" } }),
      201
    )

    expectFailure(
      await owner.api.patch(`${base}/${second.id}`, { json: { code: "QAW3" } }),
      409,
      Code.WAREHOUSE_CODE_TAKEN
    )

    // The refused update left the row on its own code.
    const rows = await warehousesOf(org.id)
    expect(rows.find((r) => r.id === second.id)?.code).toBe("QAW4")
  })
})
