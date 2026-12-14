import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getHolidayDisplayName } from "../lib/attendance-preview.js"
import type { HolidayDto } from "../types.js"

export type HolidayColumnsCopy = {
  name: string
  calendar: string
  date: string
  paid: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (name: string) => string
  getCalendarName: (calendarId: string) => string | null
  unknownCalendar: string
  paidYes: string
  paidNo: string
  formatDate: (iso: string) => string
}

type HolidayColumnsOptions = {
  copy: HolidayColumnsCopy
  getActions: (holiday: HolidayDto) => RowAction[]
}

export function createHolidayColumns({
  copy,
  getActions,
}: HolidayColumnsOptions): ColumnDef<HolidayDto>[] {
  return [
    {
      accessorKey: "nameEn",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {getHolidayDisplayName(row.original)}
        </div>
      ),
    },
    {
      accessorKey: "calendarId",
      header: copy.calendar,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {copy.getCalendarName(row.original.calendarId) ??
            copy.unknownCalendar}
        </span>
      ),
    },
    {
      accessorKey: "date",
      header: copy.date,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.date}
        </span>
      ),
    },
    {
      accessorKey: "paid",
      header: copy.paid,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.paid ? copy.paidYes : copy.paidNo}
        </span>
      ),
    },
    {
      accessorKey: "createdAt",
      header: copy.created,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-xs tabular-nums">
          {copy.formatDate(row.original.createdAt)}
        </span>
      ),
    },
    createActionsColumn<HolidayDto>({
      headerLabel: copy.actions,
      triggerLabel: (holiday) =>
        copy.actionsFor(getHolidayDisplayName(holiday)),
      getActions,
    }),
  ]
}
