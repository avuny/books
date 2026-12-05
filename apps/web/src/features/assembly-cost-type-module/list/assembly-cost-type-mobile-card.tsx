import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import type { AssemblyCostTypeDto } from "../types"

export type AssemblyCostTypeMobileCardCopy = {
  kindLabel: string
  rateLabel: string
  expenseAccountLabel: string
  statusLabel: string
  /** Already localized: "Labor", "Machine time", ... */
  getKindLabel: (kind: AssemblyCostTypeDto["kind"]) => string
  /** Already formatted for the organization currency; "—" when no rate. */
  formatRate: (costType: AssemblyCostTypeDto) => string
  /** Already formatted "5600 Manufacturing Cost Absorbed"; "—" when the type names no account. */
  formatExpenseAccount: (costType: AssemblyCostTypeDto) => string
  /** Already localized: "Default" / "Active" / "Inactive". */
  getStatusLabel: (costType: AssemblyCostTypeDto) => string
}

export interface AssemblyCostTypeMobileCardProps {
  costType: AssemblyCostTypeDto
  copy: AssemblyCostTypeMobileCardCopy
  actions: RowAction[]
  /** aria-label of the row menu button. */
  actionsTriggerLabel: string
  onClick?: () => void
}

/** One assembly cost type rendered as a card below the `md` breakpoint. */
export function AssemblyCostTypeMobileCard({
  costType,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: AssemblyCostTypeMobileCardProps) {
  return (
    <DataTableMobileCard
      title={costType.name}
      fields={[
        { label: copy.kindLabel, value: copy.getKindLabel(costType.kind) },
        { label: copy.rateLabel, value: copy.formatRate(costType) },
        {
          label: copy.expenseAccountLabel,
          value: copy.formatExpenseAccount(costType),
          // Code plus account name is longer than a card line, and clipping it hides the code.
          wrap: true,
        },
        { label: copy.statusLabel, value: copy.getStatusLabel(costType) },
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
