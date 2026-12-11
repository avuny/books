import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ReviewStatusBadge } from "../components/index.js"
import type { ReviewDto, ReviewStatus } from "../types.js"

export type ReviewColumnsCopy = {
  employee: string
  cycle: string
  status: string
  rating: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (reviewName: string) => string
  getStatusLabel: (status: ReviewStatus) => string
  formatDate: (iso: string) => string
  /** Resolved client-side; null when the cycle is not on the names page. */
  getCycleName: (cycleId: string) => string | null
  /** Shown when the employee name cannot be resolved. */
  unknownEmployee: string
  /** Shown when the cycle name cannot be resolved. */
  unknownCycle: string
}

type ReviewColumnsOptions = {
  copy: ReviewColumnsCopy
  getActions: (review: ReviewDto) => RowAction[]
}

export function createReviewColumns({
  copy,
  getActions,
}: ReviewColumnsOptions): ColumnDef<ReviewDto>[] {
  return [
    {
      accessorKey: "employeeId",
      header: copy.employee,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {row.original.employeeName ?? copy.unknownEmployee}
        </div>
      ),
    },
    {
      accessorKey: "cycleId",
      header: copy.cycle,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {copy.getCycleName(row.original.cycleId) ?? copy.unknownCycle}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <ReviewStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
      ),
    },
    {
      accessorKey: "finalRating",
      header: copy.rating,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.finalRating ?? "—"}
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
    createActionsColumn<ReviewDto>({
      headerLabel: copy.actions,
      triggerLabel: (review) =>
        copy.actionsFor(
          review.employeeName ?? review.employeeId,
        ),
      getActions,
    }),
  ]
}
