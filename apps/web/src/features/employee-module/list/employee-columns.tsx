import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getEmployeeDisplayName } from "../lib/employee-preview.js"
import { EmployeeStatusBadge } from "../components/index.js"
import type { EmployeeListItemDto, EmployeeStatus } from "../types.js"

export type EmployeeColumnsCopy = {
  name: string
  code: string
  status: string
  department: string
  branch: string
  hireDate: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (employeeName: string) => string
  getStatusLabel: (status: EmployeeStatus) => string
  formatDate: (iso: string) => string
}

type EmployeeColumnsOptions = {
  copy: EmployeeColumnsCopy
  getActions: (employee: EmployeeListItemDto) => RowAction[]
}

export function createEmployeeColumns({
  copy,
  getActions,
}: EmployeeColumnsOptions): ColumnDef<EmployeeListItemDto>[] {
  return [
    {
      accessorKey: "firstNameEn",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {getEmployeeDisplayName(row.original)}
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
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <EmployeeStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
      ),
    },
    {
      accessorKey: "departmentId",
      header: copy.department,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.departmentId ?? "—"}
        </span>
      ),
    },
    {
      accessorKey: "branchId",
      header: copy.branch,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.branchId ?? "—"}
        </span>
      ),
    },
    {
      accessorKey: "hireDate",
      header: copy.hireDate,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.hireDate ? copy.formatDate(row.original.hireDate) : "—"}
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
    createActionsColumn<EmployeeListItemDto>({
      headerLabel: copy.actions,
      triggerLabel: (employee) =>
        copy.actionsFor(getEmployeeDisplayName(employee)),
      getActions,
    }),
  ]
}
