import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ExpenseStatusBadge } from "../components/index.js"
import type { ExpenseClaimDto, ExpenseClaimStatus } from "../types.js"

export type ExpenseClaimMobileCardCopy = {
  totalLabel: string
  linesLabel: string
  decidedByLabel: string
  createdLabel: string
  getClaimStatusLabel: (status: ExpenseClaimStatus) => string
  formatDate: (iso: string) => string
  formatMoney: (amountMinor: string, currency: string) => string
  getEmployeeName: (employeeId: string) => string | null
  unknownEmployee: string
  /** Approver display name, readable fallback, or the empty placeholder (#1607). */
  formatApprover: (decidedBy: string | null) => string
}

export type ExpenseClaimMobileCardProps = {
  claim: ExpenseClaimDto
  copy: ExpenseClaimMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function ExpenseClaimMobileCard({
  claim,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: ExpenseClaimMobileCardProps) {
  return (
    <DataTableMobileCard
      title={copy.getEmployeeName(claim.employeeId) ?? copy.unknownEmployee}
      badge={
        <ExpenseStatusBadge
          kind="claim"
          status={claim.status}
          label={copy.getClaimStatusLabel(claim.status)}
        />
      }
      fields={[
        {
          label: copy.totalLabel,
          value: copy.formatMoney(claim.totalAmountMinor, claim.currency),
        },
        {
          label: copy.linesLabel,
          value: String(claim.lines.length),
        },
        {
          label: copy.decidedByLabel,
          value: copy.formatApprover(claim.decidedBy),
        },
        {
          label: copy.createdLabel,
          value: copy.formatDate(claim.createdAt),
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
