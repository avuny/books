import { describe, expect, it } from "vitest"
import { fitsReturnable, returnableBaseQty, returnedCostMinor } from "./rules.js"

describe("returnableBaseQty (SPEC R4)", () => {
  it("is what is left of the delivered quantity", () => {
    expect(returnableBaseQty("10", "4")).toBe("6")
    expect(returnableBaseQty("10", "0")).toBe("10")
  })

  it("is zero once everything came back", () => {
    expect(returnableBaseQty("10", "10")).toBe("0")
  })

  it("never goes negative, even when the stored sum is somehow larger", () => {
    expect(returnableBaseQty("10", "12")).toBe("0")
  })

  it("keeps six decimals", () => {
    expect(returnableBaseQty("2.5", "0.75")).toBe("1.75")
  })
})

describe("fitsReturnable", () => {
  it("accepts exactly what is left and less", () => {
    expect(fitsReturnable("6", "6")).toBe(true)
    expect(fitsReturnable("0.5", "6")).toBe(true)
  })

  it("rejects more than what is left", () => {
    expect(fitsReturnable("6.000001", "6")).toBe(false)
    expect(fitsReturnable("7", "6")).toBe(false)
  })
})

describe("returnedCostMinor (SPEC R13)", () => {
  const line = {
    deliveredBaseQty: "4",
    deliveryCostMinor: "440",
    alreadyReturnedBaseQty: "0",
    alreadyReturnedCostMinor: "0",
  }

  it("worked example 5: 4 delivered at 440, returns of 1 then 3 take 110 and 330", () => {
    expect(returnedCostMinor({ ...line, returnedBaseQty: "1" })).toBe(110n)
    expect(
      returnedCostMinor({ ...line, alreadyReturnedBaseQty: "1", alreadyReturnedCostMinor: "110", returnedBaseQty: "3" })
    ).toBe(330n)
  })

  it("rounds the cumulative target half up, so the last return takes the remainder and the parts add up", () => {
    const three = { deliveredBaseQty: "3", deliveryCostMinor: "100", alreadyReturnedBaseQty: "0", alreadyReturnedCostMinor: "0" }
    const first = returnedCostMinor({ ...three, returnedBaseQty: "1" })
    const second = returnedCostMinor({ ...three, alreadyReturnedBaseQty: "1", alreadyReturnedCostMinor: String(first), returnedBaseQty: "1" })
    const third = returnedCostMinor({ ...three, alreadyReturnedBaseQty: "2", alreadyReturnedCostMinor: String(first! + second!), returnedBaseQty: "1" })
    expect([first, second, third]).toEqual([33n, 34n, 33n])
    expect(first! + second! + third!).toBe(100n)
  })

  it("returns zero for a zero cost line, which is a stated inherited zero", () => {
    expect(returnedCostMinor({ ...line, deliveryCostMinor: "0", returnedBaseQty: "4" })).toBe(0n)
  })

  it("keeps six decimals of quantity without drift", () => {
    const r = returnedCostMinor({
      deliveredBaseQty: "1",
      deliveryCostMinor: "100",
      alreadyReturnedBaseQty: "0.333333",
      alreadyReturnedCostMinor: "33",
      returnedBaseQty: "0.666667",
    })
    expect(r).toBe(67n)
  })

  it("refuses a quantity past what the delivery line carried, and a line already fully given out", () => {
    expect(returnedCostMinor({ ...line, returnedBaseQty: "5" })).toBeNull()
    expect(
      returnedCostMinor({ ...line, alreadyReturnedBaseQty: "4", alreadyReturnedCostMinor: "440", returnedBaseQty: "1" })
    ).toBeNull()
  })
})
