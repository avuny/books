import { describe, expect, it } from "vitest"

import { currencyDigits, majorToMinorCost } from "./money"

describe("currencyDigits", () => {
  it("resolves the exponent from Intl, defaults to 2", () => {
    expect(currencyDigits("USD")).toBe(2)
    expect(currencyDigits("EGP")).toBe(2)
    expect(currencyDigits("JPY")).toBe(0)
    expect(currencyDigits("KWD")).toBe(3)
    expect(currencyDigits("NOT-A-CURRENCY")).toBe(2)
  })
})

describe("majorToMinorCost", () => {
  it("shifts whole and decimal costs by the exponent", () => {
    expect(majorToMinorCost("12.50", 2)).toBe("1250")
    expect(majorToMinorCost("5", 2)).toBe("500")
    expect(majorToMinorCost("0", 2)).toBe("0")
    expect(majorToMinorCost("12.50", 0)).toBe("12.50")
    expect(majorToMinorCost("5.5", 3)).toBe("5500")
  })

  it("keeps a 6-decimal cost exact (decimal minor units)", () => {
    expect(majorToMinorCost("0.123456", 2)).toBe("12.3456")
    expect(majorToMinorCost("5.555", 2)).toBe("555.5")
  })

  it("rejects anything that is not a plain non-negative decimal", () => {
    expect(majorToMinorCost("abc", 2)).toBeNull()
    expect(majorToMinorCost("-1", 2)).toBeNull()
    expect(majorToMinorCost("1e3", 2)).toBeNull()
    expect(majorToMinorCost("1.2.3", 2)).toBeNull()
  })
})
