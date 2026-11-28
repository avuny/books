import { afterEach, beforeAll, describe, expect, it, vi } from "vitest"
import { and, asc, eq, isNull } from "drizzle-orm"
import {
  inventoryAdjustmentReasons,
  inventoryCostEntries,
  inventoryItems,
  items,
  journalEntryLines,
  stockMovements,
  units,
  warehouseLocations,
} from "@avuny/db"
import {
  createTestApp,
  createUserWithOrganization,
  expectOk,
  type TestApp,
} from "../../test-support/index.js"

/**
 * Inventory adjustment confirm on a real database (inventory-costing AC12).
 * A loss is costed by the engine (FIFO layers or the WAC pool), the journal carries that value, and a journal
 * failure rolls the whole confirm back. The rollback test needs a real transaction, so it runs only when
 * LOCAL_NEON_WS_PORT points at the wsproxy service (CI sets it; see docs/TESTING.md).
 */
const realTx = Boolean(process.env.LOCAL_NEON_WS_PORT)

describe("inventory adjustment costing (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../db.js").db
  let stock: typeof import("../stock-movement/index.js").stockMovementService
  let adjustments: typeof import("./index.js").inventoryAdjustmentService
  let accounting: ReturnType<typeof import("../accounting/index.js").getAccountingService>
  let seedDefaults: typeof import("../warehouse/warehouse.defaults.js").seedInventoryDefaults

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../db.js")).db
    stock = (await import("../stock-movement/index.js")).stockMovementService
    adjustments = (await import("./index.js")).inventoryAdjustmentService
    accounting = (await import("../accounting/index.js")).getAccountingService()
    seedDefaults = (await import("../warehouse/warehouse.defaults.js")).seedInventoryDefaults
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  async function arrange(method: "fifo" | "weighted_average") {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db.transaction((tx) => seedDefaults(tx, org.id))
    // A new organization has no chart of accounts in tests (the seed runs once before them).
    await db.transaction(async (tx) => {
      const chart = await accounting.initializeChartOfAccounts(org.id, tx)
      if (!chart.success) throw new Error(`chart failed: ${chart.error}`)
    })
    const [bin] = await db
      .select({ id: warehouseLocations.id, warehouseId: warehouseLocations.warehouseId })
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
    const [shortage] = await db
      .select({ id: inventoryAdjustmentReasons.id })
      .from(inventoryAdjustmentReasons)
      .where(eq(inventoryAdjustmentReasons.code, "COUNT_SHORTAGE"))
      .limit(1)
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
    // The item API makes every inventory tracked item batch tracked, and refuses weighted average for now.
    await db.update(items).set({ inventoryValuationMethod: method, isBatchTracked: false }).where(eq(items.id, item.id))
    const received = await stock.post(owner.id, org.id, {
      type: "purchase",
      lines: [{ itemId: item.id, toLocationId: bin!.id, quantity: "10", cost: { source: "DOCUMENT", totalValueMinor: "1000" } }],
    })
    if (!received.success) throw new Error(`receive failed: ${received.error}`)

    const count = async (countedQuantity: string) => {
      const created = await adjustments.create(owner.id, org.id, {
        date: "2026-11-20",
        warehouseId: bin!.warehouseId,
        reasonId: shortage!.id,
        lines: [{ itemId: item.id, locationId: bin!.id, unitId: unit!.id, countedQuantity }],
      })
      if (!created.success) throw new Error(`create failed: ${created.error}`)
      return created.data.id
    }
    const confirm = (id: string) => adjustments.confirm(owner.id, org.id, id)
    const onHand = async () => {
      const rows = await db
        .select({ qty: inventoryItems.onHandQty })
        .from(inventoryItems)
        .where(and(eq(inventoryItems.orgId, org.id), eq(inventoryItems.itemId, item.id)))
      return rows.reduce((n, r) => n + Number(r.qty), 0)
    }
    const movements = () =>
      db.select({ id: stockMovements.id }).from(stockMovements).where(eq(stockMovements.orgId, org.id))
    const entries = () =>
      db
        .select()
        .from(inventoryCostEntries)
        .where(and(eq(inventoryCostEntries.orgId, org.id), eq(inventoryCostEntries.itemId, item.id)))
        .orderBy(asc(inventoryCostEntries.seq))
    const journalDebit = async (entryId: string) => {
      const lines = await db
        .select({ debit: journalEntryLines.debit })
        .from(journalEntryLines)
        .where(and(eq(journalEntryLines.orgId, org.id), eq(journalEntryLines.journalEntryId, entryId)))
      return lines.reduce((n, l) => n + Number(l.debit ?? 0), 0)
    }
    return { count, confirm, onHand, movements, entries, journalDebit }
  }

  for (const method of ["fifo", "weighted_average"] as const) {
    it(`books a loss at the engine cost, not zero (${method})`, async () => {
      const a = await arrange(method)
      const res = await a.confirm(await a.count("6")) // 4 units lost out of 10 bought for 1000, so 400
      expect(res.success, JSON.stringify(res)).toBe(true)
      if (!res.success) return
      expect(res.data.status).toBe("CONFIRMED")
      expect(res.data.journalEntryId).toBeTruthy()
      expect(await a.journalDebit(res.data.journalEntryId!)).toBe(400)
      expect(await a.onHand()).toBe(6)
      if (method === "weighted_average") {
        // The WAC pool keeps an entry per issue. FIFO consumes layers, which this test does not read.
        const issued = (await a.entries()).filter((e) => e.kind === "ISSUE").reduce((n, e) => n - Number(e.valueDelta), 0)
        expect(issued).toBe(400)
      }
    })
  }

  it.skipIf(!realTx)("rolls the whole confirm back when the journal fails", async () => {
    const a = await arrange("fifo")
    const id = await a.count("6")
    const movementsBefore = (await a.movements()).length
    const entriesBefore = (await a.entries()).length
    vi.spyOn(accounting, "postBusinessEvent").mockResolvedValue({
      success: false,
      error: "ACCOUNTING_FAILED",
      msg: "forced by test",
    } as never)
    const res = await a.confirm(id)
    expect(res).toMatchObject({ success: false, error: "INVENTORY_ADJUSTMENT_JOURNAL_FAILED" })
    expect(await a.onHand()).toBe(10)
    expect((await a.movements()).length).toBe(movementsBefore)
    expect((await a.entries()).length).toBe(entriesBefore)
    vi.restoreAllMocks()
    // Still draft: confirming again after the failure works and books the value.
    const again = await a.confirm(id)
    expect(again.success, JSON.stringify(again)).toBe(true)
  })
})
