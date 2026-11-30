import { WAREHOUSE_LOCATION_BULK_MAX_NODES, WAREHOUSE_LOCATION_CODE_SEPARATOR, WAREHOUSE_LOCATION_DEFAULT_STOCKABLE_TYPES, WAREHOUSE_LOCATION_PURPOSE_FLAGS, WAREHOUSE_LOCATION_STOCKABLE_TYPES, WAREHOUSE_LOCATION_TYPE_RANK, WAREHOUSE_LOCATION_VIRTUAL_WAREHOUSE_TYPES, } from "./constants.js";
import { WarehouseLocationErrorCode } from "./errors.js";
export function isStockableType(type) {
    return WAREHOUSE_LOCATION_STOCKABLE_TYPES.includes(type);
}
/** A child's rank must be strictly greater than its parent's. A root (null parent) is always fine. */
export function isPlacementAllowed(parentType, childType) {
    if (parentType === null)
        return true;
    return WAREHOUSE_LOCATION_TYPE_RANK[childType] > WAREHOUSE_LOCATION_TYPE_RANK[parentType];
}
/** virtual_bin only exists in virtual warehouses, which in turn hold only virtual_bin and area. */
export function isTypeAllowedInWarehouse(warehouseType, type) {
    if (warehouseType === "virtual") {
        return WAREHOUSE_LOCATION_VIRTUAL_WAREHOUSE_TYPES.includes(type);
    }
    return type !== "virtual_bin";
}
/** Flags a location gets when the caller states nothing. */
export function defaultFlags(type, purpose) {
    const isStockable = WAREHOUSE_LOCATION_DEFAULT_STOCKABLE_TYPES.includes(type);
    const fromPurpose = WAREHOUSE_LOCATION_PURPOSE_FLAGS[purpose];
    return {
        isStockable,
        isPickable: isStockable && fromPurpose.isPickable,
        isReceivable: isStockable && fromPurpose.isReceivable,
    };
}
/** Checks a final flag combination against the type. Returns an error code or null. */
export function validateFlags(type, flags) {
    if (flags.isStockable && !isStockableType(type)) {
        return WarehouseLocationErrorCode.WAREHOUSE_LOCATION_NOT_STOCKABLE_TYPE;
    }
    if ((flags.isPickable || flags.isReceivable) && !flags.isStockable) {
        return WarehouseLocationErrorCode.WAREHOUSE_LOCATION_FLAGS_INVALID;
    }
    return null;
}
/** Defaults first, explicit values on top, then validation. */
export function resolveFlags(input) {
    const base = defaultFlags(input.type, input.purpose);
    const isStockable = input.isStockable ?? base.isStockable;
    const purposeFlags = WAREHOUSE_LOCATION_PURPOSE_FLAGS[input.purpose];
    const flags = {
        isStockable,
        isPickable: input.isPickable ?? (isStockable && purposeFlags.isPickable),
        isReceivable: input.isReceivable ?? (isStockable && purposeFlags.isReceivable),
    };
    const error = validateFlags(input.type, flags);
    return error ? { ok: false, error } : { ok: true, flags };
}
export function buildFullCode(parentFullCode, code) {
    return parentFullCode ? `${parentFullCode}${WAREHOUSE_LOCATION_CODE_SEPARATOR}${code}` : code;
}
export function formatGeneratedCode(prefix, n, pad) {
    return `${prefix}${String(n).padStart(pad, "0")}`;
}
/** Next free sibling code for a prefix: highest existing numeric suffix + 1, or 1. */
export function suggestNextCode(prefix, siblingCodes, pad) {
    const p = prefix.toUpperCase();
    let max = 0;
    for (const code of siblingCodes) {
        const upper = code.toUpperCase();
        if (!upper.startsWith(p))
            continue;
        const rest = upper.slice(p.length);
        if (/^\d+$/.test(rest))
            max = Math.max(max, Number(rest));
    }
    return formatGeneratedCode(p, max + 1, pad);
}
/** Total nodes the levels would create, or Infinity when it exceeds the bulk cap. */
export function countBulkNodes(levels) {
    let running = 1;
    let total = 0;
    for (const level of levels) {
        running *= level.count;
        total += running;
        if (total > WAREHOUSE_LOCATION_BULK_MAX_NODES)
            return Infinity;
    }
    return total;
}
/** Ranks must strictly increase from the parent through every level. */
export function validateBulkLevels(parentType, levels) {
    let previous = parentType;
    for (const level of levels) {
        if (!isPlacementAllowed(previous, level.type))
            return false;
        previous = level.type;
    }
    return true;
}
/** Expands levels into a cross-product tree. Numbering restarts under every parent. */
export function planBulkCreate(levels) {
    const nodes = [];
    let previousLevel = [];
    levels.forEach((level, levelIndex) => {
        const parents = levelIndex === 0 ? [null] : previousLevel;
        const current = [];
        for (const parentIndex of parents) {
            for (let i = 0; i < level.count; i++) {
                const index = nodes.length;
                nodes.push({
                    index,
                    parentIndex,
                    level: levelIndex,
                    type: level.type,
                    code: formatGeneratedCode(level.prefix, level.start + i, level.pad),
                });
                current.push(index);
            }
        }
        previousLevel = current;
    });
    return nodes;
}
