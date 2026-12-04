import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getShiftDisplayName } from "../lib/attendance-preview.js"
import { AttendanceStatusBadge } from "../components/index.js"
import type { AttendanceStatus, ShiftDto } from "../types.js"

export type ShiftColumnsCopy = {
  name: string
  code: string
  startTime: string
  endTime: string
  breakMinutes: string
  graceMinutes: string
  status: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (name: string) => string
  getStatusLabel: (status: AttendanceStatus) => string
  formatDate: (iso: string) => string
}

type ShiftColumnsOptions = {
  copy: ShiftColumnsCopy
  getActions: (shift: ShiftDto) => RowAction[]
}

export function createShiftColumns({
  copy,
  getActions,
}: ShiftColumnsOptions): ColumnDef<ShiftDto>[] {
  return [
    {
      accessorKey: "nameEn",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {getShiftDisplayName(row.original)}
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
      accessorKey: "startTime",
      header: copy.startTime,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.startTime}
        </span>
      ),
    },
    {
      accessorKey: "endTime",
      header: copy.endTime,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.endTime}
        </span>
      ),
    },
    {
      accessorKey: "breakMinutes",
      header: copy.breakMinutes,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.breakMinutes}
        </span>
      ),
    },
    {
      accessorKey: "graceMinutes",
      header: copy.graceMinutes,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.graceMinutes}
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
    createActionsColumn<ShiftDto>({
      headerLabel: copy.actions,
      triggerLabel: (shift) => copy.actionsFor(getShiftDisplayName(shift)),
      getActions,
    }),
  ]
}
