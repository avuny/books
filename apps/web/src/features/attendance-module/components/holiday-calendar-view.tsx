import { useMemo } from "react"
import { ChevronLeft, ChevronRight } from "lucide-react"

import { Button } from "@workspace/ui/components/button"

import { getHolidayDisplayName } from "../lib/attendance-preview.js"
import {
  monthDates,
  monthKey,
  shiftMonth,
  weekdayOf,
} from "../lib/attendance-dates.js"
import type { HolidayDto, TimesheetMonth } from "../types.js"

export type HolidayCalendarViewCopy = {
  monthLabel: string
  previousMonth: string
  nextMonth: string
  empty: string
  loading: string
  getWeekdayLabel: (weekday: number) => string
}

export type HolidayCalendarViewProps = {
  month: TimesheetMonth
  holidays: readonly HolidayDto[]
  isLoading: boolean
  onMonthChange: (month: TimesheetMonth) => void
  copy: HolidayCalendarViewCopy
}

// UI only. No i18n, API, auth or navigation knowledge.
export function HolidayCalendarView({
  month,
  holidays,
  isLoading,
  onMonthChange,
  copy,
}: HolidayCalendarViewProps) {
  const dates = useMemo(
    () => monthDates(month.year, month.month),
    [month.year, month.month]
  )
  const byDate = useMemo(() => {
    const map = new Map<string, HolidayDto[]>()
    for (const holiday of holidays) {
      const list = map.get(holiday.date) ?? []
      list.push(holiday)
      map.set(holiday.date, list)
    }
    return map
  }, [holidays])
  const leadingBlanks = dates.length > 0 ? weekdayOf(dates[0]) : 0

  const step = (delta: -1 | 1) => {
    const key = shiftMonth(monthKey(month.year, month.month), delta)
    onMonthChange({
      year: Number(key.slice(0, 4)),
      month: Number(key.slice(5, 7)),
    })
  }

  return (
    <div className="space-y-4">
      <div className="flex items-center justify-between gap-2">
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={copy.previousMonth}
          onClick={() => step(-1)}
        >
          <ChevronLeft className="size-4 rtl:rotate-180" aria-hidden />
        </Button>
        <p
          className="text-sm font-medium tabular-nums"
          aria-label={copy.monthLabel}
        >
          {monthKey(month.year, month.month)}
        </p>
        <Button
          type="button"
          variant="ghost"
          size="icon"
          aria-label={copy.nextMonth}
          onClick={() => step(1)}
        >
          <ChevronRight className="size-4 rtl:rotate-180" aria-hidden />
        </Button>
      </div>

      {isLoading ? (
        <p className="text-sm text-muted-foreground" aria-busy="true">
          {copy.loading}
        </p>
      ) : holidays.length === 0 ? (
        <p className="px-6 py-8 text-center text-sm text-muted-foreground">
          {copy.empty}
        </p>
      ) : (
        // Plain layout, not a grid widget: the same holidays are listed
        // in the table below, so screen-reader users lose nothing.
        <div aria-label={monthKey(month.year, month.month)}>
          <div className="grid grid-cols-7 gap-1">
            {[0, 1, 2, 3, 4, 5, 6].map((weekday) => (
              <div
                key={weekday}
                className="px-1 py-2 text-center text-xs font-medium text-muted-foreground"
              >
                {copy.getWeekdayLabel(weekday)}
              </div>
            ))}
          </div>
          <div className="grid grid-cols-7 gap-1">
            {Array.from({ length: leadingBlanks }).map((_, i) => (
              <div key={`blank-${i}`} aria-hidden="true" />
            ))}
            {dates.map((date) => {
              const dayHolidays = byDate.get(date) ?? []
              return (
                <div
                  key={date}
                  aria-label={date}
                  className="min-h-16 rounded-md border border-border bg-card px-1 py-1"
                >
                  <p className="text-xs font-medium tabular-nums">
                    {Number(date.slice(8, 10))}
                  </p>
                  {dayHolidays.map((holiday) => (
                    <p
                      key={holiday.id}
                      className="mt-0.5 truncate text-xs text-muted-foreground"
                      title={getHolidayDisplayName(holiday)}
                    >
                      {getHolidayDisplayName(holiday)}
                    </p>
                  ))}
                </div>
              )
            })}
          </div>
        </div>
      )}
    </div>
  )
}
