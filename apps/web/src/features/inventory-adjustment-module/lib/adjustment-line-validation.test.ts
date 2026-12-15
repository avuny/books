import { describe, expect, it } from "vitest"
import {
  formatUnitCostMinor,
  hasDirectionMismatch,
  isBatchMissing,
} from "./adjustment-line-validation"

describe("hasDirectionMismatch", () => {
  it("flags a surplus counted below system (#1530 item 2)", () => {
    expect(hasDirectionMismatch("INCREASE", "5", "20")).toBe(true)
  })

  it("flags a shortage counted above system (mirror case)", () => {
    expect(hasDirectionMismatch("DECREASE", "25", "20")).toBe(true)
  })

  it("accepts a surplus above and a shortage below system", () => {
    expect(hasDirectionMismatch("INCREASE", "25", "20")).toBe(false)
    expect(hasDirectionMismatch("DECREASE", "5", "20")).toBe(false)
  })

  it("treats a zero difference and an unloaded snapshot as no mismatch", () => {
    expect(hasDirectionMismatch("INCREASE", "20", "20")).toBe(false)
    expect(hasDirectionMismatch("DECREASE", "20", "20")).toBe(false)
    expect(hasDirectionMismatch("INCREASE", "5", undefined)).toBe(false)
    expect(hasDirectionMismatch("DECREASE", "5", null)).toBe(false)
  })
})

describe("isBatchMissing", () => {
  it("blocks confirm for a batch-tracked line with no batch", () => {
    expect(
      isBatchMissing({ itemId: "item-1", batchId: null, batchTracked: true })
    ).toBe(true)
    expect(
      isBatchMissing({ itemId: "item-1", batchId: "", batchRequired: true })
    ).toBe(true)
  })

  it("clears once a batch is selected", () => {
    expect(
      isBatchMissing({
        itemId: "item-1",
        batchId: "batch-1",
        batchTracked: true,
        batchRequired: true,
      })
    ).toBe(false)
  })

  it("does not block non-tracked items or blank lines", () => {
    expect(isBatchMissing({ itemId: "item-1", batchId: null })).toBe(false)
    expect(isBatchMissing({ itemId: "", batchTracked: true })).toBe(false)
  })
})

describe("formatUnitCostMinor", () => {
  it("displays minor units as a formatted amount (#1530 item 3)", () => {
    expect(formatUnitCostMinor("19750")).toBe("197.50")
    expect(formatUnitCostMinor("0")).toBe("0.00")
    expect(formatUnitCostMinor(123456)).toBe("1,234.56")
  })

  it("returns null for an empty or invalid cost", () => {
    expect(formatUnitCostMinor("")).toBeNull()
    expect(formatUnitCostMinor(null)).toBeNull()
    expect(formatUnitCostMinor(undefined)).toBeNull()
    expect(formatUnitCostMinor("abc")).toBeNull()
  })
})
