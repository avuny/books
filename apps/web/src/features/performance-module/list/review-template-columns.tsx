import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import type { ReviewTemplateDto } from "../types.js"

export type ReviewTemplateColumnsCopy = {
  name: string
  sections: string
  rating: string
  active: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (templateName: string) => string
  formatDate: (iso: string) => string
}

type ReviewTemplateColumnsOptions = {
  copy: ReviewTemplateColumnsCopy
  getActions: (template: ReviewTemplateDto) => RowAction[]
}

export function createReviewTemplateColumns({
  copy,
  getActions,
}: ReviewTemplateColumnsOptions): ColumnDef<ReviewTemplateDto>[] {
  return [
    {
      accessorKey: "name",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">{row.original.name}</div>
      ),
    },
    {
      id: "sections",
      header: copy.sections,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.sections.length}
        </span>
      ),
    },
    {
      id: "rating",
      header: copy.rating,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.ratingScale.min}–{row.original.ratingScale.max}
        </span>
      ),
    },
    {
      id: "active",
      header: copy.active,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.isActive ? copy.active : "—"}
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
    createActionsColumn<ReviewTemplateDto>({
      headerLabel: copy.actions,
      triggerLabel: (template) => copy.actionsFor(template.name),
      getActions,
    }),
  ]
}
