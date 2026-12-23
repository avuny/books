import { describe, expect, it } from "vitest"
import {
  costFieldsForDirection,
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

  // #1618: an item stored as batch-tracked on a tenant without the batch module. The server answers
  // `batchRequired: false` for those lines and posts them without a batch, so the screen must not
  // keep blocking a confirm it would now accept.
  it("lets the snapshot's batchRequired false clear a stored batch-tracked flag (#1618)", () => {
    expect(
      isBatchMissing({
        itemId: "item-1",
        batchId: null,
        batchTracked: true,
        batchRequired: false,
      })
    ).toBe(false)
  })

  it("still blocks when the snapshot answers batchRequired true (#1618)", () => {
    expect(
      isBatchMissing({
        itemId: "item-1",
        batchId: null,
        batchTracked: true,
        batchRequired: true,
      })
    ).toBe(true)
  })

  it("blocks from the stored flag alone until the snapshot answers (#1618)", () => {
    expect(
      isBatchMissing({
        itemId: "item-1",
        batchId: null,
        batchTracked: true,
        batchRequired: undefined,
      })
    ).toBe(true)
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

describe("costFieldsForDirection", () => {
  it("sends no cost on a decrease, however the field was prefilled", () => {
    expect(
      costFieldsForDirection("DECREASE", {
        unitCost: "19750",
        zeroCostReason: "OTHER",
        proposedUnitCost: "19750",
      })
    ).toEqual({ unitCost: null, zeroCostReason: null, proposedUnitCost: null })
  })

  it("keeps the typed cost and proposal on an increase", () => {
    expect(
      costFieldsForDirection("INCREASE", {
        unitCost: " 19750 ",
        zeroCostReason: "OTHER",
        proposedUnitCost: "19750",
      })
    ).toEqual({
      unitCost: "19750",
      zeroCostReason: null,
      proposedUnitCost: "19750",
    })
  })

  it("keeps the reason only for a typed zero on an increase", () => {
    expect(
      costFieldsForDirection("INCREASE", {
        unitCost: "0",
        zeroCostReason: "SAMPLE",
        proposedUnitCost: null,
      })
    ).toEqual({
      unitCost: "0",
      zeroCostReason: "SAMPLE",
      proposedUnitCost: null,
    })
    expect(costFieldsForDirection("INCREASE", {})).toEqual({
      unitCost: null,
      zeroCostReason: null,
      proposedUnitCost: null,
    })
  })
})
