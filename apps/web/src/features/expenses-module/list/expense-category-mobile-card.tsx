import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import { ExpenseStatusBadge } from "../components/index.js"
import type { ExpenseCategoryDto, ExpenseCategoryStatus } from "../types.js"

export type ExpenseCategoryMobileCardCopy = {
  codeLabel: string
  requiresReceiptLabel: string
  thresholdLabel: string
  createdLabel: string
  getCategoryStatusLabel: (status: ExpenseCategoryStatus) => string
  formatDate: (iso: string) => string
  formatMoney: (amountMinor: string) => string
  getCategoryDisplayName: (category: ExpenseCategoryDto) => string
  yes: string
  no: string
  noThreshold: string
}

export type ExpenseCategoryMobileCardProps = {
  category: ExpenseCategoryDto
  copy: ExpenseCategoryMobileCardCopy
  actions: RowAction[]
  actionsTriggerLabel: string
  onClick?: () => void
}

export function ExpenseCategoryMobileCard({
  category,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: ExpenseCategoryMobileCardProps) {
  return (
    <DataTableMobileCard
      title={copy.getCategoryDisplayName(category)}
      badge={
        <ExpenseStatusBadge
          kind="category"
          status={category.status}
          label={copy.getCategoryStatusLabel(category.status)}
        />
      }
      fields={[
        {
          label: copy.codeLabel,
          value: category.code,
        },
        {
          label: copy.requiresReceiptLabel,
          value: category.requiresReceipt ? copy.yes : copy.no,
        },
        {
          label: copy.thresholdLabel,
          value:
            category.approvalThresholdMinor === null
              ? copy.noThreshold
              : copy.formatMoney(category.approvalThresholdMinor),
        },
        {
          label: copy.createdLabel,
          value: copy.formatDate(category.createdAt),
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
