import { WAREHOUSE_LOCATION_SYSTEM_ROLES, type WarehouseLocationPostingIntent } from "../warehouse-location/constants.js";
import { type StockMovementType } from "./constants.js";
import { StockMovementErrorCode as Err } from "./errors.js";
export declare const compareDecimal: (a: string, b: string) => -1 | 0 | 1;
export declare const addDecimal: (a: string, b: string) => string;
export declare const negateDecimal: (a: string) => string;
export declare const isPositiveQuantity: (q: string) => boolean;
/** Key of one stock balance row: a location, an item and (for batch-tracked items) a batch. */
export declare const balanceKey: (locationId: string, itemId: string, batchId?: string | null) => string;
export type StockSystemRole = (typeof WAREHOUSE_LOCATION_SYSTEM_ROLES)[number];
/** System location id per role for one organization (seeded with the organization). */
export type SystemLocationIds = Partial<Record<StockSystemRole, string>>;
export type ResolvedSides = {
    fromLocationId: string;
    toLocationId: string;
    /** null = counterparty side: no postability check and no stock balance. */
    fromIntent: WarehouseLocationPostingIntent | null;
    toIntent: WarehouseLocationPostingIntent | null;
};
export type SideResolution = {
    ok: true;
    value: ResolvedSides;
} | {
    ok: false;
    error: Err;
};
/**
 * Turns what the caller supplied into the two real locations of a movement line.
 * - adjustment: exactly one side is given (gain = to, loss = from); the other is the ADJUSTMENT location.
 * - every other type: the counterparty side must be omitted and is filled from the system locations.
 * - from and to can never be the same location.
 */
export declare function resolveSides(type: StockMovementType, line: {
    fromLocationId?: string | null;
    toLocationId?: string | null;
}, system: SystemLocationIds): SideResolution;
//# sourceMappingURL=rules.d.ts.map