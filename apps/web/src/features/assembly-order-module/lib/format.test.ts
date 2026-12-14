import { describe, expect, it } from "vitest"

import { formatCostPerUnit, formatMinor } from "./labels"
import { formatQty } from "./money"

describe("formatMinor", () => {
  it("renders minor units in the organization currency", () => {
    expect(formatMinor("530", "USD", "en")).toBe("$5.30")
  })

  it("keeps a negative amount negative", () => {
    expect(formatMinor("-530", "USD", "en")).toBe("-$5.30")
  })

  it("shows a dash when there is no amount", () => {
    expect(formatMinor(null, "USD", "en")).toBe("—")
  })
})

describe("formatCostPerUnit", () => {
  // The API sends minor units with 6 decimals of a minor unit: "265.000000" is 265 minor units.
  it("reads the value as minor units, not currency units", () => {
    expect(formatCostPerUnit("265.000000", "USD", "en")).toBe("$2.65")
    expect(formatCostPerUnit("270.000000", "USD", "en")).toBe("$2.70")
  })

  it("rounds the sub-minor part to the smallest currency unit", () => {
    expect(formatCostPerUnit("265.400000", "USD", "en")).toBe("$2.65")
    expect(formatCostPerUnit("265.600000", "USD", "en")).toBe("$2.66")
  })

  it("has no cost per unit when the output quantity is zero", () => {
    expect(formatCostPerUnit(null, "USD", "en")).toBe("—")
  })
})

describe("formatQty", () => {
  it("drops the trailing zeros the API pads base quantities with", () => {
    expect(formatQty("12.000000")).toBe("12")
    expect(formatQty("12.500000")).toBe("12.5")
    expect(formatQty(null)).toBe("—")
  })
})
