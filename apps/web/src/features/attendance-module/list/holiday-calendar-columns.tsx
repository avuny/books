import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getHolidayCalendarDisplayName } from "../lib/attendance-preview.js"
import { AttendanceStatusBadge } from "../components/index.js"
import type { AttendanceStatus, HolidayCalendarDto } from "../types.js"

export type HolidayCalendarColumnsCopy = {
  name: string
  code: string
  branch: string
  status: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (name: string) => string
  getStatusLabel: (status: AttendanceStatus) => string
  getBranchName: (branchId: string) => string | null
  unknownBranch: string
  wholeOrganization: string
  formatDate: (iso: string) => string
}

type HolidayCalendarColumnsOptions = {
  copy: HolidayCalendarColumnsCopy
  getActions: (calendar: HolidayCalendarDto) => RowAction[]
}

export function createHolidayCalendarColumns({
  copy,
  getActions,
}: HolidayCalendarColumnsOptions): ColumnDef<HolidayCalendarDto>[] {
  return [
    {
      accessorKey: "nameEn",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {getHolidayCalendarDisplayName(row.original)}
        </div>
      ),
    },
    {
      accessorKey: "code",
      header: copy.code,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.code}
        </span>
      ),
    },
    {
      accessorKey: "branchId",
      header: copy.branch,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.branchId
            ? (copy.getBranchName(row.original.branchId) ??
              copy.unknownBranch)
            : copy.wholeOrganization}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <AttendanceStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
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
    createActionsColumn<HolidayCalendarDto>({
      headerLabel: copy.actions,
      triggerLabel: (calendar) =>
        copy.actionsFor(getHolidayCalendarDisplayName(calendar)),
      getActions,
    }),
  ]
}
