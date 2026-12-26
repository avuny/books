import { describe, expect, it } from "vitest"
import {
  isValidCustomRange,
  parseDashboardSearch,
  widgetRangeInput,
} from "./dashboard-search"

describe("parseDashboardSearch", () => {
  it("defaults to this month with compare on", () => {
    expect(parseDashboardSearch({})).toEqual({
      range: "this_month",
      compare: true,
    })
  })
  it("keeps a valid preset and compare off", () => {
    expect(
      parseDashboardSearch({ range: "this_year", compare: "false" })
    ).toEqual({ range: "this_year", compare: false })
    expect(
      parseDashboardSearch({ range: "last_month", compare: false })
    ).toEqual({ range: "last_month", compare: false })
  })
  it("ignores unknown ranges and custom without valid dates", () => {
    expect(parseDashboardSearch({ range: "forever" }).range).toBe("this_month")
    expect(parseDashboardSearch({ range: "custom" }).range).toBe("this_month")
    expect(
      parseDashboardSearch({
        range: "custom",
        from: "2026-02-30",
        to: "2026-03-01",
      }).range
    ).toBe("this_month")
    expect(
      parseDashboardSearch({
        range: "custom",
        from: "2026-03-02",
        to: "2026-03-01",
      }).range
    ).toBe("this_month")
  })
  it("keeps a valid custom range and drops dates from presets", () => {
    expect(
      parseDashboardSearch({
        range: "custom",
        from: "2026-01-01",
        to: "2026-03-31",
      })
    ).toEqual({
      range: "custom",
      compare: true,
      from: "2026-01-01",
      to: "2026-03-31",
    })
    expect(
      parseDashboardSearch({
        range: "this_year",
        from: "2026-01-01",
        to: "2026-03-31",
      })
    ).toEqual({ range: "this_year", compare: true })
  })
  it("enforces the 24 month limit like the server", () => {
    expect(isValidCustomRange("2024-01-01", "2025-12-31")).toBe(true)
    expect(isValidCustomRange("2024-01-01", "2026-01-01")).toBe(false)
  })
  it("sends dates only for custom", () => {
    expect(widgetRangeInput({ range: "this_month", compare: true })).toEqual({
      range: "this_month",
      compare: "true",
    })
    expect(
      widgetRangeInput({
        range: "custom",
        compare: false,
        from: "2026-01-01",
        to: "2026-01-31",
      })
    ).toEqual({
      range: "custom",
      compare: "false",
      from: "2026-01-01",
      to: "2026-01-31",
    })
  })
})
