import { describe, expect, it } from "vitest"

import {
  dashboardWidgetIdForHandler,
  widgetSizeSpan,
} from "./mode-dashboard-widgets"

describe("mode dashboard widgets (#622 slice 3)", () => {
  it("maps a catalog handler to its dashboard widget id", () => {
    expect(dashboardWidgetIdForHandler("dashboard.receivables")).toBe(
      "receivables"
    )
    expect(dashboardWidgetIdForHandler("dashboard.cash-on-hand")).toBe(
      "cash_on_hand"
    )
    expect(dashboardWidgetIdForHandler("dashboard.hr-headcount")).toBe(
      "hr_headcount"
    )
  })

  it("returns null for a handler this client does not know", () => {
    expect(dashboardWidgetIdForHandler("dashboard.retired-widget")).toBeNull()
    expect(dashboardWidgetIdForHandler("pos.register")).toBeNull()
    expect(dashboardWidgetIdForHandler("")).toBeNull()
  })

  it("spans the grid by assigned size", () => {
    expect(widgetSizeSpan("kpi")).toContain("xl:col-span-3")
    expect(widgetSizeSpan("third")).toContain("xl:col-span-4")
    expect(widgetSizeSpan("half")).toContain("md:col-span-6")
    expect(widgetSizeSpan("wide")).toContain("xl:col-span-8")
  })
})
