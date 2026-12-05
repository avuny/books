import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import type { AssemblyCostTypeDto } from "../types"

export type AssemblyCostTypeColumnsCopy = {
  name: string
  kind: string
  rate: string
  unitLabel: string
  expenseAccount: string
  status: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (costTypeName: string) => string
  /** Already localized: "Labor", "Machine time", ... */
  getKindLabel: (kind: AssemblyCostTypeDto["kind"]) => string
  /** Already formatted for the organization currency; "—" when no rate. */
  formatRate: (costType: AssemblyCostTypeDto) => string
  /** Already formatted "5600 Manufacturing Cost Absorbed"; "—" when the type names no account. */
  formatExpenseAccount: (costType: AssemblyCostTypeDto) => string
  /** Already localized: "Default" / "Active" / "Inactive". */
  getStatusLabel: (costType: AssemblyCostTypeDto) => string
}

type AssemblyCostTypeColumnsOptions = {
  copy: AssemblyCostTypeColumnsCopy
  getActions: (costType: AssemblyCostTypeDto) => RowAction[]
}

// UI only. No i18n, API, auth or navigation knowledge.
export function createAssemblyCostTypeColumns({
  copy,
  getActions,
}: AssemblyCostTypeColumnsOptions): ColumnDef<AssemblyCostTypeDto>[] {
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
      id: "kind",
      header: copy.kind,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {copy.getKindLabel(row.original.kind)}
        </span>
      ),
    },
    {
      id: "rate",
      header: copy.rate,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground tabular-nums">
          {copy.formatRate(row.original)}
        </span>
      ),
    },
    {
      id: "unitLabel",
      header: copy.unitLabel,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.unitLabel ?? "—"}
        </span>
      ),
    },
    {
      id: "expenseAccount",
      header: copy.expenseAccount,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {copy.formatExpenseAccount(row.original)}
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
    createActionsColumn<AssemblyCostTypeDto>({
      headerLabel: copy.actions,
      triggerLabel: (costType) => copy.actionsFor(costType.name),
      getActions,
    }),
  ]
}
