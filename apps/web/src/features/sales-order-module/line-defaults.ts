/**
 * The unit price a picked item should fill into a sales order line.
 *
 * `null` means leave the line alone: the user already typed a price and it is theirs to keep.
 * A string is what to write - the item's selling price, or "" when the item has none, because a
 * blank field asks the cashier for a price while a zero looks like one that was already decided.
 *
 * Cost is deliberately not a fallback. A sale priced at the item's cost undercharges on every
 * line, silently, until someone notices and retypes it (#1547).
 */
export function defaultUnitPrice(
  sellingPrice: string | null,
  typed: string
): string | null {
  const typedIsEmptyOrZero = typed.trim() === "" || Number(typed) === 0
  if (!typedIsEmptyOrZero) return null
  return sellingPrice ?? ""
}
