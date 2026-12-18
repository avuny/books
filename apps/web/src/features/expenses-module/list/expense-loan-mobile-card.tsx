import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ExpenseStatusBadge } from "../components/index.js"
import type { ExpenseLoanDto, ExpenseLoanStatus } from "../types.js"

export type ExpenseLoanMobileCardCopy = {
  principalLabel: string
  outstandingLabel: string
  installmentsLabel: string
  decidedByLabel: string
  createdLabel: string
  getLoanStatusLabel: (status: ExpenseLoanStatus) => string
  formatDate: (iso: string) => string
  formatMoney: (amountMinor: string, currency: string) => string
  getEmployeeName: (employeeId: string) => string | null
  unknownEmployee: string
  /** Decided-by text; never the raw user id (#1610). */
  formatApprover: (decidedBy: string | null) => string
}

export type ExpenseLoanMobileCardProps = {
  loan: ExpenseLoanDto
  copy: ExpenseLoanMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function ExpenseLoanMobileCard({
  loan,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: ExpenseLoanMobileCardProps) {
  return (
    <DataTableMobileCard
      title={copy.getEmployeeName(loan.employeeId) ?? copy.unknownEmployee}
      badge={
        <ExpenseStatusBadge
          kind="loan"
          status={loan.status}
          label={copy.getLoanStatusLabel(loan.status)}
        />
      }
      fields={[
        {
          label: copy.principalLabel,
          value: copy.formatMoney(loan.principalMinor, loan.currency),
        },
        {
          label: copy.outstandingLabel,
          value: copy.formatMoney(loan.outstandingMinor, loan.currency),
        },
        {
          label: copy.installmentsLabel,
          value: String(loan.installmentCount),
        },
        {
          label: copy.decidedByLabel,
          value: copy.formatApprover(loan.decidedBy),
        },
        {
          label: copy.createdLabel,
          value: copy.formatDate(loan.createdAt),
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
