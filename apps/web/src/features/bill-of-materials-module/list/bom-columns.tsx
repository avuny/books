import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import type { BomDto } from "../types"

export type BomColumnsCopy = {
  code: string
  name: string
  outputItem: string
  outputQty: string
  lines: string
  status: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (bomName: string) => string
  /** Already localized: "Default" / "Active" / "Inactive". */
  getStatusLabel: (bom: BomDto) => string
  /** "5 kg" — output quantity with its unit symbol when known. */
  formatOutput: (bom: BomDto) => string
}

type BomColumnsOptions = {
  copy: BomColumnsCopy
  getActions: (bom: BomDto) => RowAction[]
}

// UI only. No i18n, API, auth or navigation knowledge.
export function createBomColumns({
  copy,
  getActions,
}: BomColumnsOptions): ColumnDef<BomDto>[] {
  return [
    {
      accessorKey: "code",
      header: copy.code,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">{row.original.code}</div>
      ),
    },
    {
      accessorKey: "name",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="text-foreground">{row.original.name}</div>
      ),
    },
    {
      id: "outputItem",
      header: copy.outputItem,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.outputItemName ?? row.original.outputItemId}
        </span>
      ),
    },
    {
      id: "outputQty",
      header: copy.outputQty,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground tabular-nums">
          {copy.formatOutput(row.original)}
        </span>
      ),
    },
    {
      accessorKey: "lineCount",
      header: copy.lines,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground tabular-nums">
          {row.original.lineCount}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {copy.getStatusLabel(row.original)}
        </span>
      ),
    },
    createActionsColumn<BomDto>({
      headerLabel: copy.actions,
      triggerLabel: (bom) => copy.actionsFor(bom.name),
      getActions,
    }),
  ]
}
