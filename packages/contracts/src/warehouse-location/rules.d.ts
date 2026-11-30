import type { WarehouseType } from "../warehouse/constants.js";
import { type WarehouseLocationPurpose, type WarehouseLocationType } from "./constants.js";
import { WarehouseLocationErrorCode } from "./errors.js";
/** Pure location rules shared by the API (authoritative) and the web (early feedback). */
export interface LocationFlags {
    isStockable: boolean;
    isPickable: boolean;
    isReceivable: boolean;
}
type FlagError = typeof WarehouseLocationErrorCode.WAREHOUSE_LOCATION_NOT_STOCKABLE_TYPE | typeof WarehouseLocationErrorCode.WAREHOUSE_LOCATION_FLAGS_INVALID;
export declare function isStockableType(type: WarehouseLocationType): boolean;
/** A child's rank must be strictly greater than its parent's. A root (null parent) is always fine. */
export declare function isPlacementAllowed(parentType: WarehouseLocationType | null, childType: WarehouseLocationType): boolean;
/** virtual_bin only exists in virtual warehouses, which in turn hold only virtual_bin and area. */
export declare function isTypeAllowedInWarehouse(warehouseType: WarehouseType, type: WarehouseLocationType): boolean;
/** Flags a location gets when the caller states nothing. */
export declare function defaultFlags(type: WarehouseLocationType, purpose: WarehouseLocationPurpose): LocationFlags;
/** Checks a final flag combination against the type. Returns an error code or null. */
export declare function validateFlags(type: WarehouseLocationType, flags: LocationFlags): FlagError | null;
/** Defaults first, explicit values on top, then validation. */
export declare function resolveFlags(input: {
    type: WarehouseLocationType;
    purpose: WarehouseLocationPurpose;
    isStockable?: boolean;
    isPickable?: boolean;
    isReceivable?: boolean;
}): {
    ok: true;
    flags: LocationFlags;
} | {
    ok: false;
    error: FlagError;
};
export declare function buildFullCode(parentFullCode: string | null, code: string): string;
export declare function formatGeneratedCode(prefix: string, n: number, pad: number): string;
/** Next free sibling code for a prefix: highest existing numeric suffix + 1, or 1. */
export declare function suggestNextCode(prefix: string, siblingCodes: readonly string[], pad: number): string;
export interface BulkLevel {
    type: WarehouseLocationType;
    prefix: string;
    start: number;
    count: number;
    pad: number;
}
export interface BulkPlannedNode {
    /** Position in the plan; parents always come before their children. */
    index: number;
    /** null means the node hangs directly under the request's parent (or is a root). */
    parentIndex: number | null;
    level: number;
    type: WarehouseLocationType;
    code: string;
}
/** Total nodes the levels would create, or Infinity when it exceeds the bulk cap. */
export declare function countBulkNodes(levels: readonly BulkLevel[]): number;
/** Ranks must strictly increase from the parent through every level. */
export declare function validateBulkLevels(parentType: WarehouseLocationType | null, levels: readonly BulkLevel[]): boolean;
/** Expands levels into a cross-product tree. Numbering restarts under every parent. */
export declare function planBulkCreate(levels: readonly BulkLevel[]): BulkPlannedNode[];
export {};
//# sourceMappingURL=rules.d.ts.map