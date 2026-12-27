import { describe, expect, it } from "vitest"
import { addMonthsUtc, invoiceInterval } from "./checkout.js"

describe("invoiceInterval (open-invoice reuse matching)", () => {
  const start = new Date("2026-12-27T10:00:00.000Z")

  it("derives monthly from a one-month period and yearly from twelve", () => {
    expect(invoiceInterval(start, addMonthsUtc(start, 1))).toBe("monthly")
    expect(invoiceInterval(start, addMonthsUtc(start, 12))).toBe("yearly")
  })

  it("a monthly open invoice never matches a yearly checkout, and vice versa", () => {
    const monthlyOpen = invoiceInterval(start, addMonthsUtc(start, 1))
    const yearlyOpen = invoiceInterval(start, addMonthsUtc(start, 12))
    expect(monthlyOpen).not.toBe("yearly")
    expect(yearlyOpen).not.toBe("monthly")
  })

  it("missing or irregular periods match no interval and are never reused", () => {
    expect(invoiceInterval(null, addMonthsUtc(start, 1))).toBeNull()
    expect(invoiceInterval(start, null)).toBeNull()
    expect(invoiceInterval(null, null)).toBeNull()
    expect(invoiceInterval(start, addMonthsUtc(start, 3))).toBeNull()
    expect(
      invoiceInterval(start, new Date(start.getTime() + 86_400_000))
    ).toBeNull()
  })

  it("clamped month ends still derive (31 Jan + 1 month)", () => {
    const jan31 = new Date("2026-01-31T00:00:00.000Z")
    expect(invoiceInterval(jan31, addMonthsUtc(jan31, 1))).toBe("monthly")
    expect(invoiceInterval(jan31, addMonthsUtc(jan31, 12))).toBe("yearly")
  })
})
