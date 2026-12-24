import { useMemo } from "react"

import {
  formatMinutes,
  groupRecordsByEmployee,
  isoToTimeOfDay,
  monthDates,
  monthKey,
  summarizeMonth,
} from "../lib/attendance-dates.js"
import type { AttendanceRecordDto, TimesheetMonth } from "../types.js"

export type TimesheetGridCopy = {
  employee: string
  daysPresent: string
  totalWorked: string
  totalOvertime: string
  totalLate: string
  empty: string
  loading: string
  truncated: (shown: number, total: number) => string
  getRecordStatusLabel: (status: AttendanceRecordDto["status"]) => string
  getEmployeeName: (employeeId: string) => string | null
  unknownEmployee: string
}

export type TimesheetGridProps = {
  month: TimesheetMonth
  records: readonly AttendanceRecordDto[]
  /** Total records for the month (the grid fetches one page at most). */
  total: number
  isLoading: boolean
  copy: TimesheetGridCopy
}

// UI only. No i18n, API, auth or navigation knowledge.
export function TimesheetGrid({
  month,
  records,
  total,
  isLoading,
  copy,
}: TimesheetGridProps) {
  const dates = useMemo(
    () => monthDates(month.year, month.month),
    [month.year, month.month]
  )
  const byEmployee = useMemo(() => groupRecordsByEmployee(records), [records])
  const rows = useMemo(
    () =>
      [...byEmployee.entries()].map(([employeeId, employeeRecords]) => {
        const byDate = new Map(
          employeeRecords.map((record) => [record.workDate, record])
        )
        return {
          employeeId,
          byDate,
          summary: summarizeMonth(employeeRecords),
        }
      }),
    [byEmployee]
  )

  if (isLoading) {
    return (
      <p className="text-sm text-muted-foreground" aria-busy="true">
        {copy.loading}
      </p>
    )
  }

  if (rows.length === 0) {
    return (
      <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
        <p className="text-sm font-medium text-foreground">{copy.empty}</p>
      </div>
    )
  }

  return (
    <div className="space-y-2">
      <div className="overflow-x-auto rounded-lg border border-border">
        <table className="w-full border-collapse text-sm">
          <caption className="sr-only">
            {monthKey(month.year, month.month)}
          </caption>
          <thead>
            <tr className="border-b border-border bg-muted/50 text-start">
              <th
                scope="col"
                className="sticky start-0 bg-muted px-3 py-2 text-start font-medium"
              >
                {copy.employee}
              </th>
              {dates.map((date) => (
                <th
                  key={date}
                  scope="col"
                  aria-label={date}
                  className="min-w-12 px-1 py-2 text-center font-medium tabular-nums"
                >
                  {Number(date.slice(8, 10))}
                </th>
              ))}
              <th scope="col" className="px-3 py-2 text-center font-medium">
                {copy.daysPresent}
              </th>
              <th scope="col" className="px-3 py-2 text-center font-medium">
                {copy.totalWorked}
              </th>
              <th scope="col" className="px-3 py-2 text-center font-medium">
                {copy.totalOvertime}
              </th>
              <th scope="col" className="px-3 py-2 text-center font-medium">
                {copy.totalLate}
              </th>
            </tr>
          </thead>
          <tbody>
            {rows.map(({ employeeId, byDate, summary }) => (
              <tr
                key={employeeId}
                className="border-b border-border last:border-b-0"
              >
                <th
                  scope="row"
                  className="sticky start-0 bg-card px-3 py-2 text-start font-medium"
                >
                  {copy.getEmployeeName(employeeId) ?? copy.unknownEmployee}
                </th>
                {dates.map((date) => {
                  const record = byDate.get(date)
                  return (
                    <td
                      key={date}
                      className="px-1 py-2 text-center tabular-nums"
                      title={
                        record
                          ? `${copy.getRecordStatusLabel(record.status)} · ${formatMinutes(record.workedMinutes)}`
                          : undefined
                      }
                    >
                      {record ? isoToTimeOfDay(record.checkInAt) : "—"}
                    </td>
                  )
                })}
                <td className="px-3 py-2 text-center tabular-nums">
                  {summary.daysPresent}
                </td>
                <td className="px-3 py-2 text-center tabular-nums">
                  {formatMinutes(summary.totalWorked)}
                </td>
                <td className="px-3 py-2 text-center tabular-nums">
                  {formatMinutes(summary.totalOvertime)}
                </td>
                <td className="px-3 py-2 text-center tabular-nums">
                  {formatMinutes(summary.totalLate)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {total > records.length ? (
        <p className="text-sm text-muted-foreground">
          {copy.truncated(records.length, total)}
        </p>
      ) : null}
    </div>
  )
}
