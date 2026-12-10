import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { units, warehouseLocations } from "@avuny/db"
import { db } from "../../db.js"
import { seedInventoryDefaults } from "../warehouse/warehouse.defaults.js"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * The collection guard (U1c, rule R-C of the item units series).
 *
 * A collection is shared by items, so a conversion factor cannot change once an item on that
 * collection has a transaction: the edit would change what the item means for every future
 * document. Adding a unit stays allowed, and a collection whose items have no transactions is
 * still editable.
 */
describe("unit collection guard (integration)", { timeout: 120_000 }, () => {
  let t: TestApp

  beforeAll(async () => {
    t = await createTestApp()
  })

  const base = (orgId: string) => `/unitCollection/organizations/${orgId}/unit-collections`

  async function systemUnit(symbol: string): Promise<string> {
    const [row] = await db
      .select({ id: units.id })
      .from(units)
      .where(and(isNull(units.orgId), eq(units.symbol, symbol)))
      .limit(1)
    if (!row) throw new Error(`system unit ${symbol} is not seeded`)
    return row.id
  }

  /** An organization with a stockable bin, a kilogram collection (kg + g), and its ids. */
  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db.transaction((tx) => seedInventoryDefaults(tx, org.id))

    const [bin] = await db
      .select({ id: warehouseLocations.id })
      .from(warehouseLocations)
      .where(
        and(
          eq(warehouseLocations.orgId, org.id),
          eq(warehouseLocations.isStockable, true),
          isNull(warehouseLocations.systemRole)
        )
      )
      .limit(1)
    if (!bin) throw new Error("the seeded warehouse has no stockable bin")

    const kg = await systemUnit("kg")
    const g = await systemUnit("g")
    const ton = await systemUnit("t")

    const collection = expectOk(
      await owner.api.post<{ id: string }>(base(org.id), {
        json: {
          baseUnitId: kg,
          name: "Kilogram pack",
          units: [{ unitId: g, conversionFactor: "0.001" }],
        },
      }),
      201
    )

    return { owner, org, bin: bin.id, kg, g, ton, collection }
  }

  /** An item on the collection; `withStock` posts opening stock, which counts as a transaction. */
  async function createItem(
    arranged: Awaited<ReturnType<typeof arrange>>,
    withStock: boolean
  ): Promise<string> {
    const { owner, org, collection, bin } = arranged
    const category = expectOk(
      await owner.api.post<{ id: string }>(
        `/itemCategory/organizations/${org.id}/item-categories`,
        { json: { name: `Feed ${Math.random().toString(36).slice(2, 8)}` } }
      ),
      201
    )
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: `Sack ${Math.random().toString(36).slice(2, 8)}`,
          categoryId: category.id,
          unitCollectionId: collection.id,
          isInventoryTracked: true,
          isExpiryTracked: false,
          allowNegativeStock: false,
          ...(withStock
            ? { openingStock: { lines: [{ locationId: bin, quantity: "5", cost: "10" }] } }
            : {}),
        },
      }),
      201
    )
    return item.id
  }

  it("refuses a factor change once an item on the collection has a transaction", async () => {
    const arranged = await arrange()
    await createItem(arranged, true)

    expectFailure(
      await arranged.owner.api.patch(`${base(arranged.org.id)}/${arranged.collection.id}`, {
        json: { units: [{ unitId: arranged.g, conversionFactor: "0.002" }] },
      }),
      409,
      "UNIT_COLLECTION_LOCKED"
    )

    const detail = expectOk(
      await arranged.owner.api.get<{ units: { id: string; conversionFactor: string }[] }>(
        `${base(arranged.org.id)}/${arranged.collection.id}`
      )
    )
    const gramRow = detail.units.find((u) => u.id === arranged.g)
    expect(Number(gramRow?.conversionFactor)).toBe(0.001)
  })

  it("still allows adding a unit to a locked collection", async () => {
    const arranged = await arrange()
    await createItem(arranged, true)

    const updated = expectOk(
      await arranged.owner.api.patch<{ units: { id: string }[] }>(
        `${base(arranged.org.id)}/${arranged.collection.id}`,
        {
          json: {
            units: [
              { unitId: arranged.g, conversionFactor: "0.001" },
              { unitId: arranged.ton, conversionFactor: "1000" },
            ],
          },
        }
      )
    )
    expect(updated.units.map((u) => u.id)).toContain(arranged.ton)
  })

  it("keeps a collection editable while its items have no transactions", async () => {
    const arranged = await arrange()
    await createItem(arranged, false)

    const updated = expectOk(
      await arranged.owner.api.patch<{ units: { id: string; conversionFactor: string }[] }>(
        `${base(arranged.org.id)}/${arranged.collection.id}`,
        { json: { units: [{ unitId: arranged.g, conversionFactor: "0.002" }] } }
      )
    )
    const gramRow = updated.units.find((u) => u.id === arranged.g)
    expect(Number(gramRow?.conversionFactor)).toBe(0.002)
  })

  it("reports isLocked on the collection detail", async () => {
    const arranged = await arrange()
    await createItem(arranged, true)

    const detail = expectOk(
      await arranged.owner.api.get<{ isLocked: boolean }>(
        `${base(arranged.org.id)}/${arranged.collection.id}`
      )
    )
    expect(detail.isLocked).toBe(true)
  })
})
