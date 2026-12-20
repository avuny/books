import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull, or } from "drizzle-orm"
import { unitConversions, units } from "@avuny/db"
import type { ItemDto, ItemUnitsResponse } from "@avuny/contracts"
import { db } from "../../db.js"
import { createTestApp, createUserWithOrganization, expectOk, type TestApp } from "../../test-support/index.js"

/**
 * #568: the item-units lookup a document line reads. A single-unit item offers the units an
 * active global conversion connects to its base unit, each with the price default (base price
 * x factor) returned by the lookup; a collection item offers its collection units only.
 */
describe("item units lookup (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let unitA: string
  let unitB: string

  beforeAll(async () => {
    t = await createTestApp()
    const globalUnits = await db.select().from(units).where(isNull(units.orgId))
    unitA = globalUnits[0]!.id
    unitB = globalUnits[1]!.id
  })

  /** A new organization may already carry a default rule between two system units. */
  async function clearConversions(orgId: string) {
    await db
      .delete(unitConversions)
      .where(
        and(
          eq(unitConversions.orgId, orgId),
          or(
            and(eq(unitConversions.fromUnitId, unitA), eq(unitConversions.toUnitId, unitB)),
            and(eq(unitConversions.fromUnitId, unitB), eq(unitConversions.toUnitId, unitA))
          )
        )
      )
  }

  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const lookup = async (itemId: string) =>
      expectOk(
        await owner.api.get<ItemUnitsResponse>(`/item/organizations/${org.id}/items/${itemId}/units`),
        200
      )
    return { owner, org, category, lookup }
  }

  it("a single-unit item gets its globally convertible units with base price x factor", async () => {
    const { owner, org, category, lookup } = await arrange()
    const item = expectOk(
      await owner.api.post<ItemDto>(`/item/organizations/${org.id}/items`, {
        json: { name: "Bulk cement", categoryId: category.id, baseUnitId: unitA, sellingPrice: "10" },
      }),
      201
    )
    await clearConversions(org.id)
    // 1 of unitA = 1000 of unitB, so one unitB is 0.001 base units and defaults to 10 x 0.001.
    await db.insert(unitConversions).values({ orgId: org.id, fromUnitId: unitA, toUnitId: unitB, factor: "1000" })
    const res = await lookup(item.id)
    expect(res.itemId).toBe(item.id)
    expect(res.units[0]).toMatchObject({ unitId: unitA, isBase: true, source: "base", sellingPrice: "10.000000" })
    expect(res.units.find((u) => u.unitId === unitB)).toMatchObject({
      factor: "0.001",
      source: "global",
      inverse: true,
      derivedFrom: { fromUnitId: unitA, toUnitId: unitB },
      sellingPrice: "0.01",
    })
  })

  it("no base price means a null price default on the global entry, never a silent zero", async () => {
    const { owner, org, category, lookup } = await arrange()
    const item = expectOk(
      await owner.api.post<ItemDto>(`/item/organizations/${org.id}/items`, {
        json: { name: "Unpriced", categoryId: category.id, baseUnitId: unitA },
      }),
      201
    )
    await clearConversions(org.id)
    await db.insert(unitConversions).values({ orgId: org.id, fromUnitId: unitB, toUnitId: unitA, factor: "12" })
    const res = await lookup(item.id)
    expect(res.units.find((u) => u.unitId === unitB)).toMatchObject({
      factor: "12",
      source: "global",
      inverse: false,
      sellingPrice: null,
    })
  })

  it("a collection item offers its collection units with stored prices and ignores global rules", async () => {
    const { owner, org, category, lookup } = await arrange()
    const collection = expectOk(
      await owner.api.post<{ id: string }>(`/unitCollection/organizations/${org.id}/unit-collections`, {
        json: { baseUnitId: unitA, name: "Pack", units: [{ unitId: unitB, conversionFactor: "24" }] },
      }),
      201
    )
    const item = expectOk(
      await owner.api.post<ItemDto>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Steel bar",
          categoryId: category.id,
          unitCollectionId: collection.id,
          sellingPrice: "0.12",
          unitPrices: [{ unitId: unitB, sellingPrice: "2.88" }],
        },
      }),
      201
    )
    await clearConversions(org.id)
    await db.insert(unitConversions).values({ orgId: org.id, fromUnitId: unitA, toUnitId: unitB, factor: "1000" })
    const res = await lookup(item.id)
    expect(res.units.map((u) => [u.unitId, u.factor, u.source, u.sellingPrice])).toEqual([
      [unitA, "1", "base", "0.120000"],
      [unitB, "24", "collection", "2.880000"],
    ])
  })
})
