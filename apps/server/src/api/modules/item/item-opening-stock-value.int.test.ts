import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { inventoryCostEntries, inventoryCostLayers, units, warehouseLocations } from "@avuny/db"
import { createTestApp, createUserWithOrganization, expectOk, type TestApp } from "../../test-support/index.js"

/**
 * Opening stock value is stored in the currency's MINOR units (#2094).
 * The posting used a hardcoded exponent of 0, so a two-decimal organization wrote every opening cost layer
 * 100x too small, and the reconciliation reproduced the same wrong number and reported agreement. This asserts
 * the stored number itself, on a real database, and then the reconciliation against it.
 */
describe("opening stock line value in minor units (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let stock: typeof import("../stock-movement/index.js").stockMovementService
  let accounting: ReturnType<typeof import("../accounting/index.js").getAccountingService>
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    stock = (await import("../stock-movement/index.js")).stockMovementService
    accounting = (await import("../accounting/index.js")).getAccountingService()
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
  })

  it("stores 10 x 10.00 as 10000 minor, not 100, and the issue takes a proportional share", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
    expect(org.defaultCurrency).toBe("USD")
    await db.transaction((tx) => seedDefaults(tx, org.id))
    await db.transaction(async (tx) => {
      const chart = await accounting.initializeChartOfAccounts(org.id, tx)
      if (!chart.success) throw new Error(`chart failed: ${chart.error}`)
    })
    const [bin] = await db
      .select({ id: warehouseLocations.id })
      .from(warehouseLocations)
      .where(and(eq(warehouseLocations.orgId, org.id), eq(warehouseLocations.isStockable, true), isNull(warehouseLocations.systemRole)))
      .limit(1)
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, { json: { name: "Opening value" } }),
      201
    )

    const created = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Opening value item",
          categoryId: category.id,
          baseUnitId: unit!.id,
          canAssembled: false,
          isReturnable: true,
          isInventoryTracked: true,
          isExpiryTracked: false,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
          openingStock: { lines: [{ locationId: bin!.id, quantity: "10", cost: "10.00" }] },
        },
      }),
      201
    )

    const layers = await db.select().from(inventoryCostLayers).where(and(eq(inventoryCostLayers.orgId, org.id), eq(inventoryCostLayers.itemId, created.id)))
    expect(layers).toHaveLength(1)
    const layer = layers[0]!
    // 10 units at 10.00 = 100.00 = 10000 minor. The exponent-0 bug stored 100.
    expect(layer.receivedValue).toBe(10_000)
    expect(layer.remainingValue).toBe(10_000)
    expect(layer.currency).toBe("USD")

    // A one-unit delivery takes exactly a tenth of the layer, so the 100x error cannot hide in the ratio.
    const issued = await stock.post(owner.id, org.id, {
      type: "sale",
      lines: [{ itemId: created.id, fromLocationId: bin!.id, quantity: "1" }],
    } as never)
    expect(issued.success, JSON.stringify(issued)).toBe(true)

    // The issue is recorded on the pool ledger, which is what the delivery cost and COGS read.
    const entries = await db
      .select()
      .from(inventoryCostEntries)
      .where(and(eq(inventoryCostEntries.orgId, org.id), eq(inventoryCostEntries.itemId, created.id)))
    const issueEntries = entries.filter((e) => e.kind === "ISSUE")
    const issuedValue = issueEntries.reduce((n, e) => n - e.valueDelta, 0)
    expect(issuedValue).toBe(1_000)

    const after = await db.select().from(inventoryCostLayers).where(and(eq(inventoryCostLayers.orgId, org.id), eq(inventoryCostLayers.itemId, created.id)))
    expect(after[0]!.remainingValue).toBe(9_000)
  })
})
