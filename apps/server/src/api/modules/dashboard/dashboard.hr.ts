import { DashboardErrorCode } from "@avuny/contracts"
import { fail, type Result } from "@avuny/utils"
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
 * registry, D-REP-13 — hr_absence requires hr_attendance AND
 * hr_leave, its two derivation inputs) and a direct fetch answers
 * DASHBOARD_MODULE_NOT_ENABLED — it never sits on a default
 * dashboard as a perpetual error card, and never reads as a
 * fabricated 0. A reports refusal that still reaches this handler
 * (module switched off between layout and fetch, scope denial,
 * period bound) is translated to the dashboard error namespace
 * below: the widget route's error map knows only dashboard codes,
 * so an untranslated HR_REPORT_* code fell through to a 500
 * (CI fix round 3). The failure state (AC3) is for a genuine load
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

/**
 * Reports refusal -> dashboard error namespace (the widget route
 * declares only dashboard codes). Module/source-off is the same
 * outcome the layout gate answers; a scope denial stays a 404 so
 * it reveals nothing; a period bound is an invalid range. The
 * permission leg already answers ROLE_PERMISSION_DENIED, which the
 * route maps, so it passes through unchanged.
 */
function translateFailure(error: string) {
  switch (error) {
    case "HR_REPORT_MODULE_DISABLED":
    case "HR_REPORT_SOURCE_MODULE_DISABLED":
    case "HR_REPORT_SOURCE_UNAVAILABLE":
      return fail({
        error: DashboardErrorCode.DASHBOARD_MODULE_NOT_ENABLED,
        msg: "This dashboard widget needs a module that is not enabled",
      })
    case "HR_REPORT_NOT_FOUND":
    case "HR_REPORT_FORBIDDEN":
      return fail({
        error: DashboardErrorCode.DASHBOARD_WIDGET_NOT_FOUND,
        msg: "Dashboard widget not found",
      })
    case "HR_REPORT_INVALID_PERIOD":
    case "HR_REPORT_PERIOD_TOO_LONG":
      return fail({
        error: DashboardErrorCode.DASHBOARD_INVALID_RANGE,
        msg: "The date range is not valid",
      })
    default:
      return fail({ error, msg: "Dashboard widget could not be loaded" })
  }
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
      if (!result.success) return translateFailure(result.error)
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
