import { beforeAll, describe, expect, it } from "vitest"
import { and, eq, inArray, isNull, sql } from "drizzle-orm"
import {
  inventoryCostAllocations,
  inventoryCostEntries,
  inventoryCostLayers,
  inventoryCostPools,
  inventoryItems,
  items,
  stockMovementLines,
  units,
  warehouseLocations,
} from "@avuny/db"
import type {
  CostLedgerResponse,
  InventoryReconciliationResponse,
  ValuationReportResponse,
} from "@avuny/contracts"
import {
  createTestApp,
  createUserWithOrganization,
  expectFailure,
  expectOk,
  type TestApp,
} from "../../../test-support/index.js"

/**
 * Inventory costing reports and reconciliation on a real database (SPEC section 10, AC15).
 * Scenarios post through the real stock movement service, then the reconciliation endpoint must report I1 to I6
 * green. Then each invariant is broken on purpose with a direct SQL write, and the endpoint must name it.
 * Stock movements post no journal in the plain scenarios, so those organizations keep no ledger and
 * I7 is skipped, counted, with the stock value still stated (#1900); once a journal exists the same
 * difference fails I7.
 */
describe("inventory costing reports (integration)", { timeout: 120_000 }, () => {
  let t: TestApp
  let db: typeof import("../../../db.js").db
  let stock: typeof import("../../stock-movement/index.js").stockMovementService
  let accounting: typeof import("../../accounting/index.js").accountingService
  let seedDefaults: typeof import("../../warehouse/warehouse.defaults.js").seedInventoryDefaults

  beforeAll(async () => {
    t = await createTestApp()
    db = (await import("../../../db.js")).db
    stock = (await import("../../stock-movement/index.js")).stockMovementService
    accounting = (await import("../../accounting/index.js")).accountingService
    seedDefaults = (await import("../../warehouse/warehouse.defaults.js")).seedInventoryDefaults
  })

  async function arrange() {
    const { owner, org } = await createUserWithOrganization(t.app)
    await db.transaction((tx) => seedDefaults(tx, org.id))
    // A new organization has no chart of accounts in tests, and posting a journal needs the default mappings.
    await db.transaction(async (tx) => {
      const chart = await accounting.initializeChartOfAccounts(org.id, tx)
      if (!chart.success) throw new Error(`chart failed: ${chart.error}`)
    })
    const [bin] = await db
      .select({ id: warehouseLocations.id, warehouseId: warehouseLocations.warehouseId })
      .from(warehouseLocations)
      .where(
        and(eq(warehouseLocations.orgId, org.id), eq(warehouseLocations.isStockable, true), isNull(warehouseLocations.systemRole))
      )
      .limit(1)
    const [unit] = await db.select({ id: units.id }).from(units).where(isNull(units.orgId)).limit(1)
    const category = expectOk(
      await owner.api.post<{ id: string }>(`/itemCategory/organizations/${org.id}/item-categories`, { json: { name: "Cement" } }),
      201
    )
    const makeItem = async (name: string, method: "fifo" | "weighted_average") => {
      const item = expectOk(
        await owner.api.post<{ id: string }>(`/item/organizations/${org.id}/items`, {
          json: {
            name,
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
      await db.update(items).set({ inventoryValuationMethod: method, isBatchTracked: false }).where(eq(items.id, item.id))
      return item.id
    }
    const wacId = await makeItem("WAC cement", "weighted_average")
    const fifoId = await makeItem("FIFO cement", "fifo")
    const receive = async (itemId: string, quantity: string, valueMinor: string) => {
      const res = await stock.post(owner.id, org.id, {
        type: "purchase",
        lines: [{ itemId, toLocationId: bin!.id, quantity, cost: { source: "DOCUMENT", totalValueMinor: valueMinor } }],
      })
      if (!res.success) throw new Error(`receive failed: ${res.error}`)
      return res.data
    }
    const issue = async (itemId: string, quantity: string) => {
      const res = await stock.post(
        owner.id,
        org.id,
        { type: "sale", lines: [{ itemId, fromLocationId: bin!.id, quantity }] },
        undefined,
        { engineCosted: true }
      )
      if (!res.success) throw new Error(`issue failed: ${res.error}`)
      return res.data
    }
    /** A purchase-receipt-sourced movement plus its goods_receipt journal, as the real flow posts them (I5). */
    const receiveWithJournal = async (itemId: string, quantity: string, valueMinor: string, journalValueMinor?: string) => {
      const sourceId = crypto.randomUUID()
      const res = await stock.post(owner.id, org.id, {
        type: "purchase",
        sourceType: "purchase_receipt",
        sourceId,
        sourceRef: "RCPT-TEST",
        lines: [{ itemId, toLocationId: bin!.id, quantity, cost: { source: "DOCUMENT", totalValueMinor: valueMinor } }],
      })
      if (!res.success) throw new Error(`receive failed: ${res.error}`)
      const journal = await accounting.postBusinessEvent(owner.id, org.id, {
        event: "goods_receipt",
        goodsMinor: journalValueMinor ?? valueMinor,
        sourceId,
        sourceRef: "RCPT-TEST",
        date: "2026-01-15",
      })
      if (!journal.success) throw new Error(`journal failed: ${journal.error}`)
      return { movement: res.data, sourceId }
    }
    /** A purchase-return-sourced issue plus its supplier_return_goods journal at the engine value (I5). */
    const returnWithJournal = async (itemId: string, quantity: string) => {
      const sourceId = crypto.randomUUID()
      const res = await stock.post(
        owner.id,
        org.id,
        { type: "purchase_return", sourceType: "purchase_return", sourceId, sourceRef: "RET-TEST", lines: [{ itemId, fromLocationId: bin!.id, quantity }] },
        undefined,
        { engineCosted: true }
      )
      if (!res.success) throw new Error(`return failed: ${res.error}`)
      const lines = await db
        .select({ id: stockMovementLines.id })
        .from(stockMovementLines)
        .where(and(eq(stockMovementLines.orgId, org.id), eq(stockMovementLines.movementId, res.data.id)))
      const entries = await db
        .select({ v: inventoryCostEntries.valueDelta })
        .from(inventoryCostEntries)
        .where(
          and(
            eq(inventoryCostEntries.orgId, org.id),
            inArray(inventoryCostEntries.movementLineId, lines.map((l) => l.id)),
            eq(inventoryCostEntries.kind, "ISSUE")
          )
        )
      const cost = entries.reduce((sum, e) => sum - BigInt(e.v), 0n)
      const journal = await accounting.postBusinessEvent(owner.id, org.id, {
        event: "supplier_return_goods",
        inventoryCostMinor: cost.toString(),
        sourceId,
        sourceRef: "RET-TEST",
        date: "2026-01-16",
      })
      if (!journal.success) throw new Error(`journal failed: ${journal.error}`)
      return { movement: res.data, sourceId }
    }
    const base = `/inventoryCosting/organizations/${org.id}/inventory-costing`
    const reconcile = async () => expectOk(await owner.api.get<InventoryReconciliationResponse>(`${base}/reconciliation`), 200)
    return { owner, org, bin: bin!, wacId, fifoId, receive, issue, receiveWithJournal, returnWithJournal, base, reconcile }
  }

  const failing = (r: InventoryReconciliationResponse) => r.invariants.filter((i) => i.status === "fail").map((i) => i.id)

  async function scenario() {
    const a = await arrange()
    await a.receive(a.wacId, "10", "1000")
    await a.receive(a.wacId, "5", "650")
    await a.issue(a.wacId, "4")
    const toReverse = await a.receive(a.wacId, "3", "300")
    await stock.reverse(a.owner.id, a.org.id, toReverse.id)
    await a.receive(a.fifoId, "10", "2000")
    await a.receive(a.fifoId, "10", "2400")
    await a.issue(a.fifoId, "12")
    return a
  }

  it("rejects anonymous requests and another organization's owner", async () => {
    const a = await arrange()
    const other = await createUserWithOrganization(t.app)
    expectFailure(await t.anonymous.get(`${a.base}/reconciliation`), 401)
    for (const path of ["reconciliation", "valuation", "ledger", "legacy-review"]) {
      const res = await other.owner.api.get(`${a.base}/${path}`)
      expect([403, 404]).toContain(res.status)
      expect(res.body?.success).toBe(false)
    }
  })

  it("an empty organization reconciles clean", async () => {
    const a = await arrange()
    const r = await a.reconcile()
    expect(r.ok).toBe(true)
    expect(r.invariants.map((i) => i.id)).toEqual(["I1", "I2", "I3", "I4", "I5", "I6", "I7"])
    expect(r.ledger).toMatchObject({ inventoryAccountMinor: "0", poolValueMinor: "0", layerValueMinor: "0", differenceMinor: "0" })
  })

  it("after receipts, issues and a reversal, I1 to I6 hold; I7 is skipped, counted, while the organization keeps no ledger (#1900)", async () => {
    const a = await scenario()
    const r = await a.reconcile()
    expect(failing(r)).toEqual([])
    for (const id of ["I1", "I2", "I3", "I4", "I5", "I6"]) {
      expect(r.invariants.find((i) => i.id === id)).toMatchObject({ status: "pass", offenderCount: 0 })
    }
    // No journal entries in this organization's history: I7 does not apply, the skip is counted,
    // and the unjournalled stock value is still stated in the ledger detail.
    expect(r.invariants.find((i) => i.id === "I7")).toMatchObject({ status: "pass", offenderCount: 0, skippedCount: 1 })
    const stockValue = Number(r.ledger.poolValueMinor) + Number(r.ledger.layerValueMinor)
    expect(stockValue).toBeGreaterThan(0)
    expect(r.ledger.differenceMinor).toBe(String(-stockValue))
    // Once the organization keeps a ledger, the same unjournalled stock value is a real imbalance
    // and I7 fails on it: scope follows the journal history, not the accounting module switch.
    await a.receiveWithJournal(a.wacId, "1", "100")
    const withLedger = await a.reconcile()
    expect(failing(withLedger)).toEqual(["I7"])
    expect(withLedger.invariants.find((i) => i.id === "I7")).toMatchObject({ status: "fail", offenderCount: 1, skippedCount: 0 })
  })

  it("valuation reports each item, filters by method and warehouse, and replays a past date", async () => {
    const a = await scenario()
    const all = expectOk(await a.owner.api.get<ValuationReportResponse>(`${a.base}/valuation`), 200)
    const wac = all.rows.find((x) => x.itemId === a.wacId)!
    const fifo = all.rows.find((x) => x.itemId === a.fifoId)!
    expect(wac).toMatchObject({ method: "weighted_average", qty: "11.000000", valueMinor: "1210" })
    expect(fifo).toMatchObject({ method: "fifo", qty: "8.000000" })
    expect(fifo.warehouseId).toBe(a.bin.warehouseId)
    // 12 of 20 units issued FIFO: 10 at 200 + 2 at 240 leaves 8 at 240 = 1920
    expect(fifo.valueMinor).toBe("1920")
    expect(all.totalValueMinor).toBe(String(1210 + 1920))

    const onlyFifo = expectOk(await a.owner.api.get<ValuationReportResponse>(`${a.base}/valuation?method=fifo`), 200)
    expect(onlyFifo.rows.map((x) => x.itemId)).toEqual([a.fifoId])
    const byWarehouse = expectOk(
      await a.owner.api.get<ValuationReportResponse>(`${a.base}/valuation?warehouseId=${a.bin.warehouseId}`),
      200
    )
    expect(byWarehouse.rows.every((x) => x.method === "fifo")).toBe(true)

    const past = expectOk(await a.owner.api.get<ValuationReportResponse>(`${a.base}/valuation?asOf=2000-01-01`), 200)
    expect(past.rows).toEqual([])
    const today = new Date().toISOString().slice(0, 10)
    const now = expectOk(await a.owner.api.get<ValuationReportResponse>(`${a.base}/valuation?asOf=${today}`), 200)
    expect(now.rows.map((x) => [x.itemId, x.qty, x.valueMinor]).sort()).toEqual(
      all.rows.map((x) => [x.itemId, x.qty, x.valueMinor]).sort()
    )
  })

  it("the cost ledger lists pool entries newest first and filters by kind", async () => {
    const a = await scenario()
    const all = expectOk(await a.owner.api.get<CostLedgerResponse>(`${a.base}/ledger?itemId=${a.wacId}`), 200)
    // receipt, receipt, issue, receipt, reversal
    expect(all.total).toBe(5)
    expect(all.items.map((e) => e.kind).sort()).toEqual(["ISSUE", "RECEIPT", "RECEIPT", "RECEIPT", "REVERSAL_OUT"].sort())
    const issues = expectOk(await a.owner.api.get<CostLedgerResponse>(`${a.base}/ledger?itemId=${a.wacId}&kind=ISSUE`), 200)
    expect(issues.total).toBe(1)
    expect(issues.items[0]).toMatchObject({ valueDeltaMinor: "-440", isZeroCost: false })
    const zero = expectOk(await a.owner.api.get<CostLedgerResponse>(`${a.base}/ledger?zeroCostOnly=true`), 200)
    expect(zero.total).toBe(0)
    const paged = expectOk(await a.owner.api.get<CostLedgerResponse>(`${a.base}/ledger?itemId=${a.wacId}&limit=2&offset=4`), 200)
    expect(paged.items).toHaveLength(1)
    expect(paged.total).toBe(5)
  })

  describe("each invariant names a deliberate break", () => {
    const only = (r: InventoryReconciliationResponse, id: string) => r.invariants.find((i) => i.id === id)!

    it("I1: stock on hand that the pool does not have", async () => {
      const a = await scenario()
      await db
        .update(inventoryItems)
        .set({ onHandQty: sql`${inventoryItems.onHandQty} + 1` })
        .where(and(eq(inventoryItems.orgId, a.org.id), eq(inventoryItems.itemId, a.wacId)))
      const r = await a.reconcile()
      expect(only(r, "I1")).toMatchObject({ status: "fail", offenderCount: 1 })
      expect(only(r, "I1").offenders[0]!.ref).toBe(a.wacId)
      expect(only(r, "I2").status).toBe("pass")
    })

    it("I1 (FIFO): layer quantity that differs from stock on hand", async () => {
      const a = await scenario()
      await db
        .update(inventoryCostLayers)
        .set({ remainingQty: sql`${inventoryCostLayers.remainingQty} - 1` })
        .where(and(eq(inventoryCostLayers.orgId, a.org.id), eq(inventoryCostLayers.itemId, a.fifoId), sql`${inventoryCostLayers.remainingQty} > 1`))
      const r = await a.reconcile()
      expect(only(r, "I1")).toMatchObject({ status: "fail" })
      expect(only(r, "I1").offenders[0]!.detail.kind).toBe("fifo")
    })

    it("I2: pool value that differs from its entries", async () => {
      const a = await scenario()
      await db
        .update(inventoryCostPools)
        .set({ totalValue: sql`${inventoryCostPools.totalValue} + 5` })
        .where(and(eq(inventoryCostPools.orgId, a.org.id), eq(inventoryCostPools.itemId, a.wacId)))
      const r = await a.reconcile()
      expect(only(r, "I2")).toMatchObject({ status: "fail", offenderCount: 1 })
      expect(only(r, "I2").offenders[0]!.detail).toMatchObject({ poolValue: "1215", entryValue: "1210" })
    })

    it("I3: a bad snapshot on an entry, and a gap in seq", async () => {
      const a = await scenario()
      await db
        .update(inventoryCostEntries)
        .set({ valueAfter: sql`${inventoryCostEntries.valueAfter} + 1` })
        .where(and(eq(inventoryCostEntries.orgId, a.org.id), eq(inventoryCostEntries.itemId, a.wacId), eq(inventoryCostEntries.seq, 2)))
      let r = await a.reconcile()
      expect(only(r, "I3")).toMatchObject({ status: "fail" })
      expect(only(r, "I3").offenders.some((o) => o.detail.problem === "ENTRY")).toBe(true)

      const b = await scenario()
      await db
        .update(inventoryCostEntries)
        .set({ seq: 99 })
        .where(and(eq(inventoryCostEntries.orgId, b.org.id), eq(inventoryCostEntries.itemId, b.wacId), eq(inventoryCostEntries.seq, 5)))
      r = await b.reconcile()
      expect(only(r, "I3").offenders.some((o) => o.detail.problem === "SEQ")).toBe(true)
    })

    it("I4: a value-in line that lost its cost layer", async () => {
      const a = await scenario()
      const [layer] = await db
        .select({ id: inventoryCostLayers.id })
        .from(inventoryCostLayers)
        .where(and(eq(inventoryCostLayers.orgId, a.org.id), eq(inventoryCostLayers.itemId, a.fifoId), eq(inventoryCostLayers.remainingQty, "8.000000")))
        .limit(1)
      expect(layer).toBeDefined()
      await db.delete(inventoryCostAllocations).where(eq(inventoryCostAllocations.costLayerId, layer!.id))
      await db.delete(inventoryCostLayers).where(eq(inventoryCostLayers.id, layer!.id))
      const r = await a.reconcile()
      expect(only(r, "I4")).toMatchObject({ status: "fail", offenderCount: 1 })
    })

    it("I6: a reversal that does not cancel the original quantity", async () => {
      const a = await scenario()
      await db
        .update(inventoryCostEntries)
        .set({ qtyDelta: "-2.000000" })
        .where(and(eq(inventoryCostEntries.orgId, a.org.id), eq(inventoryCostEntries.itemId, a.wacId), eq(inventoryCostEntries.kind, "REVERSAL_OUT")))
      const r = await a.reconcile()
      expect(only(r, "I6")).toMatchObject({ status: "fail", offenderCount: 1 })
    })
  })

  it("I5: journaled purchase receipts and a purchase return reconcile clean", async () => {
    const a = await arrange()
    await a.receiveWithJournal(a.wacId, "10", "1000")
    await a.receiveWithJournal(a.fifoId, "5", "2000")
    await a.returnWithJournal(a.wacId, "4")
    const r = await a.reconcile()
    expect(r.invariants.find((i) => i.id === "I5")).toMatchObject({ status: "pass", offenderCount: 0 })
  })

  it("I5: a journal that does not match the engine is named, and a reversed source drops out", async () => {
    const a = await arrange()
    const bad = await a.receiveWithJournal(a.wacId, "10", "1000", "1001")
    let r = await a.reconcile()
    expect(r.invariants.find((i) => i.id === "I5")).toMatchObject({ status: "fail", offenderCount: 1 })
    expect(r.invariants.find((i) => i.id === "I5")!.offenders.some((o) => o.ref === bad.sourceId)).toBe(true)
    await stock.reverse(a.owner.id, a.org.id, bad.movement.id)
    r = await a.reconcile()
    expect(r.invariants.find((i) => i.id === "I5")).toMatchObject({ status: "pass", offenderCount: 0 })
  })

  it("the scheduled check states all-checked over a varied multi-org fixture (#1640)", async () => {
    const { getInventoryCostingReports } = await import("./deps.js")
    // Varied disposable fixture: a clean organization with journalled WAC and FIFO receipts (every
    // invariant has work and passes), a broken organization whose pool total no longer equals its
    // entries (I2), and an organization with no cost records, which is not eligible at all.
    const clean = await arrange()
    await clean.receiveWithJournal(clean.wacId, "10", "1000")
    await clean.receiveWithJournal(clean.fifoId, "5", "2000")
    const broken = await scenario()
    await db
      .update(inventoryCostPools)
      .set({ totalValue: sql`${inventoryCostPools.totalValue} + 1` })
      .where(and(eq(inventoryCostPools.orgId, broken.org.id), eq(inventoryCostPools.itemId, broken.wacId)))
    const noCostRecords = await arrange()
    // #1918: an organization that holds stock value but has never posted a journal. I7 cannot compare
    // it against anything, so it is out of scope - and the run has to say so, with the reason, rather
    // than leaving it absent and letting a reader read the absence as clean.
    const noLedger = await arrange()
    await noLedger.receive(noLedger.wacId, "3", "900")
    const out = await getInventoryCostingReports().checkAllOrganizations()
    // The test database is shared, so the exact eligible count belongs to the whole suite; the state
    // and the remaining count are this run's own, and both fixture organizations with cost records
    // are inside the checked count.
    expect(out.state).toBe("all-checked")
    expect(out.remaining).toBe(0)
    expect(out.checked).toBeGreaterThanOrEqual(2)
    expect(out.failedInvariants).toEqual([])
    const mine = out.failing.find((f) => f.orgId === broken.org.id)
    expect(mine?.invariants).toContain("I2")
    expect(out.failing.some((f) => f.orgId === clean.org.id)).toBe(false)
    expect(out.failing.some((f) => f.orgId === noCostRecords.org.id)).toBe(false)
    const skipped = out.skipped.find((sk) => sk.orgId === noLedger.org.id)
    expect(skipped?.invariant).toBe("I7")
    expect(skipped?.reason).toContain("no journal entries")
    expect(out.skipped.some((sk) => sk.orgId === clean.org.id)).toBe(false)
  })
})
