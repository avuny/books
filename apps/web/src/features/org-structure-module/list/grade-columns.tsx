import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { getOrgDisplayName } from "../lib/org-structure-preview.js"
import { OrgStatusBadge } from "../components/index.js"
import type { GradeListItemDto, OrgStructureStatus } from "../types.js"

export type GradeColumnsCopy = {
  name: string
  code: string
  rank: string
  status: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (name: string) => string
  getStatusLabel: (status: OrgStructureStatus) => string
  formatDate: (iso: string) => string
}

type GradeColumnsOptions = {
  copy: GradeColumnsCopy
  getActions: (grade: GradeListItemDto) => RowAction[]
}

// The salary band is never a list column: it is sensitive and only ever
// shown on the grade detail, to callers with `read_sensitive:hr-grade`.
export function createGradeColumns({
  copy,
  getActions,
}: GradeColumnsOptions): ColumnDef<GradeListItemDto>[] {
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
      accessorKey: "rank",
      header: copy.rank,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {row.original.rank}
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
    createActionsColumn<GradeListItemDto>({
      headerLabel: copy.actions,
      triggerLabel: (grade) => copy.actionsFor(getOrgDisplayName(grade)),
      getActions,
    }),
  ]
}
