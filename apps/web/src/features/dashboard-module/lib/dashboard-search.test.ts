import { describe, expect, it } from "vitest"
import { parseDashboardSearch } from "./dashboard-search"

describe("parseDashboardSearch", () => {
  it("defaults to this month with compare on", () => {
    expect(parseDashboardSearch({})).toEqual({ range: "this_month", compare: true })
  })
  it("keeps a valid preset and compare off", () => {
    expect(parseDashboardSearch({ range: "this_year", compare: "false" })).toEqual({ range: "this_year", compare: false })
    expect(parseDashboardSearch({ range: "last_month", compare: false })).toEqual({ range: "last_month", compare: false })
  })
  it("ignores unknown and custom ranges", () => {
    expect(parseDashboardSearch({ range: "forever" }).range).toBe("this_month")
    expect(parseDashboardSearch({ range: "custom" }).range).toBe("this_month")
  })
})
