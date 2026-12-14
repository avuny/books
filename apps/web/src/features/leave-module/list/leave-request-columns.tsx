import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { LeaveStatusBadge } from "../components/index.js"
import type { LeaveRequestDto, LeaveRequestStatus } from "../types.js"

export type LeaveRequestColumnsCopy = {
  employee: string
  type: string
  dates: string
  days: string
  status: string
  decidedBy: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (requestName: string) => string
  getStatusLabel: (status: LeaveRequestStatus) => string
  formatDate: (iso: string) => string
  formatDays: (halfUnits: number) => string
  /** Resolved client-side; null when the employee is not on the names page. */
  getEmployeeName: (employeeId: string) => string | null
  getLeaveTypeName: (leaveTypeId: string) => string | null
  /** Shown when the employee name cannot be resolved. */
  unknownEmployee: string
  unknownType: string
}

type LeaveRequestColumnsOptions = {
  copy: LeaveRequestColumnsCopy
  getActions: (request: LeaveRequestDto) => RowAction[]
}

export function createLeaveRequestColumns({
  copy,
  getActions,
}: LeaveRequestColumnsOptions): ColumnDef<LeaveRequestDto>[] {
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
      accessorKey: "leaveTypeId",
      header: copy.type,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {copy.getLeaveTypeName(row.original.leaveTypeId) ??
            copy.unknownType}
        </span>
      ),
    },
    {
      accessorKey: "startDate",
      header: copy.dates,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.startDate === row.original.endDate
            ? copy.formatDate(row.original.startDate)
            : `${copy.formatDate(row.original.startDate)} – ${copy.formatDate(row.original.endDate)}`}
        </span>
      ),
    },
    {
      accessorKey: "daysHalfUnits",
      header: copy.days,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {copy.formatDays(row.original.daysHalfUnits)}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <LeaveStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
      ),
    },
    {
      accessorKey: "decidedBy",
      header: copy.decidedBy,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.decidedBy ?? "—"}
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
    createActionsColumn<LeaveRequestDto>({
      headerLabel: copy.actions,
      triggerLabel: (request) =>
        copy.actionsFor(
          copy.getEmployeeName(request.employeeId) ?? request.employeeId,
        ),
      getActions,
    }),
  ]
}
