import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import type { AssemblyOrderListRow } from "../types"

export type AssemblyOrderMobileCardCopy = {
  dateLabel: string
  outputItemLabel: string
  outputQtyLabel: string
  warehouseLabel: string
  totalCostLabel: string
  statusLabel: string
  /** Already localized: "Draft", "Posted", ... */
  getStatusLabel: (status: AssemblyOrderListRow["status"]) => string
  /** Already formatted for the organization currency; "—" when there is no total. */
  formatMoney: (minor: string | null) => string
}

export interface AssemblyOrderMobileCardProps {
  order: AssemblyOrderListRow
  copy: AssemblyOrderMobileCardCopy
  actions: RowAction[]
  /** aria-label of the row menu button. */
  actionsTriggerLabel: string
  onClick?: () => void
}

/** One assembly order rendered as a card below the `md` breakpoint. */
export function AssemblyOrderMobileCard({
  order,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: AssemblyOrderMobileCardProps) {
  return (
    <DataTableMobileCard
      title={order.number}
      fields={[
        { label: copy.dateLabel, value: order.assemblyDate },
        {
          label: copy.outputItemLabel,
          value: order.outputItemName ?? order.outputItemId ?? "—",
        },
        { label: copy.outputQtyLabel, value: order.outputQty ?? "—" },
        {
          label: copy.warehouseLabel,
          value: order.warehouseName ?? order.warehouseId,
        },
        { label: copy.totalCostLabel, value: copy.formatMoney(order.totalCostMinor) },
        { label: copy.statusLabel, value: copy.getStatusLabel(order.status) },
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
