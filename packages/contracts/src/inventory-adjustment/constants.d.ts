/**
 * Inventory adjustment module constants.
 * Limits that back a database check carry the constraint name.
 */
export declare const INVENTORY_ADJUSTMENT_STATUSES: readonly ["DRAFT", "CONFIRMED", "CANCELLED"];
export type InventoryAdjustmentStatus = (typeof INVENTORY_ADJUSTMENT_STATUSES)[number];
export declare const INVENTORY_ADJUSTMENT_DIRECTIONS: readonly ["INCREASE", "DECREASE", "BOTH"];
export type InventoryAdjustmentDirection = (typeof INVENTORY_ADJUSTMENT_DIRECTIONS)[number];
export declare const INVENTORY_ADJUSTMENT_REASON_CODES: readonly ["COUNT_SHORTAGE", "COUNT_SURPLUS", "DAMAGE", "THEFT", "EXPIRED", "FOUND_STOCK", "OTHER"];
export type InventoryAdjustmentReasonCode = (typeof INVENTORY_ADJUSTMENT_REASON_CODES)[number];
export interface SystemInventoryAdjustmentReason {
    code: InventoryAdjustmentReasonCode;
    direction: InventoryAdjustmentDirection;
    nameEn: string;
    nameAr: string;
    sortOrder: number;
}
export declare const SYSTEM_INVENTORY_ADJUSTMENT_REASONS: readonly SystemInventoryAdjustmentReason[];
export declare const INVENTORY_ADJUSTMENT_NUMBER_PREFIX = "ADJ-";
export declare const INVENTORY_ADJUSTMENT_NUMBER_PAD = 6;
export declare const INVENTORY_ADJUSTMENT_NUMBER_REGEX: RegExp;
export declare const INVENTORY_ADJUSTMENT_NUMBER_MAX_LENGTH = 32;
export declare const INVENTORY_ADJUSTMENT_REFERENCE_MAX_LENGTH = 64;
export declare const INVENTORY_ADJUSTMENT_DESCRIPTION_MAX_LENGTH = 500;
export declare const INVENTORY_ADJUSTMENT_LINE_NOTES_MAX_LENGTH = 500;
export declare const INVENTORY_ADJUSTMENT_REASON_CODE_MIN_LENGTH = 1;
export declare const INVENTORY_ADJUSTMENT_REASON_CODE_MAX_LENGTH = 50;
export declare const INVENTORY_ADJUSTMENT_REASON_NAME_MIN_LENGTH = 1;
export declare const INVENTORY_ADJUSTMENT_REASON_NAME_MAX_LENGTH = 100;
export declare const INVENTORY_ADJUSTMENT_MAX_LINES = 500;
export declare const INVENTORY_ADJUSTMENT_LIST_DEFAULT_PAGE_SIZE = 20;
export declare const INVENTORY_ADJUSTMENT_LIST_MAX_PAGE_SIZE = 100;
export declare const INVENTORY_ADJUSTMENT_AUDIT_EVENTS: {
    readonly CREATED: "inventory_adjustment.created";
    readonly UPDATED: "inventory_adjustment.updated";
    readonly DELETED: "inventory_adjustment.deleted";
    readonly CONFIRMED: "inventory_adjustment.confirmed";
    readonly CANCELLED: "inventory_adjustment.cancelled";
};
export type InventoryAdjustmentAuditEvent = (typeof INVENTORY_ADJUSTMENT_AUDIT_EVENTS)[keyof typeof INVENTORY_ADJUSTMENT_AUDIT_EVENTS];
//# sourceMappingURL=constants.d.ts.map