/** Sales delivery (delivery note) constants: the outbound stock event against a confirmed sales order. */
export declare const SALES_DELIVERY_STATUSES: readonly ["DRAFT", "POSTED", "REVERSED"];
export type SalesDeliveryStatus = (typeof SALES_DELIVERY_STATUSES)[number];
export declare const SALES_DELIVERY_NUMBER_PREFIX = "DN-";
export declare const SALES_DELIVERY_NUMBER_PAD = 6;
export declare const SALES_DELIVERY_NUMBER_REGEX: RegExp;
export declare const SALES_DELIVERY_CARRIER_MAX_LENGTH = 100;
export declare const SALES_DELIVERY_TRACKING_MAX_LENGTH = 100;
export declare const SALES_DELIVERY_NOTES_MAX_LENGTH = 1000;
export declare const SALES_DELIVERY_LINE_NOTES_MAX_LENGTH = 500;
export declare const SALES_DELIVERY_REASON_MAX_LENGTH = 500;
export declare const SALES_DELIVERY_MAX_LINES = 500;
/** Source type written on the stock movement and the cost journal entry of a posted delivery. */
export declare const SALES_DELIVERY_SOURCE_TYPE = "sales_delivery";
export declare const SALES_DELIVERY_AUDIT_EVENTS: {
    readonly CREATED: "sales_delivery.created";
    readonly UPDATED: "sales_delivery.updated";
    readonly DELETED: "sales_delivery.deleted";
    readonly POSTED: "sales_delivery.posted";
    readonly REVERSED: "sales_delivery.reversed";
};
//# sourceMappingURL=constants.d.ts.map