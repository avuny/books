import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getRecordDisplayName } from "../lib/attendance-preview.js"
import { formatMinutes, isoToTimeOfDay } from "../lib/attendance-dates.js"
import { AttendanceRecordStatusBadge } from "../components/index.js"
import type {
  AttendanceRecordDto,
  AttendanceRecordStatus,
  AttendanceSource,
} from "../types.js"

export type AttendanceColumnsCopy = {
  employee: string
  workDate: string
  checkIn: string
  checkOut: string
  source: string
  status: string
  lateMinutes: string
  earlyMinutes: string
  workedMinutes: string
  overtimeMinutes: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (name: string) => string
  getEmployeeName: (employeeId: string) => string | null
  unknownEmployee: string
  getSourceLabel: (source: AttendanceSource) => string
  getRecordStatusLabel: (status: AttendanceRecordStatus) => string
}

type AttendanceColumnsOptions = {
  copy: AttendanceColumnsCopy
  getActions: (record: AttendanceRecordDto) => RowAction[]
}

export function createAttendanceColumns({
  copy,
  getActions,
}: AttendanceColumnsOptions): ColumnDef<AttendanceRecordDto>[] {
  return [
    {
      accessorKey: "employeeId",
      header: copy.employee,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {copy.getEmployeeName(row.original.employeeId) ??
            copy.unknownEmployee}
        </div>
      ),
    },
    {
      accessorKey: "workDate",
      header: copy.workDate,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.workDate}
        </span>
      ),
    },
    {
      accessorKey: "checkInAt",
      header: copy.checkIn,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {isoToTimeOfDay(row.original.checkInAt)}
        </span>
      ),
    },
    {
      accessorKey: "checkOutAt",
      header: copy.checkOut,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.checkOutAt
            ? isoToTimeOfDay(row.original.checkOutAt)
            : "—"}
        </span>
      ),
    },
    {
      accessorKey: "source",
      header: copy.source,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {copy.getSourceLabel(row.original.source)}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <AttendanceRecordStatusBadge
          status={row.original.status}
          label={copy.getRecordStatusLabel(row.original.status)}
        />
      ),
    },
    {
      accessorKey: "lateMinutes",
      header: copy.lateMinutes,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {formatMinutes(row.original.lateMinutes)}
        </span>
      ),
    },
    {
      accessorKey: "earlyMinutes",
      header: copy.earlyMinutes,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {formatMinutes(row.original.earlyMinutes)}
        </span>
      ),
    },
    {
      accessorKey: "workedMinutes",
      header: copy.workedMinutes,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {formatMinutes(row.original.workedMinutes)}
        </span>
      ),
    },
    {
      accessorKey: "overtimeMinutes",
      header: copy.overtimeMinutes,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {formatMinutes(row.original.overtimeMinutes)}
        </span>
      ),
    },
    createActionsColumn<AttendanceRecordDto>({
      headerLabel: copy.actions,
      triggerLabel: (record) => copy.actionsFor(getRecordDisplayName(record)),
      getActions,
    }),
  ]
}
