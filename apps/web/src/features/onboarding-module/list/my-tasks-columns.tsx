import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ChecklistInstanceItemStatusBadge } from "../components/index.js"
import type {
  ChecklistInstanceItemStatus,
  MyChecklistTaskDto,
} from "../types.js"

export type MyChecklistTaskColumnsCopy = {
  title: string
  owner: string
  due: string
  status: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (taskTitle: string) => string
  getStatusLabel: (status: ChecklistInstanceItemStatus) => string
  getOwnerRoleLabel: (role: MyChecklistTaskDto["ownerRole"]) => string
  formatDate: (iso: string) => string
}

type MyChecklistTaskColumnsOptions = {
  copy: MyChecklistTaskColumnsCopy
  getActions: (task: MyChecklistTaskDto) => RowAction[]
}

export function createMyChecklistTaskColumns({
  copy,
  getActions,
}: MyChecklistTaskColumnsOptions): ColumnDef<MyChecklistTaskDto>[] {
  return [
    {
      accessorKey: "titleEn",
      header: copy.title,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {row.original.titleEn}
        </div>
      ),
    },
    {
      accessorKey: "ownerRole",
      header: copy.owner,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {copy.getOwnerRoleLabel(row.original.ownerRole)}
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
        <ChecklistInstanceItemStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
      ),
    },
    createActionsColumn<MyChecklistTaskDto>({
      headerLabel: copy.actions,
      triggerLabel: (task) => copy.actionsFor(task.titleEn),
      getActions,
    }),
  ]
}
