import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ExpenseStatusBadge } from "../components/index.js"
import type { ExpenseAdvanceDto, ExpenseAdvanceStatus } from "../types.js"

export type ExpenseAdvanceMobileCardCopy = {
  amountLabel: string
  balanceLabel: string
  decidedByLabel: string
  createdLabel: string
  getAdvanceStatusLabel: (status: ExpenseAdvanceStatus) => string
  formatDate: (iso: string) => string
  formatMoney: (amountMinor: string, currency: string) => string
  getEmployeeName: (employeeId: string) => string | null
  unknownEmployee: string
  /** Decided-by text; never the raw user id (#1610). */
  formatApprover: (decidedBy: string | null) => string
}

export type ExpenseAdvanceMobileCardProps = {
  advance: ExpenseAdvanceDto
  copy: ExpenseAdvanceMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function ExpenseAdvanceMobileCard({
  advance,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: ExpenseAdvanceMobileCardProps) {
  return (
    <DataTableMobileCard
      title={copy.getEmployeeName(advance.employeeId) ?? copy.unknownEmployee}
      badge={
        <ExpenseStatusBadge
          kind="advance"
          status={advance.status}
          label={copy.getAdvanceStatusLabel(advance.status)}
        />
      }
      fields={[
        {
          label: copy.amountLabel,
          value: copy.formatMoney(advance.amountMinor, advance.currency),
        },
        {
          label: copy.balanceLabel,
          value: copy.formatMoney(advance.balanceMinor, advance.currency),
        },
        {
          label: copy.decidedByLabel,
          value: copy.formatApprover(advance.decidedBy),
        },
        {
          label: copy.createdLabel,
          value: copy.formatDate(advance.createdAt),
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
