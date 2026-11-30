import { z } from "@avuny/zod";
export declare const InventoryTransferStatusSchema: z.ZodEnum<{
    DRAFT: "DRAFT";
    CANCELLED: "CANCELLED";
    RECEIVED: "RECEIVED";
    IN_TRANSIT: "IN_TRANSIT";
    PARTIALLY_RECEIVED: "PARTIALLY_RECEIVED";
}>;
export declare const InventoryTransferEventKindSchema: z.ZodEnum<{
    RECEIPT: "RECEIPT";
    RETURN: "RETURN";
    LOSS: "LOSS";
}>;
export declare const InventoryTransferEventStatusSchema: z.ZodEnum<{
    POSTED: "POSTED";
    REVERSED: "REVERSED";
}>;
export declare const InventoryTransferLineInputSchema: z.ZodObject<{
    itemId: z.ZodString;
    sourceLocationId: z.ZodString;
    destinationLocationId: z.ZodString;
    unitId: z.ZodString;
    quantity: z.ZodString;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type InventoryTransferLineInput = z.infer<typeof InventoryTransferLineInputSchema>;
export declare const CreateInventoryTransferSchema: z.ZodObject<{
    referenceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    date: z.ZodString;
    sourceWarehouseId: z.ZodString;
    destinationWarehouseId: z.ZodString;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lines: z.ZodArray<z.ZodObject<{
        itemId: z.ZodString;
        sourceLocationId: z.ZodString;
        destinationLocationId: z.ZodString;
        unitId: z.ZodString;
        quantity: z.ZodString;
        notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type CreateInventoryTransferInput = z.infer<typeof CreateInventoryTransferSchema>;
export declare const UpdateInventoryTransferSchema: z.ZodObject<{
    referenceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    date: z.ZodOptional<z.ZodString>;
    sourceWarehouseId: z.ZodOptional<z.ZodString>;
    destinationWarehouseId: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lines: z.ZodOptional<z.ZodArray<z.ZodObject<{
        itemId: z.ZodString;
        sourceLocationId: z.ZodString;
        destinationLocationId: z.ZodString;
        unitId: z.ZodString;
        quantity: z.ZodString;
        notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type UpdateInventoryTransferInput = z.infer<typeof UpdateInventoryTransferSchema>;
/** Dispatch. Omit the body to send every line in full; a line can be lowered, never raised. */
export declare const DispatchInventoryTransferSchema: z.ZodObject<{
    lines: z.ZodOptional<z.ZodArray<z.ZodObject<{
        lineId: z.ZodString;
        baseQuantity: z.ZodString;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type DispatchInventoryTransferInput = z.infer<typeof DispatchInventoryTransferSchema>;
export declare const ReceiveInventoryTransferSchema: z.ZodObject<{
    receivedAt: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lines: z.ZodArray<z.ZodObject<{
        allocationId: z.ZodString;
        baseQuantity: z.ZodString;
        destinationLocationId: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type ReceiveInventoryTransferInput = z.infer<typeof ReceiveInventoryTransferSchema>;
/** Return or write off what is still in transit. Omit lines to take everything that is pending. */
export declare const SettleInventoryTransferSchema: z.ZodObject<{
    note: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lines: z.ZodOptional<z.ZodArray<z.ZodObject<{
        allocationId: z.ZodString;
        baseQuantity: z.ZodString;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type SettleInventoryTransferInput = z.infer<typeof SettleInventoryTransferSchema>;
export declare const ReverseInventoryTransferSchema: z.ZodObject<{
    note: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type ReverseInventoryTransferInput = z.infer<typeof ReverseInventoryTransferSchema>;
export declare const InventoryTransferAllocationDtoSchema: z.ZodObject<{
    id: z.ZodString;
    lineId: z.ZodString;
    batchId: z.ZodNullable<z.ZodString>;
    batchNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    dispatchedBaseQty: z.ZodString;
    receivedBaseQty: z.ZodString;
    lostBaseQty: z.ZodString;
    returnedBaseQty: z.ZodString;
    pendingBaseQty: z.ZodString;
}, z.core.$strip>;
export type InventoryTransferAllocationDto = z.infer<typeof InventoryTransferAllocationDtoSchema>;
export declare const InventoryTransferLineDtoSchema: z.ZodObject<{
    id: z.ZodString;
    transferId: z.ZodString;
    lineNo: z.ZodNumber;
    itemId: z.ZodString;
    itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    itemSku: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    sourceLocationId: z.ZodString;
    sourceLocationCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    destinationLocationId: z.ZodString;
    destinationLocationCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    unitId: z.ZodString;
    unitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    baseUnitId: z.ZodString;
    baseUnitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    requestedQty: z.ZodString;
    requestedBaseQty: z.ZodString;
    dispatchedBaseQty: z.ZodString;
    notes: z.ZodNullable<z.ZodString>;
    allocations: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        lineId: z.ZodString;
        batchId: z.ZodNullable<z.ZodString>;
        batchNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        dispatchedBaseQty: z.ZodString;
        receivedBaseQty: z.ZodString;
        lostBaseQty: z.ZodString;
        returnedBaseQty: z.ZodString;
        pendingBaseQty: z.ZodString;
    }, z.core.$strip>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type InventoryTransferLineDto = z.infer<typeof InventoryTransferLineDtoSchema>;
export declare const InventoryTransferEventLineDtoSchema: z.ZodObject<{
    id: z.ZodString;
    allocationId: z.ZodString;
    lineId: z.ZodString;
    itemId: z.ZodString;
    batchId: z.ZodNullable<z.ZodString>;
    destinationLocationId: z.ZodNullable<z.ZodString>;
    baseQuantity: z.ZodString;
}, z.core.$strip>;
export type InventoryTransferEventLineDto = z.infer<typeof InventoryTransferEventLineDtoSchema>;
export declare const InventoryTransferEventDtoSchema: z.ZodObject<{
    id: z.ZodString;
    transferId: z.ZodString;
    eventNo: z.ZodNumber;
    kind: z.ZodEnum<{
        RECEIPT: "RECEIPT";
        RETURN: "RETURN";
        LOSS: "LOSS";
    }>;
    status: z.ZodEnum<{
        POSTED: "POSTED";
        REVERSED: "REVERSED";
    }>;
    occurredAt: z.ZodString;
    note: z.ZodNullable<z.ZodString>;
    stockMovementId: z.ZodNullable<z.ZodString>;
    createdBy: z.ZodNullable<z.ZodString>;
    lines: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        allocationId: z.ZodString;
        lineId: z.ZodString;
        itemId: z.ZodString;
        batchId: z.ZodNullable<z.ZodString>;
        destinationLocationId: z.ZodNullable<z.ZodString>;
        baseQuantity: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type InventoryTransferEventDto = z.infer<typeof InventoryTransferEventDtoSchema>;
export declare const InventoryTransferDtoSchema: z.ZodObject<{
    id: z.ZodString;
    number: z.ZodString;
    referenceNumber: z.ZodNullable<z.ZodString>;
    date: z.ZodString;
    sourceWarehouseId: z.ZodString;
    sourceWarehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    destinationWarehouseId: z.ZodString;
    destinationWarehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    description: z.ZodNullable<z.ZodString>;
    status: z.ZodEnum<{
        DRAFT: "DRAFT";
        CANCELLED: "CANCELLED";
        RECEIVED: "RECEIVED";
        IN_TRANSIT: "IN_TRANSIT";
        PARTIALLY_RECEIVED: "PARTIALLY_RECEIVED";
    }>;
    dispatchedAt: z.ZodNullable<z.ZodString>;
    dispatchedBy: z.ZodNullable<z.ZodString>;
    dispatchStockMovementId: z.ZodNullable<z.ZodString>;
    createdBy: z.ZodNullable<z.ZodString>;
    lines: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        transferId: z.ZodString;
        lineNo: z.ZodNumber;
        itemId: z.ZodString;
        itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        itemSku: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        sourceLocationId: z.ZodString;
        sourceLocationCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        destinationLocationId: z.ZodString;
        destinationLocationCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        unitId: z.ZodString;
        unitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        baseUnitId: z.ZodString;
        baseUnitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        requestedQty: z.ZodString;
        requestedBaseQty: z.ZodString;
        dispatchedBaseQty: z.ZodString;
        notes: z.ZodNullable<z.ZodString>;
        allocations: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            lineId: z.ZodString;
            batchId: z.ZodNullable<z.ZodString>;
            batchNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            dispatchedBaseQty: z.ZodString;
            receivedBaseQty: z.ZodString;
            lostBaseQty: z.ZodString;
            returnedBaseQty: z.ZodString;
            pendingBaseQty: z.ZodString;
        }, z.core.$strip>>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    events: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        transferId: z.ZodString;
        eventNo: z.ZodNumber;
        kind: z.ZodEnum<{
            RECEIPT: "RECEIPT";
            RETURN: "RETURN";
            LOSS: "LOSS";
        }>;
        status: z.ZodEnum<{
            POSTED: "POSTED";
            REVERSED: "REVERSED";
        }>;
        occurredAt: z.ZodString;
        note: z.ZodNullable<z.ZodString>;
        stockMovementId: z.ZodNullable<z.ZodString>;
        createdBy: z.ZodNullable<z.ZodString>;
        lines: z.ZodArray<z.ZodObject<{
            id: z.ZodString;
            allocationId: z.ZodString;
            lineId: z.ZodString;
            itemId: z.ZodString;
            batchId: z.ZodNullable<z.ZodString>;
            destinationLocationId: z.ZodNullable<z.ZodString>;
            baseQuantity: z.ZodString;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type InventoryTransferDto = z.infer<typeof InventoryTransferDtoSchema>;
export declare const InventoryTransferListItemDtoSchema: z.ZodObject<{
    id: z.ZodString;
    number: z.ZodString;
    referenceNumber: z.ZodNullable<z.ZodString>;
    date: z.ZodString;
    sourceWarehouseId: z.ZodString;
    sourceWarehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    destinationWarehouseId: z.ZodString;
    destinationWarehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    status: z.ZodEnum<{
        DRAFT: "DRAFT";
        CANCELLED: "CANCELLED";
        RECEIVED: "RECEIVED";
        IN_TRANSIT: "IN_TRANSIT";
        PARTIALLY_RECEIVED: "PARTIALLY_RECEIVED";
    }>;
    lineCount: z.ZodNumber;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type InventoryTransferListItemDto = z.infer<typeof InventoryTransferListItemDtoSchema>;
export declare const InventoryTransferOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    search: z.ZodOptional<z.ZodString>;
    sourceWarehouseId: z.ZodOptional<z.ZodString>;
    destinationWarehouseId: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<{
        DRAFT: "DRAFT";
        CANCELLED: "CANCELLED";
        RECEIVED: "RECEIVED";
        IN_TRANSIT: "IN_TRANSIT";
        PARTIALLY_RECEIVED: "PARTIALLY_RECEIVED";
    }>>;
    fromDate: z.ZodOptional<z.ZodString>;
    toDate: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type InventoryTransferOffsetListQuery = z.infer<typeof InventoryTransferOffsetListQuerySchema>;
export declare const InventoryTransferOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        number: z.ZodString;
        referenceNumber: z.ZodNullable<z.ZodString>;
        date: z.ZodString;
        sourceWarehouseId: z.ZodString;
        sourceWarehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        destinationWarehouseId: z.ZodString;
        destinationWarehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        status: z.ZodEnum<{
            DRAFT: "DRAFT";
            CANCELLED: "CANCELLED";
            RECEIVED: "RECEIVED";
            IN_TRANSIT: "IN_TRANSIT";
            PARTIALLY_RECEIVED: "PARTIALLY_RECEIVED";
        }>;
        lineCount: z.ZodNumber;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type InventoryTransferOffsetListResponse = z.infer<typeof InventoryTransferOffsetListResponseSchema>;
export declare const InventoryTransferOptionsQuerySchema: z.ZodObject<{
    search: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<{
        DRAFT: "DRAFT";
        CANCELLED: "CANCELLED";
        RECEIVED: "RECEIVED";
        IN_TRANSIT: "IN_TRANSIT";
        PARTIALLY_RECEIVED: "PARTIALLY_RECEIVED";
    }>>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type InventoryTransferOptionsQuery = z.infer<typeof InventoryTransferOptionsQuerySchema>;
export declare const InventoryTransferOptionDtoSchema: z.ZodObject<{
    id: z.ZodString;
    number: z.ZodString;
    status: z.ZodEnum<{
        DRAFT: "DRAFT";
        CANCELLED: "CANCELLED";
        RECEIVED: "RECEIVED";
        IN_TRANSIT: "IN_TRANSIT";
        PARTIALLY_RECEIVED: "PARTIALLY_RECEIVED";
    }>;
}, z.core.$strip>;
export type InventoryTransferOptionDto = z.infer<typeof InventoryTransferOptionDtoSchema>;
//# sourceMappingURL=schemas.d.ts.map