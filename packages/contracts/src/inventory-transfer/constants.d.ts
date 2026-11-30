/**
 * Inventory transfer module constants.
 * Limits that back a database check carry the constraint name.
 */
export declare const INVENTORY_TRANSFER_STATUSES: readonly ["DRAFT", "IN_TRANSIT", "PARTIALLY_RECEIVED", "RECEIVED", "CANCELLED"];
export type InventoryTransferStatus = (typeof INVENTORY_TRANSFER_STATUSES)[number];
/** One row per stock-moving event after dispatch: goods arrive, go back to the source, or are written off. */
export declare const INVENTORY_TRANSFER_EVENT_KINDS: readonly ["RECEIPT", "RETURN", "LOSS"];
export type InventoryTransferEventKind = (typeof INVENTORY_TRANSFER_EVENT_KINDS)[number];
export declare const INVENTORY_TRANSFER_EVENT_STATUSES: readonly ["POSTED", "REVERSED"];
export type InventoryTransferEventStatus = (typeof INVENTORY_TRANSFER_EVENT_STATUSES)[number];
/** Stock movement source types (movement source index is unique per source type and id). */
export declare const INVENTORY_TRANSFER_SOURCE_TYPES: {
    readonly DISPATCH: "inventory_transfer_dispatch";
    readonly RECEIPT: "inventory_transfer_receipt";
    readonly RETURN: "inventory_transfer_return";
    readonly LOSS: "inventory_transfer_loss";
};
export declare const INVENTORY_TRANSFER_NUMBER_PREFIX = "TRF-";
export declare const INVENTORY_TRANSFER_NUMBER_PAD = 6;
export declare const INVENTORY_TRANSFER_NUMBER_REGEX: RegExp;
export declare const INVENTORY_TRANSFER_NUMBER_MAX_LENGTH = 32;
export declare const INVENTORY_TRANSFER_REFERENCE_MAX_LENGTH = 64;
export declare const INVENTORY_TRANSFER_DESCRIPTION_MAX_LENGTH = 500;
export declare const INVENTORY_TRANSFER_NOTES_MAX_LENGTH = 500;
export declare const INVENTORY_TRANSFER_MAX_LINES = 500;
export declare const INVENTORY_TRANSFER_LIST_DEFAULT_PAGE_SIZE = 20;
export declare const INVENTORY_TRANSFER_LIST_MAX_PAGE_SIZE = 100;
/** Statuses in which goods are still in the IN-TRANSIT location. */
export declare const INVENTORY_TRANSFER_OPEN_STATUSES: readonly ["IN_TRANSIT", "PARTIALLY_RECEIVED"];
/** Must match the events declared for the `inventory_transfer` module in the MODULES registry. */
export declare const INVENTORY_TRANSFER_AUDIT_EVENTS: {
    readonly CREATED: "inventory_transfer.created";
    readonly UPDATED: "inventory_transfer.updated";
    readonly DELETED: "inventory_transfer.deleted";
    readonly DISPATCHED: "inventory_transfer.dispatched";
    readonly RECEIVED: "inventory_transfer.received";
    readonly RETURNED: "inventory_transfer.returned";
    readonly CLOSED_SHORT: "inventory_transfer.closed_short";
    readonly CANCELLED: "inventory_transfer.cancelled";
    readonly REVERSED: "inventory_transfer.reversed";
};
export type InventoryTransferAuditEvent = (typeof INVENTORY_TRANSFER_AUDIT_EVENTS)[keyof typeof INVENTORY_TRANSFER_AUDIT_EVENTS];
//# sourceMappingURL=constants.d.ts.map