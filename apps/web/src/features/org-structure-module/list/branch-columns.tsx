import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getOrgDisplayName } from "../lib/org-structure-preview.js"
import { OrgStatusBadge } from "../components/index.js"
import type { BranchListItemDto, OrgStructureStatus } from "../types.js"

export type BranchColumnsCopy = {
  name: string
  code: string
  address: string
  status: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (name: string) => string
  getStatusLabel: (status: OrgStructureStatus) => string
  formatDate: (iso: string) => string
}

type BranchColumnsOptions = {
  copy: BranchColumnsCopy
  getActions: (branch: BranchListItemDto) => RowAction[]
}

export function createBranchColumns({
  copy,
  getActions,
}: BranchColumnsOptions): ColumnDef<BranchListItemDto>[] {
  return [
    {
      accessorKey: "name",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {getOrgDisplayName(row.original)}
        </div>
      ),
    },
    {
      accessorKey: "code",
      header: copy.code,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.code}
        </span>
      ),
    },
    {
      accessorKey: "address",
      header: copy.address,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm">
          {row.original.address ?? "—"}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <OrgStatusBadge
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
    createActionsColumn<BranchListItemDto>({
      headerLabel: copy.actions,
      triggerLabel: (branch) => copy.actionsFor(getOrgDisplayName(branch)),
      getActions,
    }),
  ]
}
