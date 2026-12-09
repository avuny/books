/** Pure POS pricing rules shared by the API and the web app. Prices are decimal strings in major units. */

/**
 * The base unit's selling price for one item. The item column (items.selling_price) always wins;
 * a stored base row in item_unit_prices is only the fallback, because such rows exist in the data
 * even though the write API rejects new ones (bug #995). Null when neither source has a price.
 * The server resolver and the web cart both use this, so the till never displays a price the
 * server would reject, or the reverse.
 */
export function baseUnitSellingPrice(
  itemSellingPrice: string | null | undefined,
  baseRowSellingPrice: string | null | undefined
): string | null {
  return itemSellingPrice || baseRowSellingPrice || null
}
