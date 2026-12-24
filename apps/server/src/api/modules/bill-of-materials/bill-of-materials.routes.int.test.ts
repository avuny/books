import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { units, warehouseLocations } from "@avuny/db"
import { BillOfMaterialsErrorCode as Code } from "@avuny/contracts/bill-of-materials"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * Bill of materials routes on a real database: auth, validation, CRUD, the default switch,
 * code conflicts, tenant isolation, estimate and availability, and the item-deactivation guard.
 */
describe("bill-of-materials routes (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
  })

  it("rejects unauthenticated requests", async () => {
    const base = "/billOfMaterials/organizations/00000000-0000-0000-0000-000000000000/boms"
    expectFailure(await t.anonymous.get(base), 401)
    expectFailure(await t.anonymous.post(base, { json: {} }), 401)
  })

  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db.transaction((tx) => seedDefaults(tx, org.id))
    const [bin] = await db
      .select({ id: warehouseLocations.id, warehouseId: warehouseLocations.warehouseId })
      .from(warehouseLocations)
      .where(and(eq(warehouseLocations.orgId, org.id), eq(warehouseLocations.isStockable, true), isNull(warehouseLocations.systemRole)))
      .limit(1)
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, { json: { name: "Components" } }),
      201
    )
    const makeItem = async (name: string, extra: Record<string, unknown> = {}) =>
      expectOk(
        await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
          json: {
            name,
            categoryId: category.id,
            baseUnitId: unit!.id,
            canAssembled: false,
            isReturnable: false,
            isInventoryTracked: true,
            isExpiryTracked: false,
            inventoryValuationMethod: "fifo",
            allowNegativeStock: false,
            ...extra,
          },
        }),
        201
      )
    // A: 10 base units in stock at 110.00 per unit (opening stock cost is entered in major units, #2094)
    const itemA = await makeItem("Component A", { openingStock: { lines: [{ locationId: bin!.id, quantity: "10", cost: "110" }] } })
    // B: no stock, cost price 10 major per base unit
    const itemB = await makeItem("Component B", { costPrice: "10" })
    // OUT and A2 can be assembled
    const out = await makeItem("Assembled OUT", { canAssembled: true })
    const a2 = await makeItem("Assembled A2", { canAssembled: true })
    // Cost types seed lazily on first use; reuse the first active seeded one (creating "Labor" would 409).
    const labor = expectOk(
      await owner.api.get<{ items: { id: string; isActive: boolean }[] }>(`/assemblyCostType/organizations/${org.id}/assembly-cost-types`),
      200
    ).items.filter((c) => c.isActive)[0]!
    const base = `/billOfMaterials/organizations/${org.id}/boms`
    const bomBody = {
      code: "BOM-1",
      name: "OUT recipe",
      outputItemId: out.id,
      outputUnitId: unit!.id,
      outputQty: "1",
      lines: [
        { itemId: itemA.id, unitId: unit!.id, quantity: "3", scrapPercent: "0" },
        { itemId: itemB.id, unitId: unit!.id, quantity: "1", scrapPercent: "10" },
      ],
      costLines: [{ costTypeId: labor.id, amountMinor: "1500", scalesWithQty: true }],
    }
    return { owner, org, bin: bin!, unit: unit!, itemA, itemB, out, a2, labor, base, bomBody }
  }

  it("validates the body with 422", async () => {
    const { owner, base, bomBody } = await arrange()
    expectFailure(await owner.api.post(base, { json: { ...bomBody, lines: [] } }), 422)
    expectFailure(
      await owner.api.post(base, { json: { ...bomBody, lines: [{ itemId: bomBody.lines[0]!.itemId, unitId: "x", quantity: "-1", scrapPercent: "0" }] } }),
      422
    )
    expectFailure(
      await owner.api.post(base, { json: { ...bomBody, lines: [{ itemId: "not-a-uuid", unitId: "x", quantity: "1", scrapPercent: "0" }] } }),
      422
    )
  })

  it("creates, reads, updates, defaults, estimates, checks availability and deletes", async () => {
    const { owner, org, base, bomBody, out, itemA, itemB, bin } = await arrange()

    const created = expectOk(await owner.api.post<any>(base, { json: bomBody }), 201)
    expect(created.code).toBe("BOM-1")
    expect(created.isDefault).toBe(true) // first BOM of the item becomes the default
    expect(created.lines).toHaveLength(2)
    expect(created.costLines).toHaveLength(1)

    const fetched = expectOk(await owner.api.get<any>(`${base}/${created.id}`), 200)
    expect(fetched.lines.map((l: any) => l.itemId).sort()).toEqual([itemA.id, itemB.id].sort())

    // duplicate code, case-insensitive
    expectFailure(await owner.api.post(base, { json: { ...bomBody, code: "bom-1" } }), 409, Code.BOM_CODE_TAKEN)

    // estimate: A 3 x 110.00 (last layer) = 33000 minor; B 1 x 1.1 x 1000 minor (cost price) = 1100; costs 1500
    const est = expectOk(await owner.api.get<any>(`${base}/${created.id}/estimate`), 200)
    expect(est.isEstimate).toBe(true)
    // 3 x 110.00 = 33000 minor from A's opening layer, plus B's 1 x 10.00 with 10% scrap = 1100. The old
    // 1430 was the same sum with A's layer 100x small (#2094).
    expect(est.componentsTotalMinor).toBe("34100")
    expect(est.costsTotalMinor).toBe("1500")
    expect(est.totalMinor).toBe("35600")
    const lineA = est.lines.find((l: any) => l.itemId === itemA.id)
    expect(lineA.costSource).toBe("last_layer")
    const lineB = est.lines.find((l: any) => l.itemId === itemB.id)
    expect(lineB.costSource).toBe("item_cost_price")
    expect(lineB.consumedQty).toBe("1.1")

    // scaled estimate keeps the per-output cost
    const scaled = expectOk(await owner.api.get<any>(`${base}/${created.id}/estimate?qty=10`), 200)
    expect(scaled.totalMinor).toBe("356000")
    expect(scaled.perOutputUnitMinor).toBe("35600")

    // availability: A has 10 (3 per unit -> 3), B has 0 -> nothing buildable, B is limiting
    const av = expectOk(await owner.api.get<any>(`${base}/${created.id}/availability?warehouseId=${bin.warehouseId}`), 200)
    expect(av.maxBuildableQty).toBe("0")
    expect(av.limitingItemId).toBe(itemB.id)

    // second BOM is not default; switching is atomic
    const second = expectOk(
      await owner.api.post<any>(base, { json: { ...bomBody, code: "BOM-2", lines: [bomBody.lines[0]] } }),
      201
    )
    expect(second.isDefault).toBe(false)
    const switched = expectOk(await owner.api.post<any>(`${base}/${second.id}/set-default`), 200)
    expect(switched.isDefault).toBe(true)
    const firstAfter = expectOk(await owner.api.get<any>(`${base}/${created.id}`), 200)
    expect(firstAfter.isDefault).toBe(false)

    // code conflict on update
    expectFailure(await owner.api.patch(`${base}/${second.id}`, { json: { code: "BOM-1" } }), 409, Code.BOM_CODE_TAKEN)

    // deactivate clears the default; activate restores it
    const deactivated = expectOk(await owner.api.post<any>(`${base}/${second.id}/deactivate`), 200)
    expect(deactivated.isActive).toBe(false)
    expect(deactivated.isDefault).toBe(false)
    const activated = expectOk(await owner.api.post<any>(`${base}/${second.id}/activate`), 200)
    expect(activated.isActive).toBe(true)
    expect(activated.isDefault).toBe(true)

    // item endpoints: BOMs for an output item and where a component is used
    const forItem = expectOk(await owner.api.get<any>(`/billOfMaterials/organizations/${org.id}/items/${out.id}/boms`), 200)
    expect(forItem.items.length).toBe(2)
    const usedIn = expectOk(await owner.api.get<any>(`/billOfMaterials/organizations/${org.id}/items/${itemA.id}/used-in`), 200)
    expect(usedIn.items.length).toBe(2)

    // delete works when nothing references the BOM
    expectOk(await owner.api.delete<{ id: string }>(`${base}/${second.id}`), 200)
    expectFailure(await owner.api.get(`${base}/${second.id}`), 404, Code.BOM_NOT_FOUND)
  })

  it("rejects a cycle through active BOMs", async () => {
    const { owner, base, unit, out, a2, itemB } = await arrange()
    // BOM1: OUT is assembled from A2
    expectOk(
      await owner.api.post<any>(base, {
        json: {
          code: "BOM-OUT",
          name: "OUT from A2",
          outputItemId: out.id,
          outputUnitId: unit.id,
          outputQty: "1",
          lines: [{ itemId: a2.id, unitId: unit.id, quantity: "1", scrapPercent: "0" }],
        },
      }),
      201
    )
    // BOM2: A2 from OUT closes the cycle
    expectFailure(
      await owner.api.post(base, {
        json: {
          code: "BOM-A2",
          name: "A2 from OUT",
          outputItemId: a2.id,
          outputUnitId: unit.id,
          outputQty: "1",
          lines: [{ itemId: out.id, unitId: unit.id, quantity: "1", scrapPercent: "0" }],
        },
      }),
      422,
      Code.BOM_CYCLE
    )
    // A2 from B is fine
    expectOk(
      await owner.api.post<any>(base, {
        json: {
          code: "BOM-A2-OK",
          name: "A2 from B",
          outputItemId: a2.id,
          outputUnitId: unit.id,
          outputQty: "1",
          lines: [{ itemId: itemB.id, unitId: unit.id, quantity: "2", scrapPercent: "0" }],
        },
      }),
      201
    )
  })

  it("blocks deactivating an item while an active BOM uses it (R12)", async () => {
    const { owner, org, base, bomBody, itemA } = await arrange()
    expectOk(await owner.api.post<any>(base, { json: bomBody }), 201)
    expectFailure(
      await owner.api.patch(`/item/organizations/${org.id}/items/${itemA.id}`, { json: { isActive: false } }),
      409,
      Code.ITEM_HAS_ACTIVE_BOM
    )
  })

  it("does not leak BOMs across organizations", async () => {
    const a = await arrange()
    const b = await createUserWithOrganization(t.app)
    const created = expectOk(await a.owner.api.post<any>(a.base, { json: a.bomBody }), 201)
    const otherBase = `/billOfMaterials/organizations/${b.org.id}/boms`
    expectFailure(await b.owner.api.get(`${otherBase}/${created.id}`), 404, Code.BOM_NOT_FOUND)
    expectFailure(await b.owner.api.patch(`${otherBase}/${created.id}`, { json: { name: "Hijack" } }), 404, Code.BOM_NOT_FOUND)
    const list = expectOk(await b.owner.api.get<any>(otherBase), 200)
    expect(list.items.every((i: any) => i.id !== created.id)).toBe(true)
  })
})
