import type { InventoryAdjustmentDto } from "../types"
import { formatDateOnly } from "./format-date"

/**
 * #1198: a stock movement has no document number of its own, so it is named by what an operator
 * can recognise and look up: the document it came from, its movement type and the date it posted.
 * A movement with no source document (an adjustment, for example) is named by its type and date
 * alone. The parts are already translated by the caller, so the label follows the reader's
 * language. Returns null while the adjustment is not confirmed and has posted nothing.
 */
export function formatStockMovementLabel(
  movement: InventoryAdjustmentDto["stockMovement"],
  getTypeLabel: (type: string) => string,
  locale?: string
): string | null {
  if (!movement) return null
  return [
    movement.sourceRef,
    getTypeLabel(movement.type),
    formatDateOnly(movement.postedAt, locale),
  ]
    .filter((part) => Boolean(part))
    .join(" \u00b7 ")
}
