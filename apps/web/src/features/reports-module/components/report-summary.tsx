import {
  formatAmountMinor,
  formatBasisPoints,
  formatHalfUnits,
} from "../lib/reports-format.js"
import { useReportsLabels } from "../lib/use-reports-labels.js"
import type { ReportResponse } from "../types.js"

type Stat = { label: string; value: string }

/**
 * Summary figures for the selected report. Exact representations
 * only: counts, half-units rendered as days, basis points as a
 * percent (null stays an em dash), money per currency never
 * converted. Scope is always named so narrowed data never reads
 * as a whole-organization total (D-REP-5).
 */
export function ReportSummary({ report }: { report: ReportResponse }) {
  const { t, getScopeLabel, getAnsweredFromLabel, formatCount } =
    useReportsLabels()
  // The scope stat's term is "Scope", never the report name: the
  // report name already labels the selector card and the section,
  // and repeating it as a dt collides with a same-named stat
  // (turnover report: scope dt "Turnover" vs rate dt "Turnover",
  // CI fix round 3) and misnames the definition that follows.
  const stats: Stat[] = [
    { label: t("summary.scope"), value: getScopeLabel(report.scope) },
  ]

  switch (report.reportKey) {
    case "headcount":
      stats.push(
        {
          label: t("summary.totalHeadcount"),
          value: formatCount(report.summary.total),
        },
        { label: t("summary.hires"), value: formatCount(report.summary.hires) },
        {
          label: t("summary.terminations"),
          value: formatCount(report.summary.terminations),
        },
        {
          label: t("summary.netMovement"),
          value: formatCount(report.summary.netMovement),
        },
        {
          label: t("filters.asOf"),
          value: getAnsweredFromLabel(report.summary.answeredFrom),
        }
      )
      break
    case "turnover":
      stats.push(
        {
          label: t("columns.openingHeadcount"),
          value: formatCount(report.summary.openingHeadcount),
        },
        {
          label: t("columns.closingHeadcount"),
          value: formatCount(report.summary.closingHeadcount),
        },
        {
          label: t("columns.terminations"),
          value: formatCount(report.summary.terminations),
        },
        {
          label: t("columns.turnoverRate"),
          value: formatBasisPoints(report.summary.basisPoints),
        }
      )
      break
    case "absence":
      stats.push(
        {
          label: t("columns.expectedDays"),
          value: formatCount(report.summary.expectedEmployeeDays),
        },
        {
          label: t("columns.absentDays"),
          value: formatCount(report.summary.absentDays),
        },
        {
          label: t("columns.approvedLeaveDays"),
          value: formatCount(report.summary.approvedLeaveDays),
        },
        {
          label: t("columns.absenceRate"),
          value: formatBasisPoints(report.summary.absenceBasisPoints),
        },
        {
          label: t("columns.lateCount"),
          value: formatCount(report.summary.lateCount),
        },
        {
          label: t("columns.lateMinutes"),
          value: formatCount(report.summary.lateMinutes),
        }
      )
      break
    case "leave_liability":
      stats.push(
        {
          label: t("columns.employees"),
          value: formatCount(report.summary.employeeCount),
        },
        {
          label: t("summary.totalLiabilityDays"),
          value: formatHalfUnits(report.summary.totalHalfUnits),
        }
      )
      break
    case "payroll_cost":
      for (const total of report.summary.totals) {
        stats.push({
          label: t("columns.amount"),
          value: formatAmountMinor(total.amountMinor, total.currency),
        })
      }
      break
    case "certificates":
      stats.push(
        {
          label: t("summary.expiring"),
          value: formatCount(report.summary.expiringCount),
        },
        {
          label: t("summary.expired"),
          value: formatCount(report.summary.expiredCount),
        },
        {
          label: t("summary.mandatoryGaps"),
          value: formatCount(report.summary.mandatoryGapCount),
        },
        {
          label: t("summary.activeEmployees"),
          value: formatCount(report.summary.activeEmployeeCount),
        }
      )
      break
  }

  return (
    <dl className="flex flex-wrap gap-x-6 gap-y-2">
      {stats.map((stat, index) => (
        <div key={`${stat.label}-${index}`} className="flex flex-col">
          <dt className="text-xs text-muted-foreground">{stat.label}</dt>
          <dd className="text-base font-semibold text-foreground tabular-nums">
            {stat.value}
          </dd>
        </div>
      ))}
    </dl>
  )
}
