import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { LeadStatusBadge } from "../components/index.js"
import type { LeadListItemDto, LeadSource, LeadStatus } from "../types.js"

export type LeadColumnsCopy = {
  name: string
  company: string
  source: string
  status: string
  owner: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (leadName: string) => string
  getStatusLabel: (status: LeadStatus) => string
  getSourceLabel: (source: LeadSource | null) => string
  getOwnerName: (ownerId: string) => string | null
  unknownOwner: string
  formatDate: (iso: string) => string
}

type LeadColumnsOptions = {
  copy: LeadColumnsCopy
  getActions: (lead: LeadListItemDto) => RowAction[]
}

export function createLeadColumns({
  copy,
  getActions,
}: LeadColumnsOptions): ColumnDef<LeadListItemDto>[] {
  return [
    {
      accessorKey: "contactName",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {row.original.contactName}
        </div>
      ),
    },
    {
      accessorKey: "companyName",
      header: copy.company,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.companyName ?? "—"}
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
        <LeadStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
      ),
    },
    {
      accessorKey: "ownerId",
      header: copy.owner,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {copy.getOwnerName(row.original.ownerId) ?? copy.unknownOwner}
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
    createActionsColumn<LeadListItemDto>({
      headerLabel: copy.actions,
      triggerLabel: (lead) =>
        copy.actionsFor(lead.companyName ?? lead.contactName),
      getActions,
    }),
  ]
}
