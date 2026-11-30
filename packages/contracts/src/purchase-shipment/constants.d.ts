/** Supplier shipment constants (dispatch event that moves quantity from On Order to In Transit). */
export declare const PURCHASE_SHIPMENT_STATUSES: readonly ["DRAFT", "POSTED", "VOIDED"];
export type PurchaseShipmentStatus = (typeof PURCHASE_SHIPMENT_STATUSES)[number];
export declare const PURCHASE_SHIPMENT_NUMBER_PREFIX = "PS-";
export declare const PURCHASE_SHIPMENT_NUMBER_PAD = 6;
export declare const PURCHASE_SHIPMENT_NUMBER_REGEX: RegExp;
export declare const PURCHASE_SHIPMENT_CARRIER_MAX_LENGTH = 100;
export declare const PURCHASE_SHIPMENT_TRACKING_MAX_LENGTH = 100;
export declare const PURCHASE_SHIPMENT_REFERENCE_MAX_LENGTH = 100;
export declare const PURCHASE_SHIPMENT_LINE_NOTES_MAX_LENGTH = 500;
export declare const PURCHASE_SHIPMENT_BATCH_REF_MAX_LENGTH = 100;
export declare const PURCHASE_SHIPMENT_REASON_MAX_LENGTH = 500;
export declare const PURCHASE_SHIPMENT_MAX_LINES = 500;
export declare const PURCHASE_SHIPMENT_AUDIT_EVENTS: {
    readonly CREATED: "purchase_shipment.created";
    readonly UPDATED: "purchase_shipment.updated";
    readonly DELETED: "purchase_shipment.deleted";
    readonly POSTED: "purchase_shipment.posted";
    readonly REVERSED: "purchase_shipment.reversed";
};
//# sourceMappingURL=constants.d.ts.map