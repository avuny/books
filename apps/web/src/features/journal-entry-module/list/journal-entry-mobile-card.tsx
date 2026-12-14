import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { JournalEntryStatusBadge } from "../components"
import { formatJournalDate, formatMinorAmount } from "../lib"
import type { JournalEntryListItemDto, JournalEntryStatus } from "../types"

type JournalEntryMobileCardProps = {
  entry: JournalEntryListItemDto
  copy: {
    dateLabel: string
    amountLabel: string
    locale: string
    getStatusLabel: (status: JournalEntryStatus | string) => string
  }
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

// UI only. No i18n, API, auth or navigation knowledge.
export function JournalEntryMobileCard({
  entry,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: JournalEntryMobileCardProps) {
  return (
    <DataTableMobileCard
      title={entry.entryNumber}
      badge={
        <JournalEntryStatusBadge
          status={entry.status}
          label={copy.getStatusLabel(entry.status)}
        />
      }
      fields={[
        {
          label: copy.dateLabel,
          value: formatJournalDate(entry.date, copy.locale),
        },
        {
          label: copy.amountLabel,
          value: formatMinorAmount(
            entry.totalDebit,
            entry.currency,
            copy.locale
          ),
        },
      ]}
      actions={
        <DataTableRowActions
          actions={actions}
          triggerLabel={actionsTriggerLabel}
        />
      }
      onClick={onClick}
    />
  )
}
