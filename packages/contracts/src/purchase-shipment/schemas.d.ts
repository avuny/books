import { z } from "@avuny/zod";
export declare const PurchaseShipmentStatusSchema: z.ZodEnum<{
    DRAFT: "DRAFT";
    POSTED: "POSTED";
    VOIDED: "VOIDED";
}>;
export declare const PurchaseShipmentLineInputSchema: z.ZodObject<{
    purchaseOrderLineId: z.ZodString;
    unitId: z.ZodString;
    shippedQty: z.ZodString;
    supplierBatchRef: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type PurchaseShipmentLineInput = z.infer<typeof PurchaseShipmentLineInputSchema>;
export declare const PurchaseShipmentLineDtoSchema: z.ZodObject<{
    id: z.ZodString;
    purchaseShipmentId: z.ZodString;
    lineNo: z.ZodNumber;
    purchaseOrderLineId: z.ZodString;
    itemId: z.ZodString;
    itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    unitId: z.ZodString;
    unitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    baseUnitFactor: z.ZodString;
    shippedQty: z.ZodString;
    shippedBaseQty: z.ZodString;
    supplierBatchRef: z.ZodNullable<z.ZodString>;
    notes: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type PurchaseShipmentLineDto = z.infer<typeof PurchaseShipmentLineDtoSchema>;
export declare const CreatePurchaseShipmentSchema: z.ZodObject<{
    lines: z.ZodArray<z.ZodObject<{
        purchaseOrderLineId: z.ZodString;
        unitId: z.ZodString;
        shippedQty: z.ZodString;
        supplierBatchRef: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>;
    shipmentDate: z.ZodString;
    carrier: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    trackingNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    supplierDeliveryReference: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type CreatePurchaseShipmentInput = z.infer<typeof CreatePurchaseShipmentSchema>;
export declare const UpdatePurchaseShipmentSchema: z.ZodObject<{
    shipmentDate: z.ZodOptional<z.ZodString>;
    carrier: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    trackingNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    supplierDeliveryReference: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lines: z.ZodOptional<z.ZodArray<z.ZodObject<{
        purchaseOrderLineId: z.ZodString;
        unitId: z.ZodString;
        shippedQty: z.ZodString;
        supplierBatchRef: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type UpdatePurchaseShipmentInput = z.infer<typeof UpdatePurchaseShipmentSchema>;
export declare const ReversePurchaseShipmentSchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
export type ReversePurchaseShipmentInput = z.infer<typeof ReversePurchaseShipmentSchema>;
export declare const PurchaseShipmentDtoSchema: z.ZodObject<{
    id: z.ZodString;
    number: z.ZodString;
    purchaseOrderId: z.ZodString;
    purchaseOrderNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    partyId: z.ZodString;
    shipmentDate: z.ZodString;
    carrier: z.ZodNullable<z.ZodString>;
    trackingNumber: z.ZodNullable<z.ZodString>;
    supplierDeliveryReference: z.ZodNullable<z.ZodString>;
    status: z.ZodEnum<{
        DRAFT: "DRAFT";
        POSTED: "POSTED";
        VOIDED: "VOIDED";
    }>;
    postedAt: z.ZodNullable<z.ZodString>;
    postedBy: z.ZodNullable<z.ZodString>;
    voidedAt: z.ZodNullable<z.ZodString>;
    voidedBy: z.ZodNullable<z.ZodString>;
    voidReason: z.ZodNullable<z.ZodString>;
    createdBy: z.ZodNullable<z.ZodString>;
    lines: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        purchaseShipmentId: z.ZodString;
        lineNo: z.ZodNumber;
        purchaseOrderLineId: z.ZodString;
        itemId: z.ZodString;
        itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        unitId: z.ZodString;
        unitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        baseUnitFactor: z.ZodString;
        shippedQty: z.ZodString;
        shippedBaseQty: z.ZodString;
        supplierBatchRef: z.ZodNullable<z.ZodString>;
        notes: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type PurchaseShipmentDto = z.infer<typeof PurchaseShipmentDtoSchema>;
export declare const PurchaseShipmentListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        number: z.ZodString;
        purchaseOrderId: z.ZodString;
        purchaseOrderNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        partyId: z.ZodString;
        shipmentDate: z.ZodString;
        carrier: z.ZodNullable<z.ZodString>;
        trackingNumber: z.ZodNullable<z.ZodString>;
        supplierDeliveryReference: z.ZodNullable<z.ZodString>;
        status: z.ZodEnum<{
            DRAFT: "DRAFT";
            POSTED: "POSTED";
            VOIDED: "VOIDED";
        }>;
        postedAt: z.ZodNullable<z.ZodString>;
        postedBy: z.ZodNullable<z.ZodString>;
        voidedAt: z.ZodNullable<z.ZodString>;
        voidedBy: z.ZodNullable<z.ZodString>;
        voidReason: z.ZodNullable<z.ZodString>;
        createdBy: z.ZodNullable<z.ZodString>;
        lines: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            purchaseShipmentId: z.ZodString;
            lineNo: z.ZodNumber;
            purchaseOrderLineId: z.ZodString;
            itemId: z.ZodString;
            itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            unitId: z.ZodString;
            unitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            baseUnitFactor: z.ZodString;
            shippedQty: z.ZodString;
            shippedBaseQty: z.ZodString;
            supplierBatchRef: z.ZodNullable<z.ZodString>;
            notes: z.ZodNullable<z.ZodString>;
        }, z.core.$strip>>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PurchaseShipmentListResponse = z.infer<typeof PurchaseShipmentListResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map