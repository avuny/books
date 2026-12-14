import type { ColumnDef } from "@tanstack/react-table"
import {
  createActionsColumn,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { JournalEntryStatusBadge } from "../components"
import { formatJournalDate, formatMinorAmount } from "../lib"
import type { JournalEntryListItemDto, JournalEntryStatus } from "../types"

export type JournalEntryColumnsCopy = {
  entryNumber: string
  date: string
  description: string
  status: string
  amount: string
  actions: string
  actionsFor: (entryNumber: string) => string
  getStatusLabel: (status: JournalEntryStatus | string) => string
  /** Locale for dates and amounts, already resolved by the container. */
  locale: string
}

type JournalEntryColumnsOptions = {
  copy: JournalEntryColumnsCopy
  getActions: (item: JournalEntryListItemDto) => RowAction[]
}

// UI only. No i18n, API, auth or navigation knowledge.
export function createJournalEntryColumns({
  copy,
  getActions,
}: JournalEntryColumnsOptions): ColumnDef<JournalEntryListItemDto>[] {
  return [
    {
      accessorKey: "entryNumber",
      header: copy.entryNumber,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="font-medium text-foreground">
          {row.original.entryNumber}
        </div>
      ),
    },
    {
      accessorKey: "date",
      header: copy.date,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="text-muted-foreground tabular-nums">
          {formatJournalDate(row.original.date, copy.locale)}
        </div>
      ),
    },
    {
      accessorKey: "description",
      header: copy.description,
      enableSorting: false,
      cell: ({ row }) => (
        <div className="max-w-64 truncate text-muted-foreground">
          {row.original.description ?? "—"}
        </div>
      ),
    },
    {
      id: "status",
      header: copy.status,
      enableSorting: false,
      cell: ({ row }) => (
        <JournalEntryStatusBadge
          status={row.original.status}
          label={copy.getStatusLabel(row.original.status)}
        />
      ),
    },
    {
      accessorKey: "totalDebit",
      header: copy.amount,
      enableSorting: false,
      cell: ({ row }) => (
        <span className="text-foreground tabular-nums">
          {formatMinorAmount(
            row.original.totalDebit,
            row.original.currency,
            copy.locale
          )}
        </span>
      ),
    },
    createActionsColumn<JournalEntryListItemDto>({
      headerLabel: copy.actions,
      triggerLabel: (item) => copy.actionsFor(item.entryNumber),
      getActions,
    }),
  ]
}
