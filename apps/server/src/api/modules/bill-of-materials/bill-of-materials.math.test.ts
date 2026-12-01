import { describe, expect, it } from "vitest"
import {
  divMinorByQty,
  divQty,
  floorDivQty,
  lineValueMinor,
  minorToMajor,
  mulQty,
  priceToMinor,
  scaleMinor,
  withScrap,
} from "./bill-of-materials.math.js"

describe("mulQty / divQty", () => {
  it("multiplies at scale 6 half up", () => {
    expect(mulQty("3", "0.333333")).toBe("0.999999")
    expect(mulQty("2.5", "4")).toBe("10")
    expect(mulQty("1.0000005", "1")).toBe("1.000001")
  })
  it("divides at scale 6 half up", () => {
    expect(divQty("1", "3")).toBe("0.333333")
    expect(divQty("2", "3")).toBe("0.666667")
    expect(divQty("10", "2.5")).toBe("4")
    expect(() => divQty("1", "0")).toThrow()
  })
})

describe("withScrap (R7)", () => {
  it("applies 0, fractional and 100 percent", () => {
    expect(withScrap("10", "0")).toBe("10")
    expect(withScrap("10", "2.5")).toBe("10.25")
    expect(withScrap("10", "100")).toBe("20")
  })
  it("rounds half up at 6 decimals", () => {
    expect(withScrap("1", "33.33")).toBe("1.3333")
    expect(withScrap("3", "0.01")).toBe("3.0003")
  })
})

describe("floorDivQty", () => {
  it("floors to whole units", () => {
    expect(floorDivQty("10", "3")).toBe("3")
    expect(floorDivQty("9.999999", "3")).toBe("3")
    expect(floorDivQty("0.5", "1")).toBe("0")
    expect(floorDivQty("5", "0")).toBe("0")
  })
})

describe("money", () => {
  it("lineValueMinor rounds half up", () => {
    expect(lineValueMinor("2", "1500")).toBe(3000n)
    expect(lineValueMinor("0.5", "1000")).toBe(500n)
    expect(lineValueMinor("1", "0.5")).toBe(1n) // 0.5 -> 1
    expect(lineValueMinor("1", "0.4")).toBe(0n)
    // scale-10 pool cost: 1.5 units at 1234.5678901234 minor/base
    expect(lineValueMinor("1.5", "1234.5678901234")).toBe(1852n) // 1851.8518... -> 1852
  })
  it("priceToMinor converts major at the exponent and back", () => {
    expect(priceToMinor("12.34", 2)).toBe("1234")
    expect(priceToMinor("1", 0)).toBe("1")
    expect(priceToMinor("1.234", 3)).toBe("1234")
    expect(minorToMajor("1234", 2)).toBe("12.34")
    expect(minorToMajor("1", 0)).toBe("1")
  })
  it("scaleMinor and divMinorByQty round half up", () => {
    expect(scaleMinor(1000, "2.5")).toBe(2500n)
    expect(scaleMinor(1001, "0.5")).toBe(501n) // 500.5 -> 501
    expect(divMinorByQty(1000n, "3")).toBe(333n)
    expect(divMinorByQty(1001n, "2")).toBe(501n) // 500.5 -> 501
    expect(divMinorByQty(1000n, "0")).toBe(0n)
  })
})
