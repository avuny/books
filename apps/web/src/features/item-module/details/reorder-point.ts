import { formatQuantity } from "@/lib/format-quantity"

/**
 * The reorder point as item detail shows it.
 *
 * The API sends a decimal string padded to six places ("50.000000"), and the screen printed that
 * string as it arrived, so a reorder point of 50 read "50.000000" beside prices that were formatted
 * (#990). Quantities on this screen go through `formatQuantity`, which trims the padding without
 * rounding; the only case it must not handle is "no reorder point at all", because it answers "0"
 * for null and "0" would claim a threshold the item does not have.
 */
export function reorderPointText(
  value: string | null | undefined,
  noneLabel: string
): string {
  if (value === null || value === undefined || value.trim() === "")
    return noneLabel
  return formatQuantity(value)
}
