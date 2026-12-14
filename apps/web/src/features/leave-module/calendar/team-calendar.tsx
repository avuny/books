import { useMemo, useState } from "react"
import { useTranslation } from "react-i18next"

import { parseApiError } from "@workspace/ui/lib/api-error"

import { useTeamCalendarQuery } from "../leave-api.js"
import type { TeamCalendarEntryDto } from "../types.js"
import {
  TeamCalendarView,
  type CalendarDayCell,
  type TeamCalendarViewCopy,
} from "./team-calendar-view.js"

export type TeamCalendarProps = {
  orgId: string
  /** The route decides how to navigate to the request page. */
  onViewRequest?: (leaveRequestId: string) => void
}

function toIsoDate(year: number, month: number, day: number): string {
  const date = new Date(Date.UTC(year, month, day))
  return date.toISOString().slice(0, 10)
}

function daysInMonth(year: number, month: number): number {
  return new Date(Date.UTC(year, month + 1, 0)).getUTCDate()
}

/** Pure week grid for a month: Sunday-first rows, null for leading/trailing blanks. */
function buildWeeks(
  year: number,
  month: number,
  entriesByDate: Map<string, TeamCalendarEntryDto[]>,
  todayIso: string,
): (CalendarDayCell | null)[][] {
  const total = daysInMonth(year, month)
  const firstWeekday = new Date(Date.UTC(year, month, 1)).getUTCDay()
  const cells: (CalendarDayCell | null)[] = Array.from(
    { length: firstWeekday },
    () => null,
  )
  for (let day = 1; day <= total; day += 1) {
    const date = toIsoDate(year, month, day)
    cells.push({
      date,
      dayOfMonth: day,
      isToday: date === todayIso,
      entries: entriesByDate.get(date) ?? [],
    })
  }
  while (cells.length % 7 !== 0) cells.push(null)
  const weeks: (CalendarDayCell | null)[][] = []
  for (let i = 0; i < cells.length; i += 7) {
    weeks.push(cells.slice(i, i + 7))
  }
  return weeks
}

// Composition only: strings + API behavior wired into the pure view.
export function TeamCalendar({ orgId, onViewRequest }: TeamCalendarProps) {
  const { t, i18n } = useTranslation("leave")
  const now = new Date()
  const [year, setYear] = useState(now.getUTCFullYear())
  const [month, setMonth] = useState(now.getUTCMonth())

  const from = toIsoDate(year, month, 1)
  const to = toIsoDate(year, month, daysInMonth(year, month))
  const { entries, isLoading, isError, error } = useTeamCalendarQuery(orgId, {
    from,
    to,
  })

  const entriesByDate = useMemo(() => {
    const map = new Map<string, TeamCalendarEntryDto[]>()
    for (const entry of entries) {
      const list = map.get(entry.date) ?? []
      list.push(entry)
      map.set(entry.date, list)
    }
    return map
  }, [entries])

  const todayIso = toIsoDate(
    now.getUTCFullYear(),
    now.getUTCMonth(),
    now.getUTCDate(),
  )

  const weeks = useMemo(
    () => buildWeeks(year, month, entriesByDate, todayIso),
    [year, month, entriesByDate, todayIso],
  )

  const copy: TeamCalendarViewCopy = useMemo(() => {
    const weekdayNames: string[] = []
    // 2026-12-06 is a Sunday; the short weekday names start from Sunday.
    for (let i = 0; i < 7; i += 1) {
      weekdayNames.push(
        new Intl.DateTimeFormat(i18n.language, { weekday: "short" }).format(
          new Date(Date.UTC(2026, 11, 6 + i)),
        ),
      )
    }
    return {
      title: t("calendar.title"),
      description: t("calendar.description"),
      previousMonth: t("calendar.previousMonth"),
      nextMonth: t("calendar.nextMonth"),
      emptyTitle: t("calendar.empty.title"),
      emptyDescription: t("calendar.empty.description"),
      weekdayNames,
      unknownType: t("table.unknownType"),
      unknownEmployee: t("table.unknownEmployee"),
    }
  }, [t, i18n.language])

  const monthLabel = useMemo(
    () =>
      new Intl.DateTimeFormat(i18n.language, {
        month: "long",
        year: "numeric",
      }).format(new Date(Date.UTC(year, month, 1))),
    [i18n.language, year, month],
  )

  const shiftMonth = (delta: number) => {
    const next = new Date(Date.UTC(year, month + delta, 1))
    setYear(next.getUTCFullYear())
    setMonth(next.getUTCMonth())
  }

  return (
    <TeamCalendarView
      copy={copy}
      monthLabel={monthLabel}
      weeks={weeks}
      isLoading={isLoading}
      isEmpty={!isLoading && !isError && entries.length === 0}
      errorMessage={
        isError ? (parseApiError(error).message ?? null) : null
      }
      onPreviousMonth={() => shiftMonth(-1)}
      onNextMonth={() => shiftMonth(1)}
      onViewRequest={onViewRequest}
    />
  )
}
