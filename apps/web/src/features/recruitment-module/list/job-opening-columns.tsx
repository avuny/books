import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { JobOpeningStatusBadge } from "../components/index.js"
import type {
  JobOpeningDto,
  JobOpeningStatus,
} from "../types.js"

export type JobOpeningColumnsCopy = {
  position: string
  status: string
  headcount: string
  hired: string
  remaining: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (openingName: string) => string
  getStatusLabel: (status: JobOpeningStatus) => string
  formatDate: (iso: string) => string
  /** Resolved client-side; null when the position is not on the names page. */
  getPositionName: (positionId: string) => string | null
  /** Shown when the position name cannot be resolved. */
  unknownPosition: string
}

type JobOpeningColumnsOptions = {
  copy: JobOpeningColumnsCopy
  getActions: (opening: JobOpeningDto) => RowAction[]
}

export function createJobOpeningColumns({
  copy,
  getActions,
}: JobOpeningColumnsOptions): ColumnDef<JobOpeningDto>[] {
  return [
    {
      accessorKey: "positionId",
      header: copy.position,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {copy.getPositionName(row.original.positionId) ??
            copy.unknownPosition}
        </div>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <JobOpeningStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
      ),
    },
    {
      accessorKey: "headcount",
      header: copy.headcount,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.headcount ?? "—"}
        </span>
      ),
    },
    {
      accessorKey: "hiredCount",
      header: copy.hired,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.hiredCount}
        </span>
      ),
    },
    {
      accessorKey: "remainingCount",
      header: copy.remaining,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.remainingCount ?? "—"}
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
    createActionsColumn<JobOpeningDto>({
      headerLabel: copy.actions,
      triggerLabel: (opening) =>
        copy.actionsFor(
          copy.getPositionName(opening.positionId) ?? opening.positionId,
        ),
      getActions,
    }),
  ]
}
