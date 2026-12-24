import { formatQuantity } from "@/lib/format-quantity"

import { ItemLowStockBadge } from "../components"
import type { ItemListItemDto } from "../types"

export interface ItemAvailableStockCellProps {
  item: ItemListItemDto
  /** Already-translated badge label. */
  belowReorderPointLabel: string
  /** Already-translated badge title, naming the item's own reorder point. */
  belowReorderPointTitle: (reorderPoint: string) => string
}

/**
 * #992: the quantity, and beside it the one thing the list was missing: whether that quantity is
 * below the item's own reorder point. The flag is decided on the server, so this cell never has to
 * re-derive the rule and cannot disagree with the dashboard.
 */
export function ItemAvailableStockCell({
  item,
  belowReorderPointLabel,
  belowReorderPointTitle,
}: ItemAvailableStockCellProps) {
  if (!item.isInventoryTracked) {
    return <span className="text-muted-foreground">—</span>
  }
  const qty = formatQuantity(item.availableQuantity)
  return (
    <div className="flex flex-wrap items-center gap-2">
      <span className="font-mono text-sm font-medium text-foreground tabular-nums">
        {qty} {item.baseUnit.symbol}
      </span>
      {item.isBelowReorderPoint ? (
        <ItemLowStockBadge
          label={belowReorderPointLabel}
          title={belowReorderPointTitle(formatQuantity(item.reorderPoint))}
        />
      ) : null}
    </div>
  )
}
