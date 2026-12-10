import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ApplicantStatusBadge } from "../components/index.js"
import type {
  ApplicantDto,
  ApplicantSource,
  ApplicantStatus,
} from "../types.js"

export type ApplicantColumnsCopy = {
  name: string
  email: string
  phone: string
  source: string
  status: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (applicantName: string) => string
  getStatusLabel: (status: ApplicantStatus) => string
  getSourceLabel: (source: ApplicantSource) => string
  formatDate: (iso: string) => string
  /** Shown when the applicant has no name on record (withdrawn). */
  unknownName: string
}

type ApplicantColumnsOptions = {
  copy: ApplicantColumnsCopy
  getActions: (applicant: ApplicantDto) => RowAction[]
}

export function createApplicantColumns({
  copy,
  getActions,
}: ApplicantColumnsOptions): ColumnDef<ApplicantDto>[] {
  return [
    {
      accessorKey: "fullName",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {row.original.fullName ?? copy.unknownName}
        </div>
      ),
    },
    {
      accessorKey: "email",
      header: copy.email,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.email ?? "—"}
        </span>
      ),
    },
    {
      accessorKey: "phone",
      header: copy.phone,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.phone ?? "—"}
        </span>
      ),
    },
    {
      accessorKey: "source",
      header: copy.source,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.source
            ? copy.getSourceLabel(row.original.source)
            : "—"}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <ApplicantStatusBadge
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
    createActionsColumn<ApplicantDto>({
      headerLabel: copy.actions,
      triggerLabel: (applicant) =>
        copy.actionsFor(applicant.fullName ?? copy.unknownName),
      getActions,
    }),
  ]
}
