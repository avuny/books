import { describe, expect, it } from "vitest"
import { majorToMinorText } from "./money.js"
import type { NumberFormat } from "./number.js"

const dot: NumberFormat = { decimalSeparator: ".", thousands: "," }
const comma: NumberFormat = { decimalSeparator: ",", thousands: "." }
const val = (raw: string, kind: "amount" | "rate", exp: number, fmt: NumberFormat = dot) => {
  const r = majorToMinorText(raw, kind, exp, fmt)
  return r.ok ? [r.value, r.rounded] : null
}

describe("majorToMinorText", () => {
  it("reads 5 as 5.00, not 0.05", () => {
    expect(val("5", "amount", 2)).toEqual(["500", false])
    expect(val("5", "rate", 2)).toEqual(["500", false])
  })
  it("handles decimals", () => {
    expect(val("5.25", "amount", 2)).toEqual(["525", false])
    expect(val("125.75", "rate", 2)).toEqual(["12575", false])
    expect(val("0", "rate", 2)).toEqual(["0", false])
  })
  it("respects the currency precision", () => {
    expect(val("5", "amount", 0)).toEqual(["5", false])
    expect(val("5.5", "amount", 3)).toEqual(["5500", false])
    expect(val("1,250.5", "amount", 3)).toEqual(["1250500", false])
  })
  it("uses the file's separators and Arabic digits", () => {
    expect(val("1.234,56", "amount", 2, comma)).toEqual(["123456", false])
    expect(val("١٢.٥", "amount", 2)).toEqual(["1250", false])
  })
  it("rounds an amount half up and reports it", () => {
    expect(val("5.005", "amount", 2)).toEqual(["501", true])
    expect(val("5.004", "amount", 2)).toEqual(["500", true])
    expect(val("-5.005", "amount", 2)).toEqual(["-501", true])
    expect(val("5.000", "amount", 2)).toEqual(["500", false])
  })
  it("keeps a per-unit rate exact below one minor unit", () => {
    expect(val("0.125", "rate", 2)).toEqual(["12.5", false])
    expect(val("0.1234567", "rate", 0)).toEqual(["0.123457", true])
  })
  it("rejects text that is not a number", () => {
    expect(val("abc", "amount", 2)).toBeNull()
    expect(val("", "rate", 2)).toBeNull()
  })
})
