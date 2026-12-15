import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ChecklistTemplateTypeBadge } from "../components/index.js"
import type {
  ChecklistTemplateDto,
  ChecklistTemplateType,
} from "../types.js"

export type ChecklistTemplateColumnsCopy = {
  name: string
  type: string
  items: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (templateName: string) => string
  getTypeLabel: (type: ChecklistTemplateType) => string
  formatDate: (iso: string) => string
}

type ChecklistTemplateColumnsOptions = {
  copy: ChecklistTemplateColumnsCopy
  getActions: (template: ChecklistTemplateDto) => RowAction[]
}

export function createChecklistTemplateColumns({
  copy,
  getActions,
}: ChecklistTemplateColumnsOptions): ColumnDef<ChecklistTemplateDto>[] {
  return [
    {
      accessorKey: "nameEn",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {row.original.nameEn}
        </div>
      ),
    },
    {
      id: "type",
      header: copy.type,
      enableSorting: false,
      cell: ({ row }) => (
        <ChecklistTemplateTypeBadge
          type={row.original.type}
          label={copy.getTypeLabel(row.original.type)}
        />
      ),
    },
    {
      accessorKey: "itemCount",
      header: copy.items,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.itemCount}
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
    createActionsColumn<ChecklistTemplateDto>({
      headerLabel: copy.actions,
      triggerLabel: (template) => copy.actionsFor(template.nameEn),
      getActions,
    }),
  ]
}
