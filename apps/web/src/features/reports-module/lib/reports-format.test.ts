import { describe, expect, it } from "vitest"

import {
  barSharePercent,
  formatAmountMinor,
  formatBasisPoints,
  formatHalfUnits,
} from "./reports-format.js"

describe("formatHalfUnits", () => {
  it("renders exact days from half-units", () => {
    expect(formatHalfUnits(0)).toBe("0")
    expect(formatHalfUnits(4)).toBe("2")
    expect(formatHalfUnits(5)).toBe("2.5")
    expect(formatHalfUnits(1)).toBe("0.5")
  })
})

describe("formatBasisPoints", () => {
  it("renders a percent and never fabricates zero for null", () => {
    expect(formatBasisPoints(0)).toBe("0.00%")
    expect(formatBasisPoints(1234)).toBe("12.34%")
    expect(formatBasisPoints(10000)).toBe("100.00%")
    expect(formatBasisPoints(null)).toBe("—")
  })
})

describe("formatAmountMinor", () => {
  it("keeps the exact minor-unit string with its currency", () => {
    expect(formatAmountMinor("9007199254740993123", "EGP")).toBe(
      "9007199254740993123 EGP",
    )
  })
})

describe("barSharePercent", () => {
  it("is bounded and zero-safe", () => {
    expect(barSharePercent(25, 100)).toBe(25)
    expect(barSharePercent(5, 0)).toBe(0)
    expect(barSharePercent(0, 10)).toBe(0)
    expect(barSharePercent(20, 10)).toBe(100)
  })
})
