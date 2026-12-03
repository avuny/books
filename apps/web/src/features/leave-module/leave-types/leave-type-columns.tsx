import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getLeaveTypeDisplayName } from "../lib/leave-preview.js"
import type { LeaveTypeDto } from "../types.js"

export type LeaveTypeColumnsCopy = {
  name: string
  code: string
  paid: string
  requiresAttachment: string
  maxConsecutiveDays: string
  status: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (typeName: string) => string
  paidYes: string
  paidNo: string
  requiredYes: string
  requiredNo: string
  noLimit: string
  statusDraft: string
  statusActive: string
  statusInactive: string
  language: string
}

type LeaveTypeColumnsOptions = {
  copy: LeaveTypeColumnsCopy
  getActions: (leaveType: LeaveTypeDto) => RowAction[]
}

export function createLeaveTypeColumns({
  copy,
  getActions,
}: LeaveTypeColumnsOptions): ColumnDef<LeaveTypeDto>[] {
  return [
    {
      accessorKey: "nameEn",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {getLeaveTypeDisplayName(row.original, copy.language)}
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
      accessorKey: "requiresAttachment",
      header: copy.requiresAttachment,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.requiresAttachment
            ? copy.requiredYes
            : copy.requiredNo}
        </span>
      ),
    },
    {
      accessorKey: "maxConsecutiveDays",
      header: copy.maxConsecutiveDays,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.maxConsecutiveDays === null
            ? copy.noLimit
            : row.original.maxConsecutiveDays}
        </span>
      ),
    },
    {
      accessorKey: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.status === "ACTIVE"
            ? copy.statusActive
            : row.original.status === "DRAFT"
              ? copy.statusDraft
              : copy.statusInactive}
        </span>
      ),
    },
    createActionsColumn<LeaveTypeDto>({
      headerLabel: copy.actions,
      triggerLabel: (leaveType) =>
        copy.actionsFor(
          getLeaveTypeDisplayName(leaveType, copy.language),
        ),
      getActions,
    }),
  ]
}
