import { formatDateOnly } from "@/lib/format-date"
import {
  formatTimeOfDay,
  formatWorkedMinutes,
} from "../lib/self-service-format.js"
import type { AttendanceRecordDto } from "../types.js"

export type AttendanceRecordsViewCopy = {
  fields: {
    workDate: string
    checkIn: string
    checkOut: string
    status: string
    worked: string
  }
  statuses: Record<string, string>
}

export type AttendanceRecordsViewProps = {
  copy: AttendanceRecordsViewCopy
  records: AttendanceRecordDto[]
  /** BCP 47 locale ("en" / "ar") for formatting the work date. */
  locale: string
}

// Pure view: copy + records only.
export function AttendanceRecordsView({
  copy,
  records,
  locale,
}: AttendanceRecordsViewProps) {
  return (
    <ul className="flex flex-col gap-3">
      {records.map((record) => (
        <li
          key={record.id}
          className="rounded-md border border-border bg-card px-3 py-2 text-sm"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-medium text-foreground">
              {formatDateOnly(record.workDate, locale)}
            </span>
            <span className="text-muted-foreground">
              {copy.statuses[record.status] ?? record.status}
            </span>
          </div>
          <p className="text-muted-foreground">
            {copy.fields.checkIn}: {formatTimeOfDay(record.checkInAt)} ·{" "}
            {copy.fields.checkOut}: {formatTimeOfDay(record.checkOutAt)} ·{" "}
            {copy.fields.worked}: {formatWorkedMinutes(record.workedMinutes)}
          </p>
        </li>
      ))}
    </ul>
  )
}
