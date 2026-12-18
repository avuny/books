/**
 * Pure line checks for the adjustment form (#1530). The server re-checks all
 * of these on confirm (batch required, direction mismatch); the form uses
 * them to block "Confirm & post" before the dialog instead of offering a
 * confirm that is known to fail. Saving a draft stays allowed.
 */

export type AdjustmentDirection = "DECREASE" | "INCREASE"

/**
 * True when the counted quantity moves stock against the chosen direction:
 * a surplus (INCREASE) counted below system, or a shortage (DECREASE)
 * counted above system. A zero difference is not a mismatch — the server
 * refuses a wholly zero adjustment separately. Callers must only pass a
 * system quantity they actually loaded; an unknown system quantity is not
 * evidence of a mismatch.
 */
export function hasDirectionMismatch(
  direction: AdjustmentDirection,
  countedQuantity: string | number | null | undefined,
  systemQuantity: string | number | null | undefined
): boolean {
  if (systemQuantity === null || systemQuantity === undefined) return false
  const counted = Number(countedQuantity ?? 0)
  const system = Number(systemQuantity)
  if (Number.isNaN(counted) || Number.isNaN(system)) return false
  const difference = counted - system
  return direction === "INCREASE" ? difference < 0 : difference > 0
}

/**
 * True when a line on a batch-tracked item has no batch selected yet.
 *
 * `batchRequired` is the snapshot's answer for this exact line, and once the
 * snapshot has answered it decides (#1618): a tenant without the batch module
 * keeps the stored `isBatchTracked` flag on items it stored earlier, and the
 * server no longer asks those lines for a batch, so answering from the flag
 * alone would block a confirm the server would accept. Before the snapshot
 * answers, the item's stored flag is the only signal there is.
 */
export function isBatchMissing(line: {
  itemId?: string | null
  batchId?: string | null
  batchTracked?: boolean
  batchRequired?: boolean
}): boolean {
  if (!line.itemId) return false
  if (line.batchId && line.batchId.trim() !== "") return false
  if (typeof line.batchRequired === "boolean") return line.batchRequired
  return Boolean(line.batchTracked)
}

/**
 * Cost fields for the payload, by direction. A decrease is valued by the
 * server from existing cost layers and its movement carries no cost, so a
 * decrease line must not send the read-only prefilled `unitCost`: the
 * server would store it with a USER/CONFIRMED_PROPOSAL source the user
 * never confirmed and the engine never used (#1639 review). The field
 * stays visible in shortage for reference; it just does not travel.
 * On an increase the typed cost travels, and a typed zero keeps its
 * reason (the server checks it).
 */
export function costFieldsForDirection<T extends string>(
  direction: AdjustmentDirection,
  line: {
    unitCost?: string | null
    zeroCostReason?: T | null
    proposedUnitCost?: string | null
  }
): {
  unitCost: string | null
  zeroCostReason: T | null
  proposedUnitCost: string | null
} {
  if (direction !== "INCREASE") {
    return { unitCost: null, zeroCostReason: null, proposedUnitCost: null }
  }
  const unitCost = line.unitCost?.trim() || null
  return {
    unitCost,
    zeroCostReason:
      unitCost && Number(unitCost) === 0 ? line.zeroCostReason || null : null,
    proposedUnitCost: line.proposedUnitCost || null,
  }
}

/**
 * Unit cost is stored and sent in minor units (payload unchanged, #1530
 * item 3); this is display only, so 19750 reads as 197.50. Sub-minor
 * precision a proposal can carry is rounded for display, never for the
 * value that is sent.
 */
export function formatUnitCostMinor(
  minor: string | number | null | undefined,
  locale = "en-US"
): string | null {
  if (minor === null || minor === undefined || minor === "") return null
  const value = Number(minor)
  if (Number.isNaN(value)) return null
  return new Intl.NumberFormat(locale, {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value / 100)
}
