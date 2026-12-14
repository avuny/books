import {
  formatAmountMinor,
  formatBasisPoints,
  formatHalfUnits,
} from "../lib/reports-format.js"
import { useReportsLabels } from "../lib/use-reports-labels.js"
import type { ReportResponse } from "../types.js"

/**
 * Bounded rows as a plain accessible table (SPEC section 7).
 * Headers and cells are localized/exact text; no sensitive field
 * appears in any report row (H7) and employee names appear only
 * on certificate rows, where the row is about that employee.
 */
export function ReportTable({ report }: { report: ReportResponse }) {
  const {
    t,
    getStatusLabel,
    getKindLabel,
    pickName,
    formatDate,
    formatCount,
  } = useReportsLabels()
  const dash = "—"
  let headers: string[] = []
  let rows: string[][] = []

  switch (report.reportKey) {
    case "headcount":
      headers = [
        t("columns.department"),
        t("columns.branch"),
        t("columns.status"),
        t("columns.count"),
      ]
      rows = report.rows.map((row) => [
        row.departmentName ?? dash,
        row.branchName ?? dash,
        getStatusLabel(row.status),
        formatCount(row.count),
      ])
      break
    case "turnover":
      headers = [
        t("columns.department"),
        t("columns.openingHeadcount"),
        t("columns.closingHeadcount"),
        t("columns.terminations"),
        t("columns.turnoverRate"),
      ]
      rows = report.rows.map((row) => [
        row.departmentName ?? dash,
        formatCount(row.openingHeadcount),
        formatCount(row.closingHeadcount),
        formatCount(row.terminations),
        formatBasisPoints(row.basisPoints),
      ])
      break
    case "absence":
      headers = [
        t("columns.department"),
        t("columns.expectedDays"),
        t("columns.attendedDays"),
        t("columns.absentDays"),
        t("columns.approvedLeaveDays"),
        t("columns.absenceRate"),
        t("columns.lateCount"),
        t("columns.lateMinutes"),
      ]
      rows = report.rows.map((row) => [
        row.departmentName ?? dash,
        formatCount(row.expectedEmployeeDays),
        formatCount(row.attendedDays),
        formatCount(row.absentDays),
        formatCount(row.approvedLeaveDays),
        formatBasisPoints(row.absenceBasisPoints),
        formatCount(row.lateCount),
        formatCount(row.lateMinutes),
      ])
      break
    case "leave_liability":
      headers = [
        t("columns.leaveType"),
        t("columns.department"),
        t("columns.employees"),
        t("columns.balanceDays"),
      ]
      rows = report.rows.map((row) => [
        pickName(row.leaveTypeNameEn, row.leaveTypeNameAr) ?? dash,
        row.departmentName ?? dash,
        formatCount(row.employeeCount),
        formatHalfUnits(row.balanceHalfUnits),
      ])
      break
    case "payroll_cost":
      headers = [
        t("columns.department"),
        t("columns.currency"),
        t("columns.employees"),
        t("columns.amount"),
      ]
      rows = report.rows.map((row) => [
        row.departmentName ?? dash,
        row.currency,
        formatCount(row.employeeCount),
        formatAmountMinor(row.amountMinor, row.currency),
      ])
      break
    case "certificates":
      headers = [
        t("columns.kind"),
        t("columns.employee"),
        t("columns.department"),
        t("columns.course"),
        t("columns.expiresOn"),
        t("columns.daysUntilExpiry"),
      ]
      rows = report.rows.map((row) =>
        row.kind === "EXPIRING_CERTIFICATE"
          ? [
              getKindLabel(row.kind),
              row.employeeName,
              row.departmentName ?? dash,
              pickName(row.certificateNameEn, row.certificateNameAr) ?? dash,
              formatDate(row.expiresOn),
              formatCount(row.daysUntilExpiry),
            ]
          : [
              getKindLabel(row.kind),
              row.employeeName,
              row.departmentName ?? dash,
              pickName(row.courseNameEn, row.courseNameAr) ?? dash,
              dash,
              dash,
            ],
      )
      break
  }

  return (
    <div className="overflow-x-auto rounded-lg border border-border">
      <table className="w-full border-collapse text-sm">
        <thead>
          <tr className="bg-muted/50">
            {headers.map((header) => (
              <th
                key={header}
                scope="col"
                className="px-3 py-2 text-start font-medium text-muted-foreground"
              >
                {header}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {rows.map((cells, rowIndex) => (
            <tr
              key={rowIndex}
              className="border-t border-border bg-card text-card-foreground"
            >
              {cells.map((cell, cellIndex) => (
                <td
                  key={cellIndex}
                  className="px-3 py-2 text-start tabular-nums"
                >
                  {cell}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  )
}
