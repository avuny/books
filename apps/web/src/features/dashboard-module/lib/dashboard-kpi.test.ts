import { describe, expect, it } from "vitest"
import { changeTone, parseKpi } from "./dashboard-kpi"

describe("parseKpi", () => {
  it("accepts a compared money value", () => {
    expect(
      parseKpi({
        currency: "EGP",
        value: "123456",
        previous: null,
        changeBp: null,
      })
    ).toMatchObject({ value: "123456", previous: null })
  })
  it("rejects a malformed value instead of showing zero", () => {
    expect(
      parseKpi({
        currency: "EGP",
        value: "12.5",
        previous: null,
        changeBp: null,
      })
    ).toBeNull()
    expect(parseKpi({ currency: "EGP" })).toBeNull()
  })
  it("keeps an exact value above the safe integer", () => {
    expect(
      parseKpi({
        currency: "USD",
        value: "9007199254740993123",
        previous: "1",
        changeBp: "5",
      })?.value
    ).toBe("9007199254740993123")
  })
})

describe("changeTone", () => {
  it("is neutral without a base or without change", () => {
    expect(changeTone("income", null)).toBe("neutral")
    expect(changeTone("income", "0")).toBe("neutral")
  })
  it("treats a rise as good for income and bad for expenses", () => {
    expect(changeTone("income", "500")).toBe("good")
    expect(changeTone("expenses", "500")).toBe("bad")
    expect(changeTone("purchases", "-500")).toBe("good")
    expect(changeTone("net_profit", "-1")).toBe("bad")
  })
})
