import { describe, expect, it } from "vitest"

import { monthPeriod } from "./usage.js"

describe("monthPeriod", () => {
  it("uses the organization's timezone at the month edge", () => {
    const edge = new Date("2026-12-31T23:30:00Z")
    expect(monthPeriod(edge, "UTC")).toBe("2026-12")
    expect(monthPeriod(edge, "Africa/Cairo")).toBe("2027-01")
  })
})
