/**
 * Pure helpers for the warehouse stock snapshot.
 *
 * The stock-balances endpoint returns one row per (location, item, batch)
 * with the quantity as a decimal string in the item's base unit and no
 * item name, so the snapshot groups rows by location and shows the
 * location total. Quantities are added as exact decimal strings — never
 * through `Number`, which would lose precision on large stocks.
 */
import type { StockBalanceDto } from '@avuny/contracts/stock-movement';

export type LocationStockSummary = {
  locationId: string;
  locationName: string | null;
  locationCode: string | null;
  /** Distinct items stocked at this location. */
  itemCount: number;
  /** Exact total quantity across items/batches, as a decimal string. */
  totalQuantity: string;
};

/** Exact addition of decimal strings, e.g. "12.5" + "0.25" = "12.75". */
export function sumDecimalStrings(values: readonly string[]): string {
  let scale = 0;
  const parts = values.map((value) => {
    const [whole = '0', fraction = ''] = value.split('.');
    scale = Math.max(scale, fraction.length);
    return { whole, fraction };
  });
  let total = 0n;
  for (const { whole, fraction } of parts) {
    const padded = fraction.padEnd(scale, '0');
    total += BigInt(`${whole}${padded}`);
  }
  const negative = total < 0n;
  const digits = (negative ? -total : total).toString().padStart(scale + 1, '0');
  const wholePart = digits.slice(0, -scale || undefined) || '0';
  const fractionPart = scale > 0 ? digits.slice(-scale) : '';
  const trimmedFraction = fractionPart.replace(/0+$/, '');
  const result = trimmedFraction ? `${wholePart}.${trimmedFraction}` : wholePart;
  return negative ? `-${result}` : result;
}

/** Group balance rows by location, keeping the location's display name/code. */
export function groupBalancesByLocation(
  balances: readonly StockBalanceDto[],
): LocationStockSummary[] {
  const byLocation = new Map<string, LocationStockSummary>();
  const quantities = new Map<string, string[]>();
  for (const row of balances) {
    const existing = byLocation.get(row.locationId);
    if (!existing) {
      byLocation.set(row.locationId, {
        locationId: row.locationId,
        locationName: row.locationName ?? null,
        locationCode: row.locationCode ?? null,
        itemCount: 0,
        totalQuantity: '0',
      });
      quantities.set(row.locationId, []);
    }
    quantities.get(row.locationId)?.push(row.quantity);
  }
  const itemIds = new Map<string, Set<string>>();
  for (const row of balances) {
    const set = itemIds.get(row.locationId) ?? new Set<string>();
    set.add(row.itemId);
    itemIds.set(row.locationId, set);
  }
  return [...byLocation.values()].map((summary) => ({
    ...summary,
    itemCount: itemIds.get(summary.locationId)?.size ?? 0,
    totalQuantity: sumDecimalStrings(quantities.get(summary.locationId) ?? []),
  }));
}
