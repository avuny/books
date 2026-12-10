import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { FinalSettlementStatusBadge } from "../components/index.js"
import type {
  FinalSettlementListItemDto,
  FinalSettlementStatus,
} from "../types.js"

export type FinalSettlementColumnsCopy = {
  employee: string
  status: string
  net: string
  unrecovered: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (settlementName: string) => string
  getStatusLabel: (status: FinalSettlementStatus) => string
  formatDate: (iso: string) => string
  /** Amounts travel as minor-unit strings; null means masked (H7). */
  formatMinorUnits: (amountMinor: string | null) => string
  /** Resolved client-side; null when the employee is not on the names page. */
  getEmployeeName: (employeeId: string) => string | null
  /** Shown when the employee name cannot be resolved. */
  unknownEmployee: string
}

type FinalSettlementColumnsOptions = {
  copy: FinalSettlementColumnsCopy
  getActions: (settlement: FinalSettlementListItemDto) => RowAction[]
}

export function createFinalSettlementColumns({
  copy,
  getActions,
}: FinalSettlementColumnsOptions): ColumnDef<FinalSettlementListItemDto>[] {
  return [
    {
      accessorKey: "employeeId",
      header: copy.employee,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {copy.getEmployeeName(row.original.employeeId) ??
            copy.unknownEmployee}
        </div>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <FinalSettlementStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
      ),
    },
    {
      accessorKey: "netMinor",
      header: copy.net,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {copy.formatMinorUnits(row.original.netMinor)}
        </span>
      ),
    },
    {
      accessorKey: "unrecoveredMinor",
      header: copy.unrecovered,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-muted-foreground text-sm tabular-nums">
          {copy.formatMinorUnits(row.original.unrecoveredMinor)}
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
    createActionsColumn<FinalSettlementListItemDto>({
      headerLabel: copy.actions,
      triggerLabel: (settlement) =>
        copy.actionsFor(
          copy.getEmployeeName(settlement.employeeId) ??
            settlement.employeeId,
        ),
      getActions,
    }),
  ]
}
