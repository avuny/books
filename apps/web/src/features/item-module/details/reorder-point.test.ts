import { describe, expect, it } from "vitest"

import { reorderPointText } from "./reorder-point"

describe("reorderPointText", () => {
  it("trims the padded decimal the API sends", () => {
    expect(reorderPointText("50.000000", "Not set")).toBe("50")
    expect(reorderPointText("100.000000", "Not set")).toBe("100")
  })

  it("keeps a fraction a quantity can really have", () => {
    // Trimming zeros, not rounding: 2.500000 is 2.5 and 0.000100 stays 0.0001.
    expect(reorderPointText("2.500000", "Not set")).toBe("2.5")
    expect(reorderPointText("0.000100", "Not set")).toBe("0.0001")
  })

  it("says the item has no reorder point rather than showing zero", () => {
    // formatQuantity answers "0" for null, which would claim a threshold that does not exist.
    expect(reorderPointText(null, "Not set")).toBe("Not set")
    expect(reorderPointText(undefined, "Not set")).toBe("Not set")
    expect(reorderPointText("", "Not set")).toBe("Not set")
  })

  it("passes a real zero through, because a zero reorder point is a choice", () => {
    expect(reorderPointText("0.000000", "Not set")).toBe("0")
  })
})
