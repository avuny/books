import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import type { ShiftAssignmentDto } from "../types.js"

export type ShiftAssignmentColumnsCopy = {
  employee: string
  shift: string
  effectiveFrom: string
  effectiveTo: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (name: string) => string
  getEmployeeName: (employeeId: string) => string | null
  unknownEmployee: string
  getShiftName: (shiftId: string) => string | null
  unknownShift: string
  formatDate: (iso: string) => string
}

type ShiftAssignmentColumnsOptions = {
  copy: ShiftAssignmentColumnsCopy
  getActions: (assignment: ShiftAssignmentDto) => RowAction[]
}

export function createShiftAssignmentColumns({
  copy,
  getActions,
}: ShiftAssignmentColumnsOptions): ColumnDef<ShiftAssignmentDto>[] {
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
      accessorKey: "shiftId",
      header: copy.shift,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {copy.getShiftName(row.original.shiftId) ?? copy.unknownShift}
        </span>
      ),
    },
    {
      accessorKey: "effectiveFrom",
      header: copy.effectiveFrom,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.effectiveFrom}
        </span>
      ),
    },
    {
      accessorKey: "effectiveTo",
      header: copy.effectiveTo,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.effectiveTo ?? "—"}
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
    createActionsColumn<ShiftAssignmentDto>({
      headerLabel: copy.actions,
      triggerLabel: (assignment) =>
        copy.actionsFor(
          copy.getEmployeeName(assignment.employeeId) ??
            copy.unknownEmployee,
        ),
      getActions,
    }),
  ]
}
