import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, isNull } from "drizzle-orm"
import { inventoryCostEntries, inventoryItems, items, units, warehouseLocations } from "@avuny/db"
import { createTestApp, createUserWithOrganization, expectOk, type TestApp } from "../../test-support/index.js"

/**
 * Weighted average is selectable on a real database (inventory-costing, guard removal).
 * A WAC item can be created, a no-movement item can be switched, the method locks after the first movement,
 * and a receipt then an issue go through the WAC pool at the engine value.
 */
describe("item weighted average (integration)", { timeout: 120_000 }, () => {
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

  it("creates, switches, locks, and costs a WAC item through the pool", async () => {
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
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, { json: { name: "Cement" } }),
      201
    )
    const body = (name: string, method: "fifo" | "weighted_average") => ({
      name,
      categoryId: category.id,
      baseUnitId: unit!.id,
      canAssembled: false,
      isReturnable: true,
      isInventoryTracked: true,
      isBatchTracked: false,
      isExpiryTracked: false,
      inventoryValuationMethod: method,
      allowNegativeStock: false,
    })

    // Created as weighted average.
    const wac = expectOk(
      await owner.api.post<{ id: string; inventoryValuationMethod: string }>(`/item/organizations/${org.id}/items`, {
        json: body("WAC cement", "weighted_average"),
      }),
      201
    )
    expect(wac.inventoryValuationMethod).toBe("weighted_average")

    // A FIFO item with no movements switches to weighted average.
    const fifo = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, { json: body("FIFO cement", "fifo") }),
      201
    )
    const switched = await owner.api.patch<{ inventoryValuationMethod: string }>(`/item/organizations/${org.id}/items/${fifo.id}`, {
      json: { inventoryValuationMethod: "weighted_average" },
    })
    expect(switched.status).toBe(200)

    // Receipt then issue costs through the pool.
    await db.update(items).set({ isBatchTracked: false }).where(eq(items.id, wac.id))
    const received = await stock.post(owner.id, org.id, {
      type: "purchase",
      lines: [{ itemId: wac.id, toLocationId: bin!.id, quantity: "10", cost: { source: "DOCUMENT", totalValueMinor: "1000" } }],
    })
    expect(received.success, JSON.stringify(received)).toBe(true)
    const issued = await stock.post(owner.id, org.id, {
      type: "sale",
      lines: [{ itemId: wac.id, fromLocationId: bin!.id, quantity: "4" }],
    } as never)
    expect(issued.success, JSON.stringify(issued)).toBe(true)
    const issue = (
      await db
        .select()
        .from(inventoryCostEntries)
        .where(and(eq(inventoryCostEntries.orgId, org.id), eq(inventoryCostEntries.itemId, wac.id)))
    ).filter((e) => e.kind === "ISSUE")
    expect(issue.reduce((n, e) => n - Number(e.valueDelta), 0)).toBe(400)
    const rows = await db.select({ q: inventoryItems.onHandQty }).from(inventoryItems).where(eq(inventoryItems.itemId, wac.id))
    expect(rows.reduce((n, r) => n + Number(r.q), 0)).toBe(6)

    // The method is locked after movements.
    const locked = await owner.api.patch(`/item/organizations/${org.id}/items/${wac.id}`, {
      json: { inventoryValuationMethod: "fifo" },
    })
    expect(locked.status).toBeGreaterThanOrEqual(400)
  })

  it("creates a WAC item with opening stock: costed into the pool, and refused without a cost", async () => {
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
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, { json: { name: "Opening" } }),
      201
    )
    const body = (name: string, line: Record<string, unknown>) => ({
      name,
      categoryId: category.id,
      baseUnitId: unit!.id,
      canAssembled: false,
      isReturnable: true,
      isInventoryTracked: true,
      isBatchTracked: false,
      isExpiryTracked: false,
      inventoryValuationMethod: "weighted_average",
      allowNegativeStock: false,
      openingStock: { lines: [{ locationId: bin!.id, quantity: "10", ...line }] },
    })

    // Without a cost: refused, and no item is left behind.
    const refused = await owner.api.post(`/item/organizations/${org.id}/items`, { json: body("WAC no cost", {}) })
    expect(refused.status).toBeGreaterThanOrEqual(400)
    const left = await db.select({ id: items.id }).from(items).where(and(eq(items.orgId, org.id), eq(items.name, "WAC no cost")))
    expect(left).toHaveLength(0)

    // With a cost: on hand and a positive value in the cost entries.
    const created = expectOk(
      await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, { json: body("WAC opening", { cost: "100" }) }),
      201
    )
    const rows = await db.select({ q: inventoryItems.onHandQty }).from(inventoryItems).where(eq(inventoryItems.itemId, created.id))
    expect(rows.reduce((n, r) => n + Number(r.q), 0)).toBe(10)
    const entries = await db
      .select()
      .from(inventoryCostEntries)
      .where(and(eq(inventoryCostEntries.orgId, org.id), eq(inventoryCostEntries.itemId, created.id)))
    const total = entries.reduce((n, e) => n + Number(e.valueDelta), 0)
    expect(total).toBeGreaterThan(0)

    // An issue of 4 of 10 takes 40 percent of the opening value from the pool.
    const issued = await stock.post(owner.id, org.id, {
      type: "sale",
      lines: [{ itemId: created.id, fromLocationId: bin!.id, quantity: "4" }],
    } as never)
    expect(issued.success, JSON.stringify(issued)).toBe(true)
    const issue = (
      await db
        .select()
        .from(inventoryCostEntries)
        .where(and(eq(inventoryCostEntries.orgId, org.id), eq(inventoryCostEntries.itemId, created.id)))
    ).filter((e) => e.kind === "ISSUE")
    expect(issue.reduce((n, e) => n - Number(e.valueDelta), 0)).toBe(Math.round(total * 0.4))
  })
})
