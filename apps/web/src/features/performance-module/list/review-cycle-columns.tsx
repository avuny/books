import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ReviewCycleStatusBadge } from "../components/index.js"
import type { ReviewCycleDto, ReviewCycleStatus } from "../types.js"

export type ReviewCycleColumnsCopy = {
  name: string
  period: string
  status: string
  reviews: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (cycleName: string) => string
  getStatusLabel: (status: ReviewCycleStatus) => string
  formatDate: (iso: string) => string
}

type ReviewCycleColumnsOptions = {
  copy: ReviewCycleColumnsCopy
  getActions: (cycle: ReviewCycleDto) => RowAction[]
}

export function createReviewCycleColumns({
  copy,
  getActions,
}: ReviewCycleColumnsOptions): ColumnDef<ReviewCycleDto>[] {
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
      id: "period",
      header: copy.period,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {copy.formatDate(row.original.periodStart)} –{" "}
          {copy.formatDate(row.original.periodEnd)}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <ReviewCycleStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
      ),
    },
    {
      accessorKey: "reviewCount",
      header: copy.reviews,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.reviewCount}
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
    createActionsColumn<ReviewCycleDto>({
      headerLabel: copy.actions,
      triggerLabel: (cycle) => copy.actionsFor(cycle.name),
      getActions,
    }),
  ]
}
