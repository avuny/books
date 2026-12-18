/**
 * Pure display helpers for stock movement rows.
 *
 * Virtual warehouse rule (repo AGENTS.md §6): virtual warehouses (System,
 * Adjustment, Transit, Supplier, Customer) are internal implementation
 * details. A movement row NEVER shows a virtual warehouse name or internal
 * location detail — only the physical warehouse/location with direction
 * IN / OUT.
 *
 * The server sends `physicalWarehouseName` / `physicalLocationName` /
 * `direction` on each history item; those are preferred. When they are
 * absent, the physical side is derived from the from/to warehouse types:
 * the side whose warehouse type is `physical` is the one the user sees.
 * A transfer between two physical warehouses shows the destination as IN
 * and the source as OUT — the history endpoint returns one row per line
 * with a single direction, so the row shows the physical side the
 * direction points at (IN → the `to` side, OUT → the `from` side).
 */
import type { StockMovementLineHistoryItem } from '@avuny/contracts/stock-movement';

export type PhysicalMovementDisplay = {
  /** Name of the physical warehouse, or null when the server sent none. */
  warehouseName: string | null;
  /** Physical location label, e.g. "MAIN" or "A-01 · Bin 3". Null when unknown. */
  locationLabel: string | null;
  direction: 'IN' | 'OUT';
};

function locationLabel(
  code: string | null | undefined,
  name: string | null | undefined,
): string | null {
  if (code && name && code !== name) return `${name} · ${code}`;
  return name ?? code ?? null;
}

/**
 * The single physical side of a movement row. Never returns a virtual
 * warehouse name: when neither side is physical (should not happen for a
 * history row the server returns), both names are null.
 */
export function getPhysicalMovementDisplay(
  item: StockMovementLineHistoryItem,
): PhysicalMovementDisplay {
  const direction =
    item.direction ?? (item.toWarehouseType === 'physical' ? 'IN' : 'OUT');

  // Server-computed physical side wins when present.
  if (item.physicalWarehouseName || item.physicalLocationName) {
    return {
      warehouseName: item.physicalWarehouseName ?? null,
      locationLabel: locationLabel(
        item.physicalLocationCode,
        item.physicalLocationName,
      ),
      direction,
    };
  }

  if (direction === 'IN') {
    if (item.toWarehouseType !== 'physical') {
      return { warehouseName: null, locationLabel: null, direction };
    }
    return {
      warehouseName: item.toWarehouseName ?? null,
      locationLabel: locationLabel(item.toLocationCode, item.toLocationName),
      direction,
    };
  }

  if (item.fromWarehouseType !== 'physical') {
    return { warehouseName: null, locationLabel: null, direction };
  }
  return {
    warehouseName: item.fromWarehouseName ?? null,
    locationLabel: locationLabel(item.fromLocationCode, item.fromLocationName),
    direction,
  };
}

/** Signed display quantity: IN is positive, OUT is negative. Kept as a string. */
export function formatMovementQuantity(
  item: StockMovementLineHistoryItem,
): string {
  const direction =
    item.direction ?? (item.toWarehouseType === 'physical' ? 'IN' : 'OUT');
  return direction === 'OUT' ? `-${item.quantity}` : `+${item.quantity}`;
}
