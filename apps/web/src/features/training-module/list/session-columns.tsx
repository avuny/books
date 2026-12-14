
import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { SessionStatusBadge } from "../components/index.js"
import type { TrainingSessionDto, TrainingSessionStatus } from "../types.js"

export type SessionColumnsCopy = {
  name: string
  course: string
  starts: string
  location: string
  capacity: string
  trainer: string
  status: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (sessionName: string) => string
  getStatusLabel: (status: TrainingSessionStatus) => string
  /** Session title in the UI locale, course-name fallback (D-TRN-3). */
  getSessionName: (session: TrainingSessionDto) => string
  getCourseName: (session: TrainingSessionDto) => string | null
  /** "{taken} of {capacity} seats taken", already localized. */
  seatsLabel: (session: TrainingSessionDto) => string
  formatDateTime: (iso: string) => string
  formatDate: (iso: string) => string
  unknownCourse: string
}

type SessionColumnsOptions = {
  copy: SessionColumnsCopy
  getActions: (session: TrainingSessionDto) => RowAction[]
}

export function createSessionColumns({
  copy,
  getActions,
}: SessionColumnsOptions): ColumnDef<TrainingSessionDto>[] {
  return [
    {
      id: "name",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {copy.getSessionName(row.original)}
        </div>
      ),
    },
    {
      id: "course",
      header: copy.course,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {copy.getCourseName(row.original) ?? copy.unknownCourse}
        </span>
      ),
    },
    {
      accessorKey: "startsAt",
      header: copy.starts,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {copy.formatDateTime(row.original.startsAt)}
        </span>
      ),
    },
    {
      accessorKey: "location",
      header: copy.location,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.location ?? "—"}
        </span>
      ),
    },
    {
      id: "capacity",
      header: copy.capacity,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {copy.seatsLabel(row.original)}
        </span>
      ),
    },
    {
      accessorKey: "trainerName",
      header: copy.trainer,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.trainerName ?? "—"}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <SessionStatusBadge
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
    createActionsColumn<TrainingSessionDto>({
      headerLabel: copy.actions,
      triggerLabel: (session) =>
        copy.actionsFor(copy.getSessionName(session)),
      getActions,
    }),
  ]
}
