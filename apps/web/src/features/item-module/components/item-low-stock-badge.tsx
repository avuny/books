import { TriangleAlert } from "lucide-react"

import { Badge } from "@workspace/ui/components/badge"

export interface ItemLowStockBadgeProps {
  /** Already-translated label. */
  label: string
  /** Already-translated text for the tooltip, naming the item's own reorder point. */
  title: string
}

/**
 * #992: the items list had no sign that an item sits below its reorder point, while the dashboard
 * counted it. The badge sits next to the quantity it is about, so the number and the warning are
 * read together and cannot contradict each other.
 */
export function ItemLowStockBadge({ label, title }: ItemLowStockBadgeProps) {
  return (
    <Badge variant="destructive" className="gap-1" title={title}>
      <TriangleAlert aria-hidden="true" className="size-3" />
      {label}
    </Badge>
  )
}
