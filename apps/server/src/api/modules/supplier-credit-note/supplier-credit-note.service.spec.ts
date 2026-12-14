import { describe, expect, it } from "vitest"
import { formatSupplierCreditNoteNumber, proRata, scaleQty, taxOf } from "./supplier-credit-note.service.js"

describe("supplier credit note maths", () => {
  it("scales decimal quantities exactly", () => {
    expect(scaleQty("1")).toBe(1_000_000_000_000n)
    expect(scaleQty("0.5")).toBe(500_000_000_000n)
    expect(scaleQty("2.000001")).toBe(2_000_001_000_000n)
  })

  it("pro rata floors and never exceeds the whole", () => {
    expect(proRata(1000n, scaleQty("4"), scaleQty("10"))).toBe(400n)
    expect(proRata(100n, scaleQty("1"), scaleQty("3"))).toBe(33n)
    expect(proRata(100n, scaleQty("3"), scaleQty("3"))).toBe(100n)
    expect(proRata(100n, 0n, 0n)).toBe(0n)
  })

  it("cumulative rounding gives the whole amount once all parts are taken", () => {
    const whole = scaleQty("3")
    let prior = 0n
    let sum = 0n
    for (let i = 0; i < 3; i++) {
      const q = scaleQty("1")
      sum += proRata(100n, prior + q, whole) - proRata(100n, prior, whole)
      prior += q
    }
    expect(sum).toBe(100n)
  })

  it("takes tax at the bill line rate, rounded half up", () => {
    expect(taxOf(1000n, 1400)).toBe(140n)
    expect(taxOf(105n, 1400)).toBe(15n)
    expect(taxOf(100n, 0)).toBe(0n)
  })

  it("formats the number", () => {
    expect(formatSupplierCreditNoteNumber(7)).toBe("SCN-000007")
  })
})
