import type { ReactNode } from "react"
import { useTranslation } from "react-i18next"
import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import { useDashboardWidget } from "../dashboard-api"
import {
  formatHrBasisPoints,
  formatHrHalfUnits,
  HrAbsenceWidgetDataSchema,
  HrHeadcountWidgetDataSchema,
  HrLeaveLiabilityWidgetDataSchema,
  parseWith,
  widgetRangeInput,
  type DashboardSearch,
  type HrKpiWidgetId,
} from "../lib"
import { WidgetShell, ltr } from "./widget-card"

type Props = {
  orgId: string
  id: HrKpiWidgetId
  search: DashboardSearch
  icon?: ReactNode
}

/**
 * One HR KPI (D-REP-13, AC3): loading, failure and a real zero
 * are three different things on screen — malformed data is an
 * error, never zero. Titles/loading/error copy come from the
 * dashboard namespace (widget titles in contracts dashboard
 * locales, R1); detail labels come from the reports namespace.
 * A scope-narrowed answer (envelope scope "partial") is labelled
 * partial so it never reads as a whole-organization total.
 * No money: leave liability is exact days from half-units.
 */
export function HrKpiCard({ orgId, id, search, icon }: Props) {
  const { t, i18n } = useTranslation(["dashboard", "reports"])
  const q = useDashboardWidget(orgId, id, widgetRangeInput(search))
  // Parse with the concrete schema for this widget id: indexing the
  // schema record by a union id loses the output type, and the three
  // data shapes do not overlap enough to cast between them.
  const raw = q.data?.data
  const headcount =
    id === "hr_headcount" && raw
      ? parseWith(HrHeadcountWidgetDataSchema, raw)
      : null
  const absence =
    id === "hr_absence" && raw
      ? parseWith(HrAbsenceWidgetDataSchema, raw)
      : null
  const leaveLiability =
    id === "hr_leave_liability" && raw
      ? parseWith(HrLeaveLiabilityWidgetDataSchema, raw)
      : null
  const data = headcount ?? absence ?? leaveLiability
  const state = q.isLoading ? "loading" : data ? "ready" : "error"
  const partial = q.data?.scope === "partial"
  const count = (value: number) => value.toLocaleString(i18n.language)

  let value = ""
  let detail = ""
  if (headcount) {
    value = count(headcount.total)
    detail = `${t("summary.hires", { ns: "reports" })} ${ltr(count(headcount.hires))} · ${t("summary.terminations", { ns: "reports" })} ${ltr(count(headcount.terminations))}`
    if (headcount.asOf)
      detail += ` · ${t("ui.asOf", { ns: "dashboard", date: ltr(headcount.asOf) })}`
  } else if (absence) {
    value = count(absence.absentDays)
    detail = `${t("columns.absenceRate", { ns: "reports" })} ${ltr(formatHrBasisPoints(absence.absenceBasisPoints))} · ${t("columns.lateCount", { ns: "reports" })} ${ltr(count(absence.lateCount))}`
  } else if (leaveLiability) {
    value = formatHrHalfUnits(leaveLiability.totalHalfUnits)
    detail = `${t("columns.employees", { ns: "reports" })} ${ltr(count(leaveLiability.employeeCount))}`
  }

  return (
    <WidgetShell
      testId={`kpi-${id}`}
      title={t(`widgets.${id}`, { ns: "dashboard" })}
      icon={icon}
      state={state}
    >
      {q.isLoading ? (
        <div
          className="flex flex-col gap-2"
          aria-label={t("ui.loading", { ns: "dashboard" })}
        >
          <Skeleton className="h-9 w-36" />
          <Skeleton className="h-4 w-28" />
        </div>
      ) : !data ? (
        <div role="alert" className="flex flex-col items-start gap-2">
          <p className="text-sm text-muted-foreground">
            {t("ui.error", { ns: "dashboard" })}
          </p>
          <Button
            size="sm"
            variant="outline"
            onClick={() => void q.refetch()}
          >
            {t("ui.retry", { ns: "dashboard" })}
          </Button>
        </div>
      ) : (
        <div className="flex flex-col gap-1">
          <p
            className="text-xl font-semibold tracking-tight tabular-nums [overflow-wrap:anywhere] xl:text-2xl 2xl:text-3xl"
            dir="ltr"
            style={{ unicodeBidi: "isolate" }}
          >
            {value}
          </p>
          <p className="text-xs text-muted-foreground">{detail}</p>
          {partial ? (
            <p className="text-xs text-muted-foreground">
              {t("scope.partial", { ns: "reports" })}
            </p>
          ) : null}
        </div>
      )}
    </WidgetShell>
  )
}
