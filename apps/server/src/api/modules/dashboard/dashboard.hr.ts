import type { Result } from "@avuny/utils"
import type { ReportWidgetId } from "../reports/index.js"
import type { WidgetHandler } from "./dashboard.service.js"

/**
 * HR report widgets (HR 14, #476, D-REP-13): hr_headcount,
 * hr_absence and hr_leave_liability KPI handlers delegating to the
 * reports service, so permission (plain read + the matching
 * per-report key, already checked by the dashboard service against
 * the widget access list and rechecked in the reports service),
 * source-module gate and scope behave exactly as the report
 * endpoints.
 *
 * A widget whose source module is off is omitted from the layout
 * by the dashboard service (`requires` in the contracts widget
 * registry, D-REP-13) and a direct fetch answers
 * DASHBOARD_MODULE_NOT_ENABLED — it never sits on a default
 * dashboard as a perpetual error card, and never reads as a
 * fabricated 0. The failure state (AC3) is for a genuine load
 * failure of a listed widget. The reports service still refuses
 * HR_REPORT_SOURCE_MODULE_DISABLED on its own endpoints, and the
 * hub catalog names the unavailable source distinctly.
 * Scope-narrowed data carries envelope scope "partial" (the
 * reserved scope key protocol in dashboard.service.ts), and the
 * widget data shapes are exactly the web-fixed ones:
 * hr_headcount {total,hires,terminations,netMovement,asOf},
 * hr_absence {absentDays,expectedEmployeeDays,absenceBasisPoints,
 * lateCount,from,to}, hr_leave_liability {employeeCount,
 * totalHalfUnits}. Dashboard is an INFRA dir in
 * the module-deps import scan, so importing the reports service
 * here creates no cross-product edge obligation.
 */
export interface DashboardReports {
  getWidgetData(
    actorId: string,
    orgId: string,
    widgetId: ReportWidgetId,
    period: { from: string; to: string; today: string }
  ): Promise<
    Result<
      { scope: "organization" | "partial"; data: Record<string, unknown> },
      string
    >
  >
}

export function createHrHandlers(reports: DashboardReports) {
  const handler =
    (widgetId: ReportWidgetId): WidgetHandler =>
    async (ctx) => {
      const result = await reports.getWidgetData(
        ctx.userId,
        ctx.orgId,
        widgetId,
        { from: ctx.period.from, to: ctx.period.to, today: ctx.today }
      )
      if (!result.success) return result
      // Reserved scope key: the dashboard service strips it from
      // data and puts it on the envelope (see dashboard.service.ts),
      // so the widget data shape stays exactly as fixed.
      return {
        success: true as const,
        data: { ...result.data.data, scope: result.data.scope },
      }
    }

  return {
    hr_headcount: handler("hr_headcount"),
    hr_absence: handler("hr_absence"),
    hr_leave_liability: handler("hr_leave_liability"),
  } satisfies Record<string, WidgetHandler>
}
