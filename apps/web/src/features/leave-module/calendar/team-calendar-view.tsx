import { ChevronLeft, ChevronRight } from "lucide-react"

import { Button } from "@workspace/ui/components/button"
import { Skeleton } from "@workspace/ui/components/skeleton"

import type { TeamCalendarEntryDto } from "../types.js"

export type CalendarDayCell = {
  date: string
  dayOfMonth: number
  isToday: boolean
  entries: TeamCalendarEntryDto[]
}

export type TeamCalendarViewCopy = {
  title: string
  description: string
  previousMonth: string
  nextMonth: string
  emptyTitle: string
  emptyDescription: string
  /** Weekday headers, starting Sunday (matches `ATTENDANCE_WEEKDAYS`). */
  weekdayNames: string[]
  unknownType: string
  unknownEmployee: string
}

export interface TeamCalendarViewProps {
  copy: TeamCalendarViewCopy
  /** Already localized, e.g. "December 2026". */
  monthLabel: string
  weeks: (CalendarDayCell | null)[][]
  isLoading: boolean
  /** True when the month has no approved leave at all. */
  isEmpty: boolean
  /** Already localized. Shown instead of the grid when loading failed. */
  errorMessage?: string | null
  onPreviousMonth: () => void
  onNextMonth: () => void
  onViewRequest?: (leaveRequestId: string) => void
}

// Pure view: already-localized copy only. The container owns the month,
// the query and the week grid.
export function TeamCalendarView({
  copy,
  monthLabel,
  weeks,
  isLoading,
  isEmpty,
  errorMessage,
  onPreviousMonth,
  onNextMonth,
  onViewRequest,
}: TeamCalendarViewProps) {
  return (
    <div className="flex flex-col gap-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-foreground">{copy.title}</h1>
        <p className="text-sm text-muted-foreground">{copy.description}</p>
      </div>

      <div className="flex items-center gap-2">
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={copy.previousMonth}
          onClick={onPreviousMonth}
        >
          <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
        </Button>
        <h2 className="min-w-32 text-center text-base font-semibold text-foreground">
          {monthLabel}
        </h2>
        <Button
          type="button"
          variant="outline"
          size="icon"
          aria-label={copy.nextMonth}
          onClick={onNextMonth}
        >
          <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
        </Button>
      </div>

      {errorMessage ? (
        <p role="alert" className="text-sm text-destructive">
          {errorMessage}
        </p>
      ) : isLoading ? (
        <Skeleton className="h-96 w-full" />
      ) : isEmpty ? (
        <div className="flex flex-col items-center gap-1 px-6 py-16 text-center">
          <p className="text-sm font-medium text-foreground">
            {copy.emptyTitle}
          </p>
          <p className="text-sm text-muted-foreground">
            {copy.emptyDescription}
          </p>
        </div>
      ) : (
        <div className="overflow-x-auto">
          <div className="grid min-w-[560px] grid-cols-7 gap-1">
            {copy.weekdayNames.map((name) => (
              <div
                key={name}
                className="px-2 py-1 text-center text-xs font-medium text-muted-foreground"
              >
                {name}
              </div>
            ))}
            {weeks.flat().map((cell, index) =>
              cell === null ? (
                <div
                  key={`blank-${index}`}
                  className="min-h-24 rounded-md border border-transparent"
                />
              ) : (
                <div
                  key={cell.date}
                  className={
                    cell.isToday
                      ? "min-h-24 rounded-md border border-accent bg-accent/10 p-2"
                      : "min-h-24 rounded-md border border-border bg-card p-2"
                  }
                >
                  <p className="text-xs font-medium text-foreground tabular-nums">
                    {cell.dayOfMonth}
                  </p>
                  {cell.entries.length === 0 ? null : (
                    <ul className="mt-1 flex flex-col gap-1">
                      {cell.entries.map((entry) => (
                        <li key={`${entry.leaveRequestId}-${entry.date}`}>
                          {onViewRequest ? (
                            <button
                              type="button"
                              className="w-full rounded-sm bg-secondary px-1 py-0.5 text-start text-xs text-secondary-foreground hover:bg-secondary/80"
                              onClick={() =>
                                onViewRequest(entry.leaveRequestId)
                              }
                            >
                              {entry.employeeName ?? copy.unknownEmployee}
                              {entry.halfDay ? " · ½" : null}
                            </button>
                          ) : (
                            <span className="block rounded-sm bg-secondary px-1 py-0.5 text-xs text-secondary-foreground">
                              {entry.employeeName ?? copy.unknownEmployee}
                              {entry.halfDay ? " · ½" : null}
                            </span>
                          )}
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ),
            )}
          </div>
        </div>
      )}
    </div>
  )
}
