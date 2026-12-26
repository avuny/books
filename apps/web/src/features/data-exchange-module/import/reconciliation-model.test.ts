import { describe, expect, it } from "vitest"
import type { ReconciliationRun } from "@avuny/contracts"

import {
  hasTruncatedPassedLines,
  reconciliationAvailability,
  shouldAutoVerify,
  shortId,
  sortReconciliationLines,
} from "./reconciliation-model"

type Line = ReconciliationRun["lines"][number]
const line = (
  state: Line["state"],
  rowNo: number,
  check: Line["check"] = "QUANTITY"
): Line =>
  ({
    id: `${state}${rowNo}${check}`,
    state,
    rowNo,
    check,
    itemId: null,
    warehouseId: null,
    locationId: null,
    expected: null,
    posted: null,
    reason: null,
  }) as Line

describe("reconciliation model", () => {
  it("puts mismatches first, then not verified, then passed, by row", () => {
    const sorted = sortReconciliationLines([
      line("PASSED", 1),
      line("NOT_VERIFIED", 2),
      line("MISMATCH", 9),
      line("MISMATCH", 3),
    ])
    expect(sorted.map((l) => `${l.state}${l.rowNo}`)).toEqual([
      "MISMATCH3",
      "MISMATCH9",
      "NOT_VERIFIED2",
      "PASSED1",
    ])
  })
  it("does not change the input and keeps every line", () => {
    const input = [line("PASSED", 1), line("MISMATCH", 2)]
    expect(sortReconciliationLines(input)).toHaveLength(2)
    expect(input[0]!.state).toBe("PASSED")
  })
  it("detects left out passed lines", () => {
    const run = {
      passedCount: 600,
      mismatchCount: 1,
      notVerifiedCount: 0,
      linesStored: 501,
    } as ReconciliationRun
    expect(hasTruncatedPassedLines(run)).toBe(true)
    expect(
      hasTruncatedPassedLines({ ...run, passedCount: 10, linesStored: 11 })
    ).toBe(false)
  })
  it("shortens ids", () => {
    expect(shortId("12345678-aaaa")).toBe("12345678")
    expect(shortId(null)).toBe("")
  })
  it("shows the panel only for finished or expired opening stock jobs that created rows", () => {
    const j = (over: object) => ({
      entity: "item_opening_stock",
      status: "COMPLETED",
      createdCount: 3,
      ...over,
    })
    expect(reconciliationAvailability(j({}))).toEqual({
      show: true,
      canVerify: true,
    })
    expect(reconciliationAvailability(j({ status: "EXPIRED" }))).toEqual({
      show: true,
      canVerify: false,
    })
    expect(reconciliationAvailability(j({ status: "PROCESSING" })).show).toBe(
      false
    )
    expect(reconciliationAvailability(j({ createdCount: 0 })).show).toBe(false)
    expect(reconciliationAvailability(j({ entity: "items" })).show).toBe(false)
  })
  it("auto verifies once, only small jobs with nothing stored", () => {
    const base = {
      autoVerify: true,
      loaded: true,
      hasRun: false,
      canVerify: true,
      createdCount: 10,
      alreadyTried: false,
    }
    expect(shouldAutoVerify(base)).toBe(true)
    expect(shouldAutoVerify({ ...base, hasRun: true })).toBe(false)
    expect(shouldAutoVerify({ ...base, alreadyTried: true })).toBe(false)
    expect(shouldAutoVerify({ ...base, loaded: false })).toBe(false)
    expect(shouldAutoVerify({ ...base, autoVerify: false })).toBe(false)
    expect(shouldAutoVerify({ ...base, createdCount: 501 })).toBe(false)
    expect(shouldAutoVerify({ ...base, createdCount: 500 })).toBe(true)
  })
})
