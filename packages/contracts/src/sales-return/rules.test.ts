import { describe, expect, it } from "vitest"
import { allocationPortions, fitsReturnable, returnableBaseQty, returnedCostMinor, storedQty } from "./rules.js"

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

describe("allocationPortions (SPEC R13, Q8)", () => {
  // A delivery line shipped 5 units as two batch slices: 3 from a layer at 10.00 each, 2 from a layer at 11.00.
  const allocations = [
    { costLayerId: "layer-a", allocatedQty: "3", allocatedValue: 3000 },
    { costLayerId: "layer-b", allocatedQty: "2", allocatedValue: 2200 },
  ]

  it("gives back the layer the returned units actually came from", () => {
    const parts = allocationPortions({ movementQty: "5", allocations, alreadyReturnedQty: "0", returnedQty: "2" })
    expect(parts).toEqual([{ costLayerId: "layer-a", qty: "2", valueMinor: 2000n }])
  })

  it("continues along the same axis when the return is cumulative", () => {
    // Two units of layer A are already back; the next two straddle the boundary: one from A, one from B.
    const parts = allocationPortions({ movementQty: "5", allocations, alreadyReturnedQty: "2", returnedQty: "2" })
    expect(parts).toEqual([
      { costLayerId: "layer-a", qty: "1", valueMinor: 1000n },
      { costLayerId: "layer-b", qty: "1", valueMinor: 1100n },
    ])
  })

  it("returns the whole line as the two layers, exactly what it took", () => {
    const parts = allocationPortions({ movementQty: "5", allocations, alreadyReturnedQty: "0", returnedQty: "5" })
    expect(parts?.reduce((s, p) => s + p.valueMinor, 0n)).toBe(5200n)
  })

  it("puts the remainder on the last portion so the parts add up exactly", () => {
    // 3 units of value 100 split over 3 units of quantity: 33 + 33 + 34.
    const one = [{ costLayerId: "layer-c", allocatedQty: "3", allocatedValue: 100 }]
    const parts = allocationPortions({ movementQty: "3", allocations: one, alreadyReturnedQty: "1", returnedQty: "2" })
    expect(parts?.reduce((s, p) => s + p.valueMinor, 0n)).toBe(67n)
  })

  it("refuses a quantity past the line, and a line whose allocations do not cover it", () => {
    expect(allocationPortions({ movementQty: "5", allocations, alreadyReturnedQty: "4", returnedQty: "2" })).toBeNull()
    expect(allocationPortions({ movementQty: "5", allocations: [allocations[0]!], alreadyReturnedQty: "0", returnedQty: "1" })).toBeNull()
  })
})

describe("storedQty (#825)", () => {
  it("renders a computed quantity in the stored six-decimal shape", () => {
    expect(storedQty("4")).toBe("4.000000")
    expect(storedQty("1.75")).toBe("1.750000")
    expect(storedQty("0")).toBe("0.000000")
  })

  it("leaves a stored quantity as it is", () => {
    expect(storedQty("4.000000")).toBe("4.000000")
  })

  it("keeps a negative quantity negative", () => {
    expect(storedQty("-2.5")).toBe("-2.500000")
  })
})
