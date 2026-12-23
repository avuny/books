import { describe, expect, it, vi } from "vitest"
import { fromScaled, reconcileOpeningStock as reconcileAt, toScaled, type FileRow, type PostedTotals } from "./stock-reconciliation.js"
import { createStockReconciliationMethods } from "./stock-reconciliation.service.js"

const row = (o: Partial<FileRow> = {}): FileRow => ({ rowNo: 1, sourceId: "s1", quantity: "10", unitId: null, unitCost: "5", ...o })
const posted = (o: Record<string, PostedTotals>) => new Map(Object.entries(o))
/** Existing cases are written in whole units (exponent 0); the currency cases below pass 2 explicitly. */
const reconcileOpeningStock = (rows: readonly FileRow[], p: ReadonlyMap<string, PostedTotals>, currencyExponent = 0) =>
  reconcileAt(rows, p, currencyExponent)

describe("decimal helpers", () => {
  it("scales and unscales without float", () => {
    expect(toScaled("10")).toBe(10_000_000n)
    expect(toScaled("0.000001")).toBe(1n)
    expect(toScaled("1.1234567")).toBeNull()
    expect(toScaled("-1")).toBeNull()
    expect(toScaled("abc")).toBeNull()
    expect(fromScaled(10_500_000n)).toBe("10.5")
    expect(fromScaled(0n)).toBe("0")
    expect(fromScaled(1n)).toBe("0.000001")
  })
})

describe("reconcileOpeningStock", () => {
  it("matches when quantity and value are as asked (10 x 5 = 50)", () => {
    const r = reconcileOpeningStock([row()], posted({ s1: { quantity: "10.000000", valueMinor: 50n } }))
    expect(r).toMatchObject({ status: "MATCH", rowsChecked: 1, rowsMatched: 1, fileValueMinor: "50", postedValueMinor: "50", quantityComparedRows: 1, mismatchCount: 0 })
    expect(r.fileQuantityCompared).toBe("10")
    expect(r.postedQuantityCompared).toBe("10")
  })
  it("allows one minor unit of rounding per row, not two", () => {
    expect(reconcileOpeningStock([row({ quantity: "3", unitCost: "1.5" })], posted({ s1: { quantity: "3", valueMinor: 5n } })).status).toBe("MATCH")
    const two = reconcileOpeningStock([row()], posted({ s1: { quantity: "10", valueMinor: 52n } }))
    expect(two.status).toBe("MISMATCH")
    expect(two.mismatches[0]).toEqual({ rowNo: 1, field: "VALUE", expected: "50", posted: "52" })
  })
  it("flags a quantity difference", () => {
    const r = reconcileOpeningStock([row()], posted({ s1: { quantity: "9", valueMinor: 50n } }))
    expect(r.mismatches).toEqual([{ rowNo: 1, field: "QUANTITY", expected: "10", posted: "9" }])
    expect(r.rowsMatched).toBe(0)
  })
  it("flags a row with no posting", () => {
    const r = reconcileOpeningStock([row()], posted({}))
    expect(r.mismatches).toEqual([{ rowNo: 1, field: "NOT_POSTED", expected: "50", posted: null }])
    expect(r.status).toBe("MISMATCH")
  })
  it("does not compare the quantity of a row entered in a named unit, and says so", () => {
    const r = reconcileOpeningStock([row({ unitId: "u-ton", quantity: "2", unitCost: "900" })], posted({ s1: { quantity: "2000", valueMinor: 1800n } }))
    expect(r).toMatchObject({ status: "MATCH", quantityComparedRows: 0, quantityNotComparedRows: 1, fileValueMinor: "1800" })
  })
  it("still checks the value of a row in a named unit", () => {
    const r = reconcileOpeningStock([row({ unitId: "u-ton", quantity: "2", unitCost: "900" })], posted({ s1: { quantity: "2000", valueMinor: 1000n } }))
    expect(r.mismatches[0]).toMatchObject({ field: "VALUE", expected: "1800", posted: "1000" })
  })
  it("accepts an explicit zero cost", () => {
    expect(reconcileOpeningStock([row({ unitCost: "0" })], posted({ s1: { quantity: "10", valueMinor: 0n } })).status).toBe("MATCH")
  })
  it("reports an unreadable file value instead of skipping the row", () => {
    const r = reconcileOpeningStock([row({ quantity: "x" })], posted({ s1: { quantity: "10", valueMinor: 50n } }))
    expect(r.mismatches[0]).toMatchObject({ field: "UNREADABLE_FILE_VALUE" })
    expect(r.status).toBe("MISMATCH")
  })
  it("sums totals over rows and counts every mismatch while listing at most 100", () => {
    const rows = Array.from({ length: 150 }, (_, i) => row({ rowNo: i + 1, sourceId: `s${i}` }))
    const r = reconcileOpeningStock(rows, posted({}))
    expect(r.mismatchCount).toBe(150)
    expect(r.mismatchesListed).toBe(100)
    expect(r.fileValueMinor).toBe("7500")
  })
  it("has nothing to compare for an empty job", () => {
    expect(reconcileOpeningStock([], posted({})).status).toBe("NOTHING_TO_COMPARE")
  })
})

