import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull, ne, or } from "drizzle-orm"
import { itemUnitPrices, unitConversions, units } from "@avuny/db"
import type { ItemDto, ItemSaleOption } from "@avuny/contracts"
import { createTestApp, createUserWithOrganization, expectOk, type TestApp } from "../../test-support/index.js"

/** POS omni field: exact lookup by barcode or SKU, and the richer sale picker. */
describe("item lookup and sale options (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let unitId: string

  beforeAll(async () => {
    t = await createTestApp()
    const db = (await import("../../db.js")).db
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    unitId = unit!.id
  })

  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const create = (extra: Record<string, unknown>) =>
      owner.api.post<ItemDto>(`/item/organizations/${org.id}/items`, {
        json: { name: "Item", categoryId: category.id, baseUnitId: unitId, ...extra },
      })
    const lookup = async (code: string) =>
      expectOk(
        await owner.api.get<ItemSaleOption | null>(
          `/item/organizations/${org.id}/items/lookup?code=${encodeURIComponent(code)}`
        ),
        200
      )
    return { owner, org, category, create, lookup }
  }

  it("finds an item by its barcode, keeping leading zeros", async () => {
    const { create, lookup } = await arrange()
    const made = expectOk(await create({ name: "Royal Cement", barcode: "0012345", sellingPrice: "12.500000" }), 201)
    const found = await lookup("0012345")
    expect(found).toMatchObject({ id: made.id, name: "Royal Cement", barcode: "0012345", sellingPrice: "12.500000" })
    expect(found?.units[0]).toMatchObject({ isBase: true, factor: "1" })
    expect(await lookup("12345")).toBeNull()
  })

  it("finds an item by SKU, ignoring case", async () => {
    const { create, lookup } = await arrange()
    const made = expectOk(await create({ name: "Sand", sku: "SND-1" }), 201)
    expect(await lookup("snd-1")).toMatchObject({ id: made.id })
  })

  it("a barcode hit wins over a SKU hit for the same code", async () => {
    const { create, lookup } = await arrange()
    expectOk(await create({ name: "A by SKU", sku: "777" }), 201)
    const byBarcode = expectOk(await create({ name: "B by barcode", barcode: "777" }), 201)
    expect(await lookup("777")).toMatchObject({ id: byBarcode.id })
  })

  it("a miss returns null, and an inactive item is not found", async () => {
    const { owner, org, create, lookup } = await arrange()
    expect(await lookup("nothing")).toBeNull()
    const made = expectOk(await create({ name: "Old", barcode: "999" }), 201)
    expectOk(await owner.api.patch(`/item/organizations/${org.id}/items/${made.id}`, { json: { isActive: false } }), 200)
    expect(await lookup("999")).toBeNull()
  })

  it("the sale picker returns SKU, price, stock and units", async () => {
    const { owner, org, create } = await arrange()
    expectOk(await create({ name: "Royal Cement", sku: "CEM-50", sellingPrice: "90" }), 201)
    const res = expectOk(
      await owner.api.get<{ items: ItemSaleOption[] }>(`/item/organizations/${org.id}/item-sale-options?search=cem`),
      200
    )
    expect(res.items).toHaveLength(1)
    expect(res.items[0]).toMatchObject({ name: "Royal Cement", sku: "CEM-50", sellingPrice: "90.000000", stockOnHand: "0" })
    expect(res.items[0]!.units.length).toBeGreaterThanOrEqual(1)
  })

  it("a single-unit item sells in its global units, marked global with base price x factor; a collection item ignores the rule (#570)", async () => {
    const { owner, org, category, create } = await arrange()
    const db = (await import("../../db.js")).db
    const [other] = await db
      .select({ id: units.id })
      .from(units)
      .where(and(isNull(units.orgId), ne(units.id, unitId)))
      .limit(1)
    // A new organization may already carry a default rule between two system units.
    await db
      .delete(unitConversions)
      .where(
        and(
          eq(unitConversions.orgId, org.id),
          or(
            and(eq(unitConversions.fromUnitId, unitId), eq(unitConversions.toUnitId, other!.id)),
            and(eq(unitConversions.fromUnitId, other!.id), eq(unitConversions.toUnitId, unitId))
          )
        )
      )
    // 1 of the other unit = 12 base units, so its price default is 10 x 12.
    await db.insert(unitConversions).values({ orgId: org.id, fromUnitId: other!.id, toUnitId: unitId, factor: "12" })
    const single = expectOk(await create({ name: "Global widget", sellingPrice: "10" }), 201)
    const collection = expectOk(
      await owner.api.post<{ id: string }>(`/unitCollection/organizations/${org.id}/unit-collections`, {
        json: { baseUnitId: unitId, name: "Pack", units: [{ unitId: other!.id, conversionFactor: "24" }] },
      }),
      201
    )
    const collected = expectOk(
      await owner.api.post<ItemDto>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Collected widget",
          categoryId: category.id,
          unitCollectionId: collection.id,
          sellingPrice: "10",
          unitPrices: [{ unitId: other!.id, sellingPrice: "240" }],
        },
      }),
      201
    )
    const res = expectOk(
      await owner.api.get<{ items: ItemSaleOption[] }>(`/item/organizations/${org.id}/item-sale-options?search=widget`),
      200
    )
    const singleOpt = res.items.find((i) => i.id === single.id)!
    expect(singleOpt.units.map((u) => [u.unitId, u.factor, u.source])).toEqual([
      [unitId, "1", "base"],
      [other!.id, "12", "global"],
    ])
    expect(singleOpt.units[1]!.sellingPrice).toBe("120")
    const collectedOpt = res.items.find((i) => i.id === collected.id)!
    expect(collectedOpt.units.map((u) => [u.unitId, u.factor, u.source, u.sellingPrice])).toEqual([
      [unitId, "1", "base", null],
      [other!.id, "24", "collection", "240"],
    ])
  })

  it("an item priced only in the per-unit table keeps its price in the sale picker (bug #995)", async () => {
    const { owner, org, category } = await arrange()
    const db = (await import("../../db.js")).db
    const [other] = await db
      .select({ id: units.id })
      .from(units)
      .where(and(isNull(units.orgId), ne(units.id, unitId)))
      .limit(1)
    const collection = expectOk(
      await owner.api.post<{ id: string }>(`/unitCollection/organizations/${org.id}/unit-collections`, {
        json: { baseUnitId: unitId, name: "Pack", units: [{ unitId: other!.id, conversionFactor: "24" }] },
      }),
      201
    )
    const made = expectOk(
      await owner.api.post<ItemDto>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Steel bar",
          categoryId: category.id,
          unitCollectionId: collection.id,
          unitPrices: [{ unitId: other!.id, sellingPrice: "2.88" }],
        },
      }),
      201
    )
    // QA's shape: the base price sits in a base row of item_unit_prices while items.selling_price
    // stays NULL. The write API rejects base rows, so the test plants one directly.
    await db.insert(itemUnitPrices).values({ orgId: org.id, itemId: made.id, unitId, sellingPrice: "0.12" })
    const res = expectOk(
      await owner.api.get<{ items: ItemSaleOption[] }>(`/item/organizations/${org.id}/item-sale-options?search=steel`),
      200
    )
    const opt = res.items.find((i) => i.id === made.id)!
    expect(opt.sellingPrice).toBe("0.12")
    expect(opt.units[0]).toMatchObject({ isBase: true, sellingPrice: "0.12" })
    expect(opt.units[1]).toMatchObject({ isBase: false, sellingPrice: "2.88" })
  })

  it("the item column wins when both it and a stored base row carry a price (bug #995)", async () => {
    const { owner, org, create } = await arrange()
    const db = (await import("../../db.js")).db
    const made = expectOk(await create({ name: "Dual price", sellingPrice: "5" }), 201)
    await db.insert(itemUnitPrices).values({ orgId: org.id, itemId: made.id, unitId, sellingPrice: "0.12" })
    const res = expectOk(
      await owner.api.get<{ items: ItemSaleOption[] }>(`/item/organizations/${org.id}/item-sale-options?search=dual`),
      200
    )
    const opt = res.items.find((i) => i.id === made.id)!
    // The item column prices the till; the base row stays an invisible fallback.
    expect(opt.sellingPrice).toBe("5.000000")
    expect(opt.units[0]).toMatchObject({ isBase: true, sellingPrice: null })
  })
})
