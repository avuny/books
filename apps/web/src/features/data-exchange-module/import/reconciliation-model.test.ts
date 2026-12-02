import { describe, expect, it } from "vitest"
import type { ReconciliationRun } from "@avuny/contracts"

import { hasTruncatedPassedLines, shortId, sortReconciliationLines } from "./reconciliation-model"

type Line = ReconciliationRun["lines"][number]
const line = (state: Line["state"], rowNo: number, check: Line["check"] = "QUANTITY"): Line =>
  ({ id: `${state}${rowNo}${check}`, state, rowNo, check, itemId: null, warehouseId: null, locationId: null, expected: null, posted: null, reason: null }) as Line

describe("reconciliation model", () => {
  it("puts mismatches first, then not verified, then passed, by row", () => {
    const sorted = sortReconciliationLines([line("PASSED", 1), line("NOT_VERIFIED", 2), line("MISMATCH", 9), line("MISMATCH", 3)])
    expect(sorted.map((l) => `${l.state}${l.rowNo}`)).toEqual(["MISMATCH3", "MISMATCH9", "NOT_VERIFIED2", "PASSED1"])
  })
  it("does not change the input and keeps every line", () => {
    const input = [line("PASSED", 1), line("MISMATCH", 2)]
    expect(sortReconciliationLines(input)).toHaveLength(2)
    expect(input[0]!.state).toBe("PASSED")
  })
  it("detects left out passed lines", () => {
    const run = { passedCount: 600, mismatchCount: 1, notVerifiedCount: 0, linesStored: 501 } as ReconciliationRun
    expect(hasTruncatedPassedLines(run)).toBe(true)
    expect(hasTruncatedPassedLines({ ...run, passedCount: 10, linesStored: 11 })).toBe(false)
  })
  it("shortens ids", () => {
    expect(shortId("12345678-aaaa")).toBe("12345678")
    expect(shortId(null)).toBe("")
  })
})
