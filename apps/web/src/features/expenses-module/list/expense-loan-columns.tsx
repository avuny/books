import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ExpenseStatusBadge } from "../components/index.js"
import type { ExpenseLoanDto, ExpenseLoanStatus } from "../types.js"

export type ExpenseLoanColumnsCopy = {
  employee: string
  principal: string
  outstanding: string
  installments: string
  status: string
  decidedBy: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (loanName: string) => string
  getLoanStatusLabel: (status: ExpenseLoanStatus) => string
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

type ExpenseLoanColumnsOptions = {
  copy: ExpenseLoanColumnsCopy
  getActions: (loan: ExpenseLoanDto) => RowAction[]
}

export function createExpenseLoanColumns({
  copy,
  getActions,
}: ExpenseLoanColumnsOptions): ColumnDef<ExpenseLoanDto>[] {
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
      accessorKey: "principalMinor",
      header: copy.principal,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm font-medium text-foreground tabular-nums">
          {copy.formatMoney(row.original.principalMinor, row.original.currency)}
        </span>
      ),
    },
    {
      accessorKey: "outstandingMinor",
      header: copy.outstanding,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {copy.formatMoney(
            row.original.outstandingMinor,
            row.original.currency,
          )}
        </span>
      ),
    },
    {
      accessorKey: "installmentCount",
      header: copy.installments,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {row.original.installmentCount}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <ExpenseStatusBadge
          kind="loan"
          status={row.original.status}
          label={copy.getLoanStatusLabel(row.original.status)}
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
    createActionsColumn<ExpenseLoanDto>({
      headerLabel: copy.actions,
      triggerLabel: (loan) =>
        copy.actionsFor(
          copy.getEmployeeName(loan.employeeId) ?? loan.employeeId,
        ),
      getActions,
    }),
  ]
}
