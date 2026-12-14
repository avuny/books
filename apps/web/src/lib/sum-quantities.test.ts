import { describe, expect, it } from "vitest"
import { sumQuantities } from "./sum-quantities"

describe("sumQuantities", () => {
  it("adds decimals exactly", () => {
    expect(sumQuantities(["0.1", "0.2"])).toBe("0.3")
    expect(sumQuantities(["100.000000", "2.500000"])).toBe("102.5")
  })
  it("handles empty, missing and negative values", () => {
    expect(sumQuantities([])).toBe("0")
    expect(sumQuantities([undefined, null, "x", "5"])).toBe("5")
    expect(sumQuantities(["-3", "1.5"])).toBe("-1.5")
  })
})
