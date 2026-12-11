import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { FeedbackRequestStatusBadge } from "../components/index.js"
import type { FeedbackRequestDto, FeedbackRequestStatus } from "../types.js"

export type FeedbackRequestColumnsCopy = {
  respondent: string
  anonymous: string
  status: string
  submitted: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (respondentName: string) => string
  getStatusLabel: (status: FeedbackRequestStatus) => string
  formatDateTime: (iso: string) => string
  /** Shown when the respondent name cannot be resolved. */
  unknownEmployee: string
}

type FeedbackRequestColumnsOptions = {
  copy: FeedbackRequestColumnsCopy
  getActions: (request: FeedbackRequestDto) => RowAction[]
}

export function createFeedbackRequestColumns({
  copy,
  getActions,
}: FeedbackRequestColumnsOptions): ColumnDef<FeedbackRequestDto>[] {
  return [
    {
      accessorKey: "respondentId",
      header: copy.respondent,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {row.original.respondentName ?? copy.unknownEmployee}
        </div>
      ),
    },
    {
      id: "anonymous",
      header: copy.anonymous,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.isAnonymous ? copy.anonymous : "—"}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <FeedbackRequestStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
      ),
    },
    {
      accessorKey: "submittedAt",
      header: copy.submitted,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.submittedAt
            ? copy.formatDateTime(row.original.submittedAt)
            : "—"}
        </span>
      ),
    },
    createActionsColumn<FeedbackRequestDto>({
      headerLabel: copy.actions,
      triggerLabel: (request) =>
        copy.actionsFor(
          request.respondentName ?? request.respondentId,
        ),
      getActions,
    }),
  ]
}
