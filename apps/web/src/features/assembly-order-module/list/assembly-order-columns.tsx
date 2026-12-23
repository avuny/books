import type { ReactNode } from "react"
import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import type { AssemblyOrderListRow } from "../types"

export type AssemblyOrderColumnsCopy = {
  number: string
  date: string
  outputItem: string
  outputQty: string
  warehouse: string
  totalCost: string
  status: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (number: string) => string
  /** Already localized: "Draft", "Posted", ... */
  getStatusLabel: (status: AssemblyOrderListRow["status"]) => string
  /** Already formatted for the organization currency; "—" when there is no total. */
  formatMoney: (minor: string | null) => string
}

type AssemblyOrderColumnsOptions = {
  copy: AssemblyOrderColumnsCopy
  getActions: (order: AssemblyOrderListRow) => RowAction[]
  /** Renders the order number; the list supplies the link so columns stay router-free. */
  renderNumber: (order: AssemblyOrderListRow) => ReactNode
}

// UI only. No i18n, API, auth or navigation knowledge.
export function createAssemblyOrderColumns({
  copy,
  getActions,
  renderNumber,
}: AssemblyOrderColumnsOptions): ColumnDef<AssemblyOrderListRow>[] {
  return [
    {
      accessorKey: "number",
      header: copy.number,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {renderNumber(row.original)}
        </div>
      ),
    },
    {
      id: "assemblyDate",
      header: copy.date,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground tabular-nums">
          {row.original.assemblyDate}
        </span>
      ),
    },
    {
      id: "outputItem",
      header: copy.outputItem,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.outputItemName ?? row.original.outputItemId ?? "—"}
        </span>
      ),
    },
    {
      id: "outputQty",
      header: copy.outputQty,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground tabular-nums">
          {row.original.outputQty ?? "—"}
        </span>
      ),
    },
    {
      id: "warehouse",
      header: copy.warehouse,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {row.original.warehouseName ?? row.original.warehouseId}
        </span>
      ),
    },
    {
      id: "totalCost",
      header: copy.totalCost,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground tabular-nums">
          {copy.formatMoney(row.original.totalCostMinor)}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground">
          {copy.getStatusLabel(row.original.status)}
        </span>
      ),
    },
    createActionsColumn<AssemblyOrderListRow>({
      headerLabel: copy.actions,
      triggerLabel: (order) => copy.actionsFor(order.number),
      getActions,
    }),
  ]
}
