import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ExpenseStatusBadge } from "../components/index.js"
import type { ExpenseAdvanceDto, ExpenseAdvanceStatus } from "../types.js"

export type ExpenseAdvanceColumnsCopy = {
  employee: string
  amount: string
  balance: string
  status: string
  decidedBy: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (advanceName: string) => string
  getAdvanceStatusLabel: (status: ExpenseAdvanceStatus) => string
  formatDate: (iso: string) => string
  formatMoney: (amountMinor: string, currency: string) => string
  /** Resolved client-side; null when the employee is not on the names page. */
  getEmployeeName: (employeeId: string) => string | null
  /** Shown when the employee name cannot be resolved. */
  unknownEmployee: string
  /**
   * The decided-by cell: the approver's permitted display name, the
   * localized fallback when it cannot be resolved, or the empty
   * placeholder before a decision. Never the raw user id (#1610).
   */
  formatApprover: (decidedBy: string | null) => string
}

type ExpenseAdvanceColumnsOptions = {
  copy: ExpenseAdvanceColumnsCopy
  getActions: (advance: ExpenseAdvanceDto) => RowAction[]
}

export function createExpenseAdvanceColumns({
  copy,
  getActions,
}: ExpenseAdvanceColumnsOptions): ColumnDef<ExpenseAdvanceDto>[] {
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
      accessorKey: "amountMinor",
      header: copy.amount,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm font-medium text-foreground tabular-nums">
          {copy.formatMoney(row.original.amountMinor, row.original.currency)}
        </span>
      ),
    },
    {
      accessorKey: "balanceMinor",
      header: copy.balance,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {copy.formatMoney(row.original.balanceMinor, row.original.currency)}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <ExpenseStatusBadge
          kind="advance"
          status={row.original.status}
          label={copy.getAdvanceStatusLabel(row.original.status)}
        />
      ),
    },
    {
      accessorKey: "decidedBy",
      header: copy.decidedBy,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {copy.formatApprover(row.original.decidedBy)}
        </span>
      ),
    },
    {
      accessorKey: "createdAt",
      header: copy.created,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-xs text-muted-foreground tabular-nums">
          {copy.formatDate(row.original.createdAt)}
        </span>
      ),
    },
    createActionsColumn<ExpenseAdvanceDto>({
      headerLabel: copy.actions,
      triggerLabel: (advance) =>
        copy.actionsFor(
          copy.getEmployeeName(advance.employeeId) ?? advance.employeeId,
        ),
      getActions,
    }),
  ]
}
