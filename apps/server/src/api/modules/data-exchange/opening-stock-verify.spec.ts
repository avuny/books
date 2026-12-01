import { describe, expect, it } from "vitest"
import { summarize, verifyOpeningStock, type PostedJournal, type PostedOpening, type VerifyRow } from "./opening-stock-verify.js"

const row = (over: Partial<VerifyRow> = {}): VerifyRow => ({ rowNo: 1, sourceId: "s1", itemId: "i1", locationId: "l1", quantity: "10", unitId: null, unitCost: "500", ...over })
const journal = (over: Partial<PostedJournal> = {}): PostedJournal => ({ status: "POSTED", totalDebit: 5000n, totalCredit: 5000n, inventoryDebit: 5000n, equityCredit: 5000n, ...over })
const posted = (over: Partial<PostedOpening> = {}): PostedOpening => ({
  stock: { lines: [{ itemId: "i1", locationId: "l1", warehouseId: "w1", quantity: "10", valueMinor: 5000n }] },
  journal: journal(),
  ...over,
})
const run = (r: VerifyRow, p?: PostedOpening) => verifyOpeningStock([r], new Map(p ? [[r.sourceId, p]] : []))
const by = (lines: ReturnType<typeof run>, check: string) => lines.find((l) => l.check === check)!

describe("verifyOpeningStock", () => {
  it("passes quantity, value and ledger, per item and warehouse", () => {
    const lines = run(row(), posted())
    expect(lines.map((l) => [l.check, l.state])).toEqual([["QUANTITY", "PASSED"], ["VALUE", "PASSED"], ["LEDGER", "PASSED"]])
    expect(lines[0]).toMatchObject({ itemId: "i1", warehouseId: "w1", locationId: "l1" })
    expect(summarize(lines).status).toBe("PASSED")
  })
  it("flags a value mismatch and a quantity mismatch separately", () => {
    const p = posted({ stock: { lines: [{ itemId: "i1", locationId: "l1", warehouseId: "w1", quantity: "9", valueMinor: 4500n }] }, journal: journal({ totalDebit: 4500n, totalCredit: 4500n, inventoryDebit: 4500n, equityCredit: 4500n }) })
    const lines = run(row(), p)
    expect(by(lines, "QUANTITY")).toMatchObject({ state: "MISMATCH", expected: "10", posted: "9" })
    expect(by(lines, "VALUE")).toMatchObject({ state: "MISMATCH", expected: "5000", posted: "4500" })
    expect(by(lines, "LEDGER").state).toBe("PASSED")
    expect(summarize(lines).status).toBe("MISMATCH")
  })
  it("allows one minor unit of rounding on value", () => {
    const p = posted({ stock: { lines: [{ itemId: "i1", locationId: "l1", warehouseId: "w1", quantity: "10", valueMinor: 5001n }] }, journal: journal({ totalDebit: 5001n, totalCredit: 5001n, inventoryDebit: 5001n, equityCredit: 5001n }) })
    expect(by(run(row(), p), "VALUE").state).toBe("PASSED")
  })
  it("a missing posting is a mismatch and its ledger is not verified, never passed", () => {
    const lines = run(row())
    expect(lines.map((l) => [l.check, l.state, l.reason])).toEqual([["QUANTITY", "MISMATCH", "NOT_POSTED"], ["VALUE", "MISMATCH", "NOT_POSTED"], ["LEDGER", "NOT_VERIFIED", "NO_STOCK_POSTING"]])
  })
  it("a row in another unit has quantity NOT_VERIFIED, value still compared", () => {
    const lines = run(row({ unitId: "u-box" }), posted())
    expect(by(lines, "QUANTITY")).toMatchObject({ state: "NOT_VERIFIED", reason: "UNIT_NOT_CONVERTED" })
    expect(by(lines, "VALUE").state).toBe("PASSED")
    expect(summarize(lines).status).toBe("NOT_VERIFIED")
  })
  it("flags posting to another item or location", () => {
    const p = posted({ stock: { lines: [{ itemId: "i2", locationId: "l1", warehouseId: "w1", quantity: "10", valueMinor: 5000n }] } })
    expect(by(run(row(), p), "QUANTITY")).toMatchObject({ state: "MISMATCH", reason: "ITEM_OR_LOCATION_DIFFERS" })
  })
  it("verifies the journal exactly against the stock value", () => {
    expect(by(run(row(), posted({ journal: null })), "LEDGER")).toMatchObject({ state: "MISMATCH", reason: "JOURNAL_MISSING" })
    expect(by(run(row(), posted({ journal: journal({ status: "REVERSED" }) })), "LEDGER")).toMatchObject({ state: "MISMATCH", reason: "JOURNAL_REVERSED" })
    expect(by(run(row(), posted({ journal: journal({ status: "DRAFT" }) })), "LEDGER")).toMatchObject({ state: "NOT_VERIFIED", reason: "JOURNAL_NOT_POSTED" })
    expect(by(run(row(), posted({ journal: journal({ totalDebit: 4999n }) })), "LEDGER")).toMatchObject({ state: "MISMATCH", reason: "JOURNAL_AMOUNT_DIFFERS" })
  })
  it("an account that differs from today's mapping is NOT_VERIFIED, a missing mapping too", () => {
    expect(by(run(row(), posted({ journal: journal({ inventoryDebit: 0n }) })), "LEDGER")).toMatchObject({ state: "NOT_VERIFIED", reason: "ACCOUNT_DIFFERS_FROM_MAPPING" })
    expect(by(run(row(), posted({ journal: journal({ inventoryDebit: null, equityCredit: null }) })), "LEDGER")).toMatchObject({ state: "NOT_VERIFIED", reason: "ACCOUNT_MAPPING_MISSING" })
  })
  it("zero value posts no journal entry and that is expected", () => {
    const zero = posted({ stock: { lines: [{ itemId: "i1", locationId: "l1", warehouseId: "w1", quantity: "10", valueMinor: 0n }] }, journal: null })
    expect(by(run(row({ unitCost: "0" }), zero), "LEDGER")).toMatchObject({ state: "PASSED" })
  })
  it("an unreadable file value is NOT_VERIFIED, not a pass", () => {
    const lines = run(row({ unitCost: "abc" }), posted())
    expect(by(lines, "VALUE")).toMatchObject({ state: "NOT_VERIFIED", reason: "UNREADABLE_FILE_VALUE" })
  })
  it("nothing to check is NOT_VERIFIED", () => {
    expect(summarize([]).status).toBe("NOT_VERIFIED")
  })
})
