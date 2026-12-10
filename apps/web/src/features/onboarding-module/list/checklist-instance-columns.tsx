import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ChecklistInstanceStatusBadge } from "../components/index.js"
import type {
  ChecklistInstanceDto,
  ChecklistInstanceStatus,
} from "../types.js"

export type ChecklistInstanceColumnsCopy = {
  employee: string
  template: string
  status: string
  due: string
  progress: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (instanceName: string) => string
  getStatusLabel: (status: ChecklistInstanceStatus) => string
  formatDate: (iso: string) => string
  /** Resolved client-side; null when the employee is not on the names page. */
  getEmployeeName: (employeeId: string) => string | null
  /** Resolved client-side; null when the template is not on the names page. */
  getTemplateName: (templateId: string) => string | null
  /** Shown when the employee name cannot be resolved. */
  unknownEmployee: string
  /** Shown when the template name cannot be resolved. */
  unknownTemplate: string
}

type ChecklistInstanceColumnsOptions = {
  copy: ChecklistInstanceColumnsCopy
  getActions: (instance: ChecklistInstanceDto) => RowAction[]
}

export function createChecklistInstanceColumns({
  copy,
  getActions,
}: ChecklistInstanceColumnsOptions): ColumnDef<ChecklistInstanceDto>[] {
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
      accessorKey: "templateId",
      header: copy.template,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {copy.getTemplateName(row.original.templateId) ??
            copy.unknownTemplate}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <ChecklistInstanceStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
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
      id: "progress",
      header: copy.progress,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.completedItems}/{row.original.totalItems}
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
    createActionsColumn<ChecklistInstanceDto>({
      headerLabel: copy.actions,
      triggerLabel: (instance) =>
        copy.actionsFor(
          copy.getEmployeeName(instance.employeeId) ?? instance.employeeId,
        ),
      getActions,
    }),
  ]
}
