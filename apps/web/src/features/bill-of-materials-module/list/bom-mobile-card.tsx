import {
  DataTableMobileCard,
  DataTableRowActions,
  type RowAction,
} from "@workspace/ui/blocks/data-table"

import type { BomDto } from "../types"

export type BomMobileCardCopy = {
  outputItemLabel: string
  outputQtyLabel: string
  linesLabel: string
  statusLabel: string
  /** Already localized: "Default" / "Active" / "Inactive". */
  getStatusLabel: (bom: BomDto) => string
  /** "5 kg" — output quantity with its unit symbol when known. */
  formatOutput: (bom: BomDto) => string
}

export interface BomMobileCardProps {
  bom: BomDto
  copy: BomMobileCardCopy
  actions: RowAction[]
  /** aria-label of the row menu button. */
  actionsTriggerLabel: string
  onClick?: () => void
}

/** One bill of materials rendered as a card below the `md` breakpoint. */
export function BomMobileCard({
  bom,
  copy,
  actions,
  actionsTriggerLabel,
  onClick,
}: BomMobileCardProps) {
  return (
    <DataTableMobileCard
      title={`${bom.code} · ${bom.name}`}
      fields={[
        {
          label: copy.outputItemLabel,
          value: bom.outputItemName ?? bom.outputItemId,
        },
        { label: copy.outputQtyLabel, value: copy.formatOutput(bom) },
        { label: copy.linesLabel, value: bom.lineCount },
        { label: copy.statusLabel, value: copy.getStatusLabel(bom) },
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
