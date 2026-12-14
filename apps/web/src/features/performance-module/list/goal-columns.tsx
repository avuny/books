import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { GoalStatusBadge } from "../components/index.js"
import type { GoalDto, GoalStatus } from "../types.js"

export type GoalColumnsCopy = {
  title: string
  employee: string
  cycle: string
  weight: string
  progress: string
  due: string
  status: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (goalTitle: string) => string
  getStatusLabel: (status: GoalStatus) => string
  formatDate: (iso: string) => string
  /** Resolved client-side; null when the cycle is not on the names page. */
  getCycleName: (cycleId: string) => string | null
  /** Shown when the employee name cannot be resolved. */
  unknownEmployee: string
  /** Shown when the cycle name cannot be resolved. */
  unknownCycle: string
}

type GoalColumnsOptions = {
  copy: GoalColumnsCopy
  getActions: (goal: GoalDto) => RowAction[]
}

export function createGoalColumns({
  copy,
  getActions,
}: GoalColumnsOptions): ColumnDef<GoalDto>[] {
  return [
    {
      accessorKey: "title",
      header: copy.title,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">{row.original.title}</div>
      ),
    },
    {
      accessorKey: "employeeId",
      header: copy.employee,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.employeeName ?? copy.unknownEmployee}
        </span>
      ),
    },
    {
      accessorKey: "cycleId",
      header: copy.cycle,
      enableSorting: false,
      cell: ({ row }) =>
        row.original.cycleId ? (
          <span className="text-sm text-muted-foreground">
            {copy.getCycleName(row.original.cycleId) ?? copy.unknownCycle}
          </span>
        ) : (
          <span className="text-sm text-muted-foreground">—</span>
        ),
    },
    {
      accessorKey: "weightBps",
      header: copy.weight,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.weightBps}
        </span>
      ),
    },
    {
      accessorKey: "progress",
      header: copy.progress,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.progress}%
        </span>
      ),
    },
    {
      accessorKey: "dueDate",
      header: copy.due,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.dueDate ? copy.formatDate(row.original.dueDate) : "—"}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <GoalStatusBadge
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
    createActionsColumn<GoalDto>({
      headerLabel: copy.actions,
      triggerLabel: (goal) => copy.actionsFor(goal.title),
      getActions,
    }),
  ]
}
