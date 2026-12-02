import { beforeAll, describe, expect, it } from "vitest"
import { and, asc, eq, isNull } from "drizzle-orm"
import {
  inventoryCostAllocations,
  inventoryCostEntries,
  inventoryCostLayers,
  inventoryCostPools,
  inventoryItems,
  items,
  units,
  warehouseLocations,
} from "@avuny/db"
import { createTestApp, createUserWithOrganization, expectOk, type TestApp } from "../../test-support/index.js"

/**
 * FIFO to weighted average conversion and the readiness report on a real database (AC13, AC17).
 * The drift test needs a real transaction to prove nothing is left behind, so the conversion tests
 * that fail on purpose run only when LOCAL_NEON_WS_PORT points at the wsproxy service (CI sets it).
 */
const realTx = Boolean(process.env.LOCAL_NEON_WS_PORT)

describe("valuation method conversion (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let stock: typeof import("../stock-movement/index.js").stockMovementService
  let conversion: ReturnType<typeof import("./index.js").getInventoryCostingConversion>
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    stock = (await import("../stock-movement/index.js")).stockMovementService
    conversion = (await import("./index.js")).getInventoryCostingConversion()
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
  })

  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db.transaction((tx) => seedDefaults(tx, org.id))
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
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, {
        json: { name: "Cement" },
      }),
      201
    )
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Royal Cement",
          categoryId: category.id,
          baseUnitId: unit!.id,
          canAssembled: false,
          isReturnable: true,
          isInventoryTracked: true,
          isBatchTracked: false,
          isExpiryTracked: false,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
        },
      }),
      201
    )
    await db.update(items).set({ isBatchTracked: false }).where(eq(items.id, item.id))
    const receive = async (quantity: string, valueMinor: string) => {
      const res = await stock.post(owner.id, org.id, {
        type: "purchase",
        lines: [
          { itemId: item.id, toLocationId: bin!.id, quantity, cost: { source: "DOCUMENT", totalValueMinor: valueMinor } },
        ],
      })
      if (!res.success) throw new Error(`receive failed: ${res.error}`)
    }
    const issue = (quantity: string) =>
      stock.post(
        owner.id,
        org.id,
        { type: "sale", lines: [{ itemId: item.id, fromLocationId: bin!.id, quantity }] },
        undefined,
        // A FIFO item is costed on the way out only when the caller asks (as sales delivery and adjustments do).
        { engineCosted: true }
      )
    const method = async () => {
      const [row] = await db.select({ m: items.inventoryValuationMethod }).from(items).where(eq(items.id, item.id))
      return row!.m
    }
    const pool = async () => {
      const [row] = await db
        .select()
        .from(inventoryCostPools)
        .where(and(eq(inventoryCostPools.orgId, org.id), eq(inventoryCostPools.itemId, item.id)))
      return row
    }
    const layers = () =>
      db
        .select()
        .from(inventoryCostLayers)
        .where(and(eq(inventoryCostLayers.orgId, org.id), eq(inventoryCostLayers.itemId, item.id)))
        .orderBy(asc(inventoryCostLayers.receivedAt))
    return { owner, org, itemId: item.id, binId: bin!.id, receive, issue, method, pool, layers }
  }

  it("converts a FIFO item whose stock matches its layers, keeping the total value", async () => {
    const a = await arrange()
    await a.receive("10", "1000")
    await a.receive("5", "650")
    expect(await a.issue("4")).toMatchObject({ success: true }) // takes 400 from the first layer

    const res = await conversion.convertToWeightedAverage(a.owner.id, a.org.id, a.itemId)
    expect(res).toMatchObject({ ok: true, converted: true, qty: "11", valueMinor: "1250" })
    expect(await a.method()).toBe("weighted_average")
    expect(await a.pool()).toMatchObject({ onHandQty: "11.000000", totalValue: 1250, seq: 1 })
    for (const l of await a.layers()) expect(Number(l.remainingQty)).toBe(0)
    const entries = await db.select().from(inventoryCostEntries).where(eq(inventoryCostEntries.orgId, a.org.id))
    expect(entries).toHaveLength(1)
    expect(entries[0]).toMatchObject({ kind: "CONVERSION", costSource: "CONVERSION", valueDelta: 1250, movementLineId: null })
    const allocations = await db
      .select()
      .from(inventoryCostAllocations)
      .where(and(eq(inventoryCostAllocations.orgId, a.org.id), eq(inventoryCostAllocations.kind, "CONVERSION")))
    expect(allocations).toHaveLength(2)

    // The engine now costs it from the pool: all 11 units leave at 1250.
    expect(await a.issue("11")).toMatchObject({ success: true })
    expect(await a.pool()).toMatchObject({ onHandQty: "0.000000", totalValue: 0 })
  })

  it("is idempotent: a second call returns the current state", async () => {
    const a = await arrange()
    await a.receive("10", "1000")
    expect(await conversion.convertToWeightedAverage(a.owner.id, a.org.id, a.itemId)).toMatchObject({ ok: true, converted: true })
    expect(await conversion.convertToWeightedAverage(a.owner.id, a.org.id, a.itemId)).toMatchObject({
      ok: true,
      converted: false,
      qty: "10.000000",
      valueMinor: "1000",
    })
    const entries = await db.select().from(inventoryCostEntries).where(eq(inventoryCostEntries.orgId, a.org.id))
    expect(entries).toHaveLength(1)
  })

  it.skipIf(!realTx)("fails with a drift report when stock and layers differ, and changes nothing", async () => {
    const a = await arrange()
    await a.receive("10", "1000")
    await db
      .update(inventoryItems)
      .set({ onHandQty: "12" })
      .where(and(eq(inventoryItems.orgId, a.org.id), eq(inventoryItems.itemId, a.itemId)))
    const res = await conversion.convertToWeightedAverage(a.owner.id, a.org.id, a.itemId)
    expect(res).toMatchObject({ ok: false, error: "COST_CONVERSION_DRIFT" })
    if (res.ok) return
    expect(res.drift).toHaveLength(1)
    expect(res.drift![0]).toMatchObject({ locationId: a.binId, onHandQty: "12.000000", layerQty: "10", differenceQty: "2" })
    expect(await a.method()).toBe("fifo")
    expect((await a.layers()).map((l) => Number(l.remainingQty))).toEqual([10])
    const p = await a.pool()
    expect(Number(p?.onHandQty ?? 0)).toBe(0)
    const entries = await db.select().from(inventoryCostEntries).where(eq(inventoryCostEntries.orgId, a.org.id))
    expect(entries).toHaveLength(0)
  })

  it("readiness report lists weighted average items with stock but no matching pool, and flags zero value legacy layers without changing values", async () => {
    const a = await arrange()
    await a.receive("10", "1000")
    // Make the item weighted average without converting it (the legacy state), and make one layer a legacy zero value layer.
    await db.update(items).set({ inventoryValuationMethod: "weighted_average" }).where(eq(items.id, a.itemId))
    const [first] = await a.layers()
    await db
      .update(inventoryCostLayers)
      .set({ receivedValue: 0, remainingValue: 0, costSource: null, isZeroCost: false })
      .where(eq(inventoryCostLayers.id, first!.id))

    const report = await conversion.readinessReport(a.org.id)
    expect(report.notReady).toEqual([
      expect.objectContaining({ itemId: a.itemId, problem: "NO_POOL", onHandQty: "10" }),
    ])
    expect(report.flaggedLayers).toBe(1)
    const after = await a.layers()
    expect(after.find((l) => l.id === first!.id)).toMatchObject({ needsReview: true, receivedValue: 0, remainingValue: 0 })
    // Running it again flags nothing new.
    expect((await conversion.readinessReport(a.org.id)).flaggedLayers).toBe(0)
  })
})
