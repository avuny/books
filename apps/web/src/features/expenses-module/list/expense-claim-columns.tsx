import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ExpenseStatusBadge } from "../components/index.js"
import { formatClaimEmployeeName } from "../lib/claim-employee-name.js"
import type { ExpenseClaimDto, ExpenseClaimStatus } from "../types.js"

export type ExpenseClaimColumnsCopy = {
  employee: string
  total: string
  lines: string
  status: string
  decidedBy: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (claimName: string) => string
  getClaimStatusLabel: (status: ExpenseClaimStatus) => string
  formatDate: (iso: string) => string
  formatMoney: (amountMinor: string, currency: string) => string
  /** Resolved client-side; null when the employee is not on the names page. */
  getEmployeeName: (employeeId: string) => string | null
  /** Shown when the employee name cannot be resolved. */
  unknownEmployee: string
  /**
   * The decided-by cell: the approver's permitted display name, the
   * `approverNameNotShown` copy when it cannot be resolved, or the empty
   * placeholder before a decision. Never the raw user id (#1607).
   */
  formatApprover: (decidedBy: string | null) => string
}

type ExpenseClaimColumnsOptions = {
  copy: ExpenseClaimColumnsCopy
  getActions: (claim: ExpenseClaimDto) => RowAction[]
}

export function createExpenseClaimColumns({
  copy,
  getActions,
}: ExpenseClaimColumnsOptions): ColumnDef<ExpenseClaimDto>[] {
  return [
    {
      accessorKey: "employeeId",
      header: copy.employee,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {formatClaimEmployeeName(
            row.original.employeeId,
            copy.getEmployeeName,
            copy.unknownEmployee
          )}
        </div>
      ),
    },
    {
      accessorKey: "totalAmountMinor",
      header: copy.total,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm font-medium text-foreground tabular-nums">
          {copy.formatMoney(
            row.original.totalAmountMinor,
            row.original.currency,
          )}
        </span>
      ),
    },
    {
      id: "lines",
      header: copy.lines,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {row.original.lines.length}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <ExpenseStatusBadge
          kind="claim"
          status={row.original.status}
          label={copy.getClaimStatusLabel(row.original.status)}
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
    createActionsColumn<ExpenseClaimDto>({
      headerLabel: copy.actions,
      triggerLabel: (claim) =>
        copy.actionsFor(
          formatClaimEmployeeName(
            claim.employeeId,
            copy.getEmployeeName,
            copy.unknownEmployee
          )
        ),
      getActions,
    }),
  ]
}