const job = (o: Record<string, unknown> = {}) => ({ id: "j1", entity: "item_opening_stock", status: "COMPLETED", ...o }) as never
const dbRow = (o: Record<string, unknown> = {}) => ({ rowNo: 1, status: "DONE", resultId: "s1", input: { quantity: "10", unitCost: "5" }, ...o })
const setup = (o: { job?: unknown; rows?: unknown[]; can?: boolean; reader?: boolean } = {}) => {
  const pages = [o.rows ?? [dbRow()], []]
  const listRowsAfter = vi.fn(async () => pages.shift() ?? [])
  // The service takes the exponent from the organization currency (2 by default), so the posted value is
  // 10 x 5.00 = 5000 minor, not the whole-unit 50 (#2094).
  const reader = vi.fn(async () => new Map([["s1", { quantity: "10", valueMinor: 5000n }]]))
  const methods = createStockReconciliationMethods({
    repo: { listRowsAfter } as never,
    can: async () => o.can !== false,
    loadVisible: async () => ({ ok: true, job: (o.job ?? job()) as never }),
    postedOpeningTotals: o.reader === false ? undefined : reader,
  })
  return { methods, reader, listRowsAfter }
}

describe("getStockReconciliation", () => {
  it("compares the accepted rows with the posted totals", async () => {
    const t = setup()
    const res = await t.methods.getStockReconciliation("u1", "org1", "j1")
    expect(res).toMatchObject({ success: true, data: { status: "MATCH", rowsChecked: 1 } })
    expect(t.reader).toHaveBeenCalledWith("org1", ["s1"])
  })
  it("skips failed rows and rows without a result", async () => {
    const t = setup({ rows: [dbRow({ status: "FAILED" }), dbRow({ rowNo: 2, resultId: null }), dbRow({ rowNo: 3, resultId: "s1" })] })
    const res = (await t.methods.getStockReconciliation("u1", "org1", "j1")) as { data: { rowsChecked: number } }
    expect(res.data.rowsChecked).toBe(1)
  })
  it("refuses another entity, a running or expired job, a missing permission and a missing reader", async () => {
    expect(await setup({ job: job({ entity: "item" }) }).methods.getStockReconciliation("u", "o", "j")).toMatchObject({ success: false, error: "IMPORT_ENTITY_UNSUPPORTED" })
    expect(await setup({ job: job({ status: "PROCESSING" }) }).methods.getStockReconciliation("u", "o", "j")).toMatchObject({ success: false, error: "IMPORT_INVALID_STATE" })
    expect(await setup({ job: job({ status: "EXPIRED" }) }).methods.getStockReconciliation("u", "o", "j")).toMatchObject({ success: false, error: "IMPORT_INVALID_STATE" })
    expect(await setup({ can: false }).methods.getStockReconciliation("u", "o", "j")).toMatchObject({ success: false, error: "DATA_EXCHANGE_FORBIDDEN" })
    expect(await setup({ reader: false }).methods.getStockReconciliation("u", "o", "j")).toMatchObject({ success: false, error: "IMPORT_INVALID_STATE" })
  })
})

describe("reconcileOpeningStock reads the currency exponent (#2094)", () => {
  it("does not report agreement with a posting that stored whole units in a two-decimal currency", () => {
    // 10 x 5 = 50.00 -> 5000 minor. The exponent-0 posting stored 50.
    const r = reconcileOpeningStock([row()], posted({ s1: { quantity: "10.000000", valueMinor: 50n } }), 2)
    expect(r.status).toBe("MISMATCH")
    expect(r).toMatchObject({ fileValueMinor: "5000", postedValueMinor: "50" })
  })

  it("matches a posting in the same minor units", () => {
    const r = reconcileOpeningStock([row()], posted({ s1: { quantity: "10.000000", valueMinor: 5000n } }), 2)
    expect(r).toMatchObject({ status: "MATCH", fileValueMinor: "5000", postedValueMinor: "5000" })
  })
})
