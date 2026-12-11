import { describe, expect, it } from "vitest"
import { createHrHandlers, type DashboardReports } from "./dashboard.hr.js"
import type { WidgetContext } from "./dashboard.service.js"

/**
 * HR widget handler boundary (HR 14, #476, CI fix round 3): success
 * data passes through with the reserved scope key, and a reports
 * refusal is translated to the dashboard error namespace — the
 * widget route's error map knows only dashboard codes, so an
 * untranslated HR_REPORT_* code fell through to a 500.
 */
const ctx = {
  orgId: "org-1",
  userId: "user-1",
  period: { from: "2026-06-01", to: "2026-06-15" },
  today: "2026-06-15",
} as WidgetContext

const reportsReturning = (
  result: Awaited<ReturnType<DashboardReports["getWidgetData"]>>
): DashboardReports => ({
  getWidgetData: async () => result,
})

describe("dashboard hr handlers", () => {
  it("passes data through with the reserved scope key", async () => {
    const handlers = createHrHandlers(
      reportsReturning({
        success: true,
        data: { scope: "partial", data: { absentDays: 0 } },
      } as never)
    )
    const result = await handlers.hr_absence(ctx)
    expect(result.success).toBe(true)
    if (result.success) {
      expect(result.data).toEqual({ absentDays: 0, scope: "partial" })
    }
  })

  it.each([
    ["HR_REPORT_MODULE_DISABLED", "DASHBOARD_MODULE_NOT_ENABLED"],
    ["HR_REPORT_SOURCE_MODULE_DISABLED", "DASHBOARD_MODULE_NOT_ENABLED"],
    ["HR_REPORT_SOURCE_UNAVAILABLE", "DASHBOARD_MODULE_NOT_ENABLED"],
    ["HR_REPORT_NOT_FOUND", "DASHBOARD_WIDGET_NOT_FOUND"],
    ["HR_REPORT_FORBIDDEN", "DASHBOARD_WIDGET_NOT_FOUND"],
    ["HR_REPORT_INVALID_PERIOD", "DASHBOARD_INVALID_RANGE"],
    ["HR_REPORT_PERIOD_TOO_LONG", "DASHBOARD_INVALID_RANGE"],
    ["ROLE_PERMISSION_DENIED", "ROLE_PERMISSION_DENIED"],
  ])("translates %s to %s, never an unmapped 500", async (code, expected) => {
    const handlers = createHrHandlers(
      reportsReturning({ success: false, error: code } as never)
    )
    const result = await handlers.hr_absence(ctx)
    expect(result.success).toBe(false)
    if (!result.success) expect(result.error).toBe(expected)
  })
})
