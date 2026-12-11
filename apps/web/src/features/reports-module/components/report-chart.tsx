import {
  barSharePercent,
  formatHalfUnits,
} from "../lib/reports-format.js"
import { useReportsLabels } from "../lib/use-reports-labels.js"
import type { ReportResponse } from "../types.js"

type Bar = { label: string; value: number; display: string }

/**
 * Accessible bar view of the same bounded rows as the table
 * (SPEC section 7 table/chart toggle). No chart library: each bar
 * is a labelled list item with the exact value as text; the bar
 * itself is aria-hidden decoration sized by share of the maximum,
 * so screen readers and keyboard users get the same figures.
 * Semantic tokens only, logical start alignment for RTL.
 */
export function ReportChart({ report }: { report: ReportResponse }) {
  const { t, getStatusLabel, getKindLabel, pickName, formatCount } =
    useReportsLabels()
  const bars: Bar[] = []

  switch (report.reportKey) {
    case "headcount":
      for (const row of report.rows) {
        bars.push({
          label: `${row.departmentName ?? t("filters.allDepartments")} · ${getStatusLabel(row.status)}`,
          value: row.count,
          display: formatCount(row.count),
        })
      }
      break
    case "turnover":
      for (const row of report.rows) {
        bars.push({
          label: row.departmentName ?? t("filters.allDepartments"),
          value: row.terminations,
          display: formatCount(row.terminations),
        })
      }
      break
    case "absence":
      for (const row of report.rows) {
        bars.push({
          label: row.departmentName ?? t("filters.allDepartments"),
          value: row.absentDays,
          display: formatCount(row.absentDays),
        })
      }
      break
    case "leave_liability":
      for (const row of report.rows) {
        bars.push({
          label:
            pickName(row.leaveTypeNameEn, row.leaveTypeNameAr) ??
            row.departmentName ??
            t("filters.allDepartments"),
          value: row.balanceHalfUnits,
          display: formatHalfUnits(row.balanceHalfUnits),
        })
      }
      break
    case "payroll_cost":
      // Bars by employee count; money stays exact text in the table
      // and is never scaled or converted for display (SPEC R2).
      for (const row of report.rows) {
        bars.push({
          label: `${row.departmentName ?? t("filters.allDepartments")} · ${row.currency}`,
          value: row.employeeCount,
          display: formatCount(row.employeeCount),
        })
      }
      break
    case "certificates":
      bars.push(
        {
          label: getKindLabel("EXPIRING_CERTIFICATE"),
          value: report.summary.expiringCount + report.summary.expiredCount,
          display: formatCount(
            report.summary.expiringCount + report.summary.expiredCount,
          ),
        },
        {
          label: getKindLabel("MANDATORY_GAP"),
          value: report.summary.mandatoryGapCount,
          display: formatCount(report.summary.mandatoryGapCount),
        },
      )
      break
  }

  const max = bars.reduce((acc, bar) => Math.max(acc, bar.value), 0)
  return (
    <ul className="flex flex-col gap-2">
      {bars.map((bar, index) => (
        <li
          key={`${bar.label}-${index}`}
          className="grid grid-cols-[minmax(8rem,1fr)_2fr_auto] items-center gap-3 text-sm"
        >
          <span className="truncate text-start text-foreground">
            {bar.label}
          </span>
          <span
            aria-hidden
            className="h-3 overflow-hidden rounded-full bg-muted"
          >
            <span
              className="block h-full rounded-full bg-primary"
              style={{ width: `${barSharePercent(bar.value, max)}%` }}
            />
          </span>
          <span className="tabular-nums text-muted-foreground">
            {bar.display}
          </span>
        </li>
      ))}
    </ul>
  )
}
