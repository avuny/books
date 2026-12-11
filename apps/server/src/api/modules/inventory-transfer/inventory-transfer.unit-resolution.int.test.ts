import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull, or } from "drizzle-orm"
import { inventoryTransferLines, unitConversions, units, warehouseLocations } from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * #568: a transfer line on a single-unit item may name any unit an active global conversion
 * connects to the item's base unit, and the factor it was resolved from travels with the answer so
 * the line can record where it came from.
 *
 * This drives the port the transfer service resolves units through, not the whole draft-dispatch
 * journey: that journey needs a seeded catalog with stock and is covered elsewhere. What is proven
 * here is the resolution rule the service depends on, against a real database.
 */
describe("inventory transfer unit resolution (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let unitA: string
  let unitB: string
  let itemAdapter: typeof import("./deps.js").itemAdapter

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    itemAdapter = (await import("./deps.js")).itemAdapter
    const globalUnits = await db.select().from(units).where(isNull(units.orgId))
    const bySymbol = (symbol: string) => globalUnits.find((u) => u.symbol === symbol)?.id
    unitA = bySymbol("kg") ?? globalUnits[0]!.id
    unitB = bySymbol("g") ?? globalUnits[1]!.id
  })

  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const item = expectOk(
      await owner.api.post<{ id: string; baseUnitId: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Bulk cement",
          categoryId: category.id,
          baseUnitId: unitA,
          isInventoryTracked: true,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
        },
      }),
      201
    )
    return { owner, org, item }
  }


  /** A fresh organization with two physical warehouses, each holding one stockable bin. */
  async function arrangeWarehouses() {
    const { owner, org } = await createUserWithOrganization(t.app)
    const { seedInventoryDefaults } = await import("../warehouse/warehouse.defaults.js")
    await db.transaction((tx) => seedInventoryDefaults(tx, org.id))
    const binsOf = async () =>
      db
        .select({ id: warehouseLocations.id, warehouseId: warehouseLocations.warehouseId })
        .from(warehouseLocations)
        .where(
          and(
            eq(warehouseLocations.orgId, org.id),
            eq(warehouseLocations.isStockable, true),
            isNull(warehouseLocations.systemRole)
          )
        )
    const [sourceBin] = await binsOf()
    const second = expectOk(
      await owner.api.post<{ id: string }>(`/warehouse/organizations/${org.id}/warehouses`, {
        json: { code: "WH2", name: "Second warehouse", createDefaultLocation: true },
      }),
      201
    )
    const [destBin] = (await binsOf()).filter((b) => b.warehouseId === second.id)
    return {
      owner,
      org,
      sourceWarehouseId: sourceBin!.warehouseId,
      sourceLocationId: sourceBin!.id,
      destWarehouseId: second.id,
      destLocationId: destBin!.id,
    }
  }

  it("a transfer created through the route records the global factor and its source", async () => {
    const w = await arrangeWarehouses()
    const category = expectOk(
      await w.owner.api.post<{ id: string }>(`/itemCategory/organizations/${w.org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const item = expectOk(
      await w.owner.api.post<{ id: string }>(`/item/organizations/${w.org.id}/items`, {
        json: {
          name: "Bulk cement",
          categoryId: category.id,
          baseUnitId: unitA,
          isInventoryTracked: true,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
        },
      }),
      201
    )
    await setConversion(w.org.id, "1000")

    expectOk(
      await w.owner.api.post<{ id: string }>(
        `/inventoryTransfer/organizations/${w.org.id}/inventory-transfers`,
        {
          json: {
            date: "2026-12-11",
            sourceWarehouseId: w.sourceWarehouseId,
            destinationWarehouseId: w.destWarehouseId,
            lines: [
              {
                itemId: item.id,
                sourceLocationId: w.sourceLocationId,
                destinationLocationId: w.destLocationId,
                unitId: unitB,
                quantity: "500",
              },
            ],
          },
        }
      ),
      201
    )
    const [stored] = await db
      .select({
        factor: inventoryTransferLines.baseUnitFactorSnapshot,
        source: inventoryTransferLines.factorSource,
        baseQty: inventoryTransferLines.requestedBaseQty,
      })
      .from(inventoryTransferLines)
      .where(eq(inventoryTransferLines.orgId, w.org.id))
    // The column is numeric(24, 12), so the stored text carries the column's scale; compare by value.
    expect(Number(stored?.factor)).toBeCloseTo(0.001, 12)
    expect(stored?.source).toBe("global")
    expect(Number(stored?.baseQty)).toBeCloseTo(0.5, 6)
  })

  /**
   * A fresh conversion between the two units for this organization, in the direction asked for.
   * A new organization may already carry a default rule between two system units, so any existing
   * pair in either direction is cleared first: the test owns the rule it asserts on.
   */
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

  async function setConversion(orgId: string, factor: string, isActive = true) {
    await clearConversions(orgId)
    await db.insert(unitConversions).values({ orgId, fromUnitId: unitA, toUnitId: unitB, factor, isActive })
  }

  it("resolves a globally convertible unit and says where the factor came from", async () => {
    const { org, item } = await arrange()
    await setConversion(org.id, "1000")
    const resolved = await itemAdapter.resolveUnitConversion(org.id, item.id, unitB)
    expect(resolved).toMatchObject({
      ok: true,
      baseUnitId: unitA,
      factor: "0.001",
      factorSource: "global",
      derivedFrom: { fromUnitId: unitA, toUnitId: unitB },
    })
  })

  it("answers the base unit with its own source and no derivation", async () => {
    const { org, item } = await arrange()
    const resolved = await itemAdapter.resolveUnitConversion(org.id, item.id, unitA)
    expect(resolved).toMatchObject({ ok: true, factor: "1", factorSource: "base", derivedFrom: null })
  })

  it("still refuses a unit no conversion connects to the item", async () => {
    const { org, item } = await arrange()
    await clearConversions(org.id)
    const resolved = await itemAdapter.resolveUnitConversion(org.id, item.id, unitB)
    expect(resolved).toEqual({ ok: false, reason: "unit_not_in_collection" })
  })

  it("ignores a conversion that was switched off", async () => {
    const { org, item } = await arrange()
    await setConversion(org.id, "1000", false)
    const resolved = await itemAdapter.resolveUnitConversion(org.id, item.id, unitB)
    expect(resolved).toEqual({ ok: false, reason: "unit_not_in_collection" })
  })
})
