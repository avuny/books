import type { ColumnDef } from "@tanstack/react-table"

import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ExpenseStatusBadge } from "../components/index.js"
import type { ExpenseCategoryDto, ExpenseCategoryStatus } from "../types.js"

export type ExpenseCategoryColumnsCopy = {
  code: string
  name: string
  requiresReceipt: string
  threshold: string
  status: string
  created: string
  actions: string
  /** aria-label of the row menu button. */
  actionsFor: (categoryName: string) => string
  getCategoryStatusLabel: (status: ExpenseCategoryStatus) => string
  formatDate: (iso: string) => string
  formatMoney: (amountMinor: string) => string
  /** Locale display name (nameAr for Arabic, nameEn otherwise). */
  getCategoryDisplayName: (category: ExpenseCategoryDto) => string
  yes: string
  no: string
  noThreshold: string
}

type ExpenseCategoryColumnsOptions = {
  copy: ExpenseCategoryColumnsCopy
  getActions: (category: ExpenseCategoryDto) => RowAction[]
}

export function createExpenseCategoryColumns({
  copy,
  getActions,
}: ExpenseCategoryColumnsOptions): ColumnDef<ExpenseCategoryDto>[] {
  return [
    {
      accessorKey: "code",
      header: copy.code,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {row.original.code}
        </div>
      ),
    },
    {
      id: "name",
      header: copy.name,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {copy.getCategoryDisplayName(row.original)}
        </span>
      ),
    },
    {
      accessorKey: "requiresReceipt",
      header: copy.requiresReceipt,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground">
          {row.original.requiresReceipt ? copy.yes : copy.no}
        </span>
      ),
    },
    {
      accessorKey: "approvalThresholdMinor",
      header: copy.threshold,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-sm text-muted-foreground tabular-nums">
          {row.original.approvalThresholdMinor === null
            ? copy.noThreshold
            : copy.formatMoney(row.original.approvalThresholdMinor)}
        </span>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <ExpenseStatusBadge
          kind="category"
          status={row.original.status}
          label={copy.getCategoryStatusLabel(row.original.status)}
        />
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
    createActionsColumn<ExpenseCategoryDto>({
      headerLabel: copy.actions,
      triggerLabel: (category) =>
        copy.actionsFor(copy.getCategoryDisplayName(category)),
      getActions,
    }),
  ]
}
