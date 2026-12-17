import {
  formatDaysHalfUnits,
  formatLocalDate,
} from "../lib/self-service-format.js"
import type { LeaveRequestDto } from "../types.js"

export type LeaveRequestsViewCopy = {
  fields: {
    leaveType: string
    startDate: string
    endDate: string
    status: string
    days: string
    reason: string
  }
  statuses: Record<string, string>
}

export type LeaveRequestsViewProps = {
  copy: LeaveRequestsViewCopy
  requests: LeaveRequestDto[]
  /** Leave-type display names, resolved by the container from listLeaveTypes. */
  leaveTypeNames: Record<string, string>
  /** BCP 47 locale ("en" / "ar") for formatting the request dates. */
  locale: string
}

// Pure view: copy + requests only.
export function LeaveRequestsView({
  copy,
  requests,
  leaveTypeNames,
  locale,
}: LeaveRequestsViewProps) {
  return (
    <ul className="flex flex-col gap-3">
      {requests.map((request) => (
        <li
          key={request.id}
          className="rounded-md border border-border bg-card px-3 py-2 text-sm"
        >
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span className="font-medium text-foreground">
              {leaveTypeNames[request.leaveTypeId] ?? request.leaveTypeId}
            </span>
            <span className="text-muted-foreground">
              {copy.statuses[request.status] ?? request.status}
            </span>
          </div>
          <p className="text-muted-foreground">
            {copy.fields.startDate}: {formatLocalDate(request.startDate, locale)} ·{" "}
            {copy.fields.endDate}: {formatLocalDate(request.endDate, locale)} ·{" "}
            {copy.fields.days}:{" "}
            {formatDaysHalfUnits(request.daysHalfUnits)}
          </p>
          {request.reason ? (
            <p className="text-muted-foreground">
              {copy.fields.reason}: {request.reason}
            </p>
          ) : null}
        </li>
      ))}
    </ul>
  )
}
