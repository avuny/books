import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { items, units, warehouseLocations } from "@avuny/db"
import { createTestApp, createUserWithOrganization, expectOk, type TestApp } from "../../test-support/index.js"
import { createPostedStockReader } from "./posted-stock-reader.js"
import { reconcileOpeningStock } from "./stock-reconciliation.js"

/**
 * The read side of the stock reconciliation, on a real database: an opening posting made by the stock movement
 * service (as the opening stock import does) is read back as quantity and cost layer value, and compared.
 */
describe("posted opening stock reader (integration)", { timeout: 120_000 }, () => {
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

  it("reads quantity and cost layer value of an opening posting and reconciles it", async () => {
    const { owner, org } = await createUserWithOrganization(t.app)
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
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, { json: { name: "Recon" } }),
      201
    )
    const item = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
        json: {
          name: "Recon item",
          categoryId: category.id,
          baseUnitId: unit!.id,
          canAssembled: false,
          isReturnable: true,
          isInventoryTracked: true,
          isExpiryTracked: false,
          inventoryValuationMethod: "fifo",
          allowNegativeStock: false,
        },
      }),
      201
    )
    // As in the weighted average int test: the create route makes the item batch tracked, this item is posted without a batch.
    await db.update(items).set({ isBatchTracked: false }).where(eq(items.id, item.id))
    const sourceId = crypto.randomUUID()
    const posted = await stock.post(owner.id, org.id, {
      type: "opening",
      postedAt: "2026-11-30",
      sourceType: "item_opening",
      sourceId,
      sourceRef: "import reconciliation test",
      lines: [{ itemId: item.id, toLocationId: bin!.id, quantity: "10", cost: { source: "DOCUMENT", totalValueMinor: "5000" } }],
    } as never)
    expect(posted.success, JSON.stringify(posted)).toBe(true)

    const read = createPostedStockReader(db)
    const missing = crypto.randomUUID()
    const totals = await read(org.id, [sourceId, missing])
    expect(totals.has(missing)).toBe(false)
    expect(totals.get(sourceId)).toMatchObject({ valueMinor: 5000n })
    expect(Number(totals.get(sourceId)!.quantity)).toBe(10)

    // Same file row as the one posted: matches. A different cost in the file does not.
    // The organization is USD, so the file's major-unit cost is compared in 2-decimal minor units (#2094).
    const ok = reconcileOpeningStock(
      [{ rowNo: 1, sourceId, quantity: "10", unitId: null, unitCost: "5" }, { rowNo: 2, sourceId: missing, quantity: "1", unitId: null, unitCost: "1" }],
      totals,
      2
    )
    expect(ok.mismatches).toEqual([{ rowNo: 2, field: "NOT_POSTED", expected: "100", posted: null }])
    expect(ok.rowsMatched).toBe(1)
    const bad = reconcileOpeningStock([{ rowNo: 1, sourceId, quantity: "10", unitId: null, unitCost: "9" }], totals, 2)
    expect(bad.mismatches[0]).toMatchObject({ field: "VALUE", expected: "9000", posted: "5000" })

    // Another organization never sees it.
    const other = await createUserWithOrganization(t.app)
    expect((await read(other.org.id, [sourceId])).size).toBe(0)
  })
})
