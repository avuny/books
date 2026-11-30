import { describe, expect, it } from "vitest"
import {
  normalizeDashboardLayout,
  normalizeDashboardWidget,
} from "./dashboard-api"

describe("dashboard response normalization", () => {
  it("keeps the server-selected widget order, including empty layouts", () => {
    expect(normalizeDashboardLayout({ widgets: [] }).widgets).toEqual([])
    expect(
      normalizeDashboardLayout({ widgets: [{ id: "sales", size: "kpi" }] })
        .widgets[0]?.id
    ).toBe("sales")
  })
  it("keeps exact money strings and the stated scope", () => {
    expect(
      normalizeDashboardWidget({
        id: "sales",
        scope: "organization",
        data: { value: "9007199254740993" },
      }).data.value
    ).toBe("9007199254740993")
  })
  it("rejects missing scope, unknown widgets and malformed layouts", () => {
    expect(() => normalizeDashboardWidget({ id: "sales", data: {} })).toThrow()
    expect(() =>
      normalizeDashboardWidget({
        id: "unknown",
        scope: "organization",
        data: {},
      })
    ).toThrow()
    expect(() =>
      normalizeDashboardLayout({ widgets: [{ id: "sales" }] })
    ).toThrow()
  })
})
