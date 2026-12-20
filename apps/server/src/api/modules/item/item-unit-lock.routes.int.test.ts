import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull, ne } from "drizzle-orm"
import { items, units, warehouseLocations } from "@avuny/db"
import type { ItemDto } from "@avuny/contracts/item"
import { ItemErrorCode } from "@avuny/contracts/item"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/** Item units U0: unit mode at create, and the unit lock on update. */
describe("item unit lock (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let unitId: string
  let otherUnitId: string

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    const [unit] = await db.select().from(units).where(isNull(units.orgId)).limit(1)
    unitId = unit!.id
    const [other] = await db
      .select({ id: units.id })
      .from(units)
      .where(and(isNull(units.orgId), eq(units.type, unit!.type), ne(units.id, unit!.id)))
      .limit(1)
    otherUnitId = other!.id
  })

  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const base = `/item/organizations/${org.id}/items`
    const create = (extra: Record<string, unknown>) =>
      owner.api.post<ItemDto>(base, { json: { name: "Item", categoryId: category.id, ...extra } })
    return { owner, org, category, base, create }
  }

  it("a base unit makes a single-unit item", async () => {
    const { create } = await arrange()
    const item = expectOk(await create({ baseUnitId: unitId }), 201)
    expect(item.unitMode).toBe("single")
  })

  it("a unit collection makes a collection item", async () => {
    const { owner, org, create } = await arrange()
    const collection = expectOk(
      await owner.api.post<{ id: string }>(`/unitCollection/organizations/${org.id}/unit-collections`, {
        json: { baseUnitId: unitId, name: "Weights", units: [{ unitId: otherUnitId, conversionFactor: "1000" }] },
      }),
      201
    )
    const item = expectOk(await create({ unitCollectionId: collection.id }), 201)
    expect(item.unitMode).toBe("collection")
  })

  it("the hidden collection of a single-unit item is not offered as a collection choice", async () => {
    const { create } = await arrange()
    const single = expectOk(await create({ baseUnitId: unitId }), 201)
    const failure = expectFailure(
      await create({ name: "Other", unitCollectionId: single.unitCollectionId }),
      422,
      ItemErrorCode.ITEM_UNIT_COLLECTION_SINGLE_ITEM
    )
    expect(failure.message).toBe(
      "That unit collection belongs to a single-unit item. Pick the item's unit instead."
    )
  })

  it("the options endpoint never offers a collection that backs a single-unit item (#1843)", async () => {
    const { owner, org, create } = await arrange()
    const single = expectOk(await create({ baseUnitId: unitId }), 201)
    const normal = expectOk(
      await owner.api.post<{ id: string }>(`/unitCollection/organizations/${org.id}/unit-collections`, {
        json: { baseUnitId: unitId, name: "Weights" },
      }),
      201
    )

    const page = expectOk(
      await owner.api.get<{ items: { id: string; name: string }[] }>(
        `/unitCollection/organizations/${org.id}/unit-collection-options?limit=50`
      ),
      200
    )
    const ids = page.items.map((row) => row.id)
    // The hidden collection exists and backs the item, so it must not be a choice...
    expect(ids).not.toContain(single.unitCollectionId)
    // ...while an ordinary collection of the same organization is still offered.
    expect(ids).toContain(normal.id)
  })

  it("sending both baseUnitId and unitCollectionId is a 422", async () => {
    const { create } = await arrange()
    const res = await create({ baseUnitId: unitId, unitCollectionId: "a0eebc99-9c0b-4ef8-bb6d-6bb9bd380a01" })
    expect(res.status).toBe(422)
  })

  it("update never changes the unit: a new base unit is ITEM_UNIT_MODE_LOCKED", async () => {
    const { owner, base, create } = await arrange()
    const item = expectOk(await create({ baseUnitId: unitId }), 201)
    expectFailure(
      await owner.api.patch(`${base}/${item.id}`, { json: { baseUnitId: otherUnitId } }),
      409,
      ItemErrorCode.ITEM_UNIT_MODE_LOCKED
    )
  })

  it("update never changes the unit: another collection is ITEM_UNIT_MODE_LOCKED", async () => {
    const { owner, org, base, create } = await arrange()
    const item = expectOk(await create({ baseUnitId: unitId }), 201)
    const collection = expectOk(
      await owner.api.post<{ id: string }>(`/unitCollection/organizations/${org.id}/unit-collections`, {
        json: { baseUnitId: unitId, name: "Weights", units: [{ unitId: otherUnitId, conversionFactor: "1000" }] },
      }),
      201
    )
    expectFailure(
      await owner.api.patch(`${base}/${item.id}`, { json: { unitCollectionId: collection.id } }),
      409,
      ItemErrorCode.ITEM_UNIT_MODE_LOCKED
    )
  })

  it("sending the unit the item already has is not a change", async () => {
    const { owner, base, create } = await arrange()
    const item = expectOk(await create({ baseUnitId: unitId }), 201)
    const res = await owner.api.patch<ItemDto>(`${base}/${item.id}`, {
      json: { baseUnitId: unitId, description: "same unit" },
    })
    expect(res.status).toBe(200)
  })

  it("a base unit change on an item with a transaction is ITEM_BASE_UNIT_LOCKED, and tracking is ITEM_LOCKED_FIELD", async () => {
    const { owner, org, base, create } = await arrange()
    const { seedInventoryDefaults } = await import("../warehouse/warehouse.defaults.js")
    await db.transaction((tx) => seedInventoryDefaults(tx, org.id))
    const [bin] = await db
      .select({ id: warehouseLocations.id })
      .from(warehouseLocations)
      .where(and(eq(warehouseLocations.orgId, org.id), eq(warehouseLocations.isStockable, true), isNull(warehouseLocations.systemRole)))
      .limit(1)
    const item = expectOk(await create({ baseUnitId: unitId, isInventoryTracked: true }), 201)
    // Batch tracking is on for tracked items; a plain receipt needs it off (as the weighted average test does).
    await db.update(items).set({ isBatchTracked: false }).where(eq(items.id, item.id))
    const { stockMovementService } = await import("../stock-movement/index.js")
    const posted = await stockMovementService.post(owner.id, org.id, {
      type: "purchase",
      lines: [{ itemId: item.id, toLocationId: bin!.id, quantity: "5", cost: { source: "DOCUMENT", totalValueMinor: "500" } }],
    })
    expect(posted.success, JSON.stringify(posted)).toBe(true)
    expectFailure(
      await owner.api.patch(`${base}/${item.id}`, { json: { baseUnitId: otherUnitId } }),
      409,
      ItemErrorCode.ITEM_BASE_UNIT_LOCKED
    )
    expectFailure(
      await owner.api.patch(`${base}/${item.id}`, { json: { inventoryValuationMethod: "weighted_average" } }),
      409,
      ItemErrorCode.ITEM_LOCKED_FIELD
    )
  })
})
