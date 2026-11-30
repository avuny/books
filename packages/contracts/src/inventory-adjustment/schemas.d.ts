import { z } from "@avuny/zod";
export declare const InventoryAdjustmentStatusSchema: z.ZodEnum<{
    DRAFT: "DRAFT";
    CONFIRMED: "CONFIRMED";
    CANCELLED: "CANCELLED";
}>;
export declare const InventoryAdjustmentDirectionSchema: z.ZodEnum<{
    INCREASE: "INCREASE";
    DECREASE: "DECREASE";
    BOTH: "BOTH";
}>;
export declare const InventoryAdjustmentReasonCodeSchema: z.ZodEnum<{
    OTHER: "OTHER";
    EXPIRED: "EXPIRED";
    COUNT_SHORTAGE: "COUNT_SHORTAGE";
    COUNT_SURPLUS: "COUNT_SURPLUS";
    DAMAGE: "DAMAGE";
    THEFT: "THEFT";
    FOUND_STOCK: "FOUND_STOCK";
}>;
export declare const InventoryAdjustmentReasonDtoSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    direction: z.ZodEnum<{
        INCREASE: "INCREASE";
        DECREASE: "DECREASE";
        BOTH: "BOTH";
    }>;
    isSystem: z.ZodBoolean;
    isActive: z.ZodBoolean;
    sortOrder: z.ZodNumber;
}, z.core.$strip>;
export type InventoryAdjustmentReasonDto = z.infer<typeof InventoryAdjustmentReasonDtoSchema>;
export declare const InventoryAdjustmentReasonListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        direction: z.ZodEnum<{
            INCREASE: "INCREASE";
            DECREASE: "DECREASE";
            BOTH: "BOTH";
        }>;
        isSystem: z.ZodBoolean;
        isActive: z.ZodBoolean;
        sortOrder: z.ZodNumber;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type InventoryAdjustmentReasonListResponse = z.infer<typeof InventoryAdjustmentReasonListResponseSchema>;
export declare const InventoryAdjustmentLineInputSchema: z.ZodObject<{
    itemId: z.ZodString;
    locationId: z.ZodString;
    unitId: z.ZodString;
    batchId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    countedQuantity: z.ZodString;
    snapshotToken: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    unitCost: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    zeroCostReason: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        OTHER: "OTHER";
        SAMPLE: "SAMPLE";
        PROMOTION: "PROMOTION";
        FREE_ISSUE: "FREE_ISSUE";
    }>>>;
    proposedUnitCost: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type InventoryAdjustmentLineInput = z.infer<typeof InventoryAdjustmentLineInputSchema>;
export declare const InventoryAdjustmentLineDtoSchema: z.ZodObject<{
    id: z.ZodString;
    adjustmentId: z.ZodString;
    lineNo: z.ZodNumber;
    itemId: z.ZodString;
    itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    itemSku: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    locationId: z.ZodString;
    locationName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    locationCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    unitId: z.ZodString;
    unitName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    unitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    baseUnitId: z.ZodString;
    baseUnitName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    baseUnitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    batchId: z.ZodNullable<z.ZodString>;
    batchNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    countedQuantity: z.ZodString;
    systemQuantityBase: z.ZodString;
    countedQuantityBase: z.ZodString;
    quantityDeltaBase: z.ZodString;
    snapshotToken: z.ZodNullable<z.ZodString>;
    notes: z.ZodNullable<z.ZodString>;
    unitCost: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    zeroCostReason: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    proposedUnitCost: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type InventoryAdjustmentLineDto = z.infer<typeof InventoryAdjustmentLineDtoSchema>;
export declare const CreateInventoryAdjustmentSchema: z.ZodObject<{
    referenceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    date: z.ZodString;
    warehouseId: z.ZodString;
    reasonId: z.ZodString;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lines: z.ZodArray<z.ZodObject<{
        itemId: z.ZodString;
        locationId: z.ZodString;
        unitId: z.ZodString;
        batchId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        countedQuantity: z.ZodString;
        snapshotToken: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        unitCost: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        zeroCostReason: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
            OTHER: "OTHER";
            SAMPLE: "SAMPLE";
            PROMOTION: "PROMOTION";
            FREE_ISSUE: "FREE_ISSUE";
        }>>>;
        proposedUnitCost: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type CreateInventoryAdjustmentInput = z.infer<typeof CreateInventoryAdjustmentSchema>;
export declare const UpdateInventoryAdjustmentSchema: z.ZodObject<{
    referenceNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    date: z.ZodOptional<z.ZodString>;
    warehouseId: z.ZodOptional<z.ZodString>;
    reasonId: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lines: z.ZodOptional<z.ZodArray<z.ZodObject<{
        itemId: z.ZodString;
        locationId: z.ZodString;
        unitId: z.ZodString;
        batchId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        countedQuantity: z.ZodString;
        snapshotToken: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        unitCost: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        zeroCostReason: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
            OTHER: "OTHER";
            SAMPLE: "SAMPLE";
            PROMOTION: "PROMOTION";
            FREE_ISSUE: "FREE_ISSUE";
        }>>>;
        proposedUnitCost: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type UpdateInventoryAdjustmentInput = z.infer<typeof UpdateInventoryAdjustmentSchema>;
export declare const InventoryAdjustmentDtoSchema: z.ZodObject<{
    id: z.ZodString;
    number: z.ZodString;
    referenceNumber: z.ZodNullable<z.ZodString>;
    date: z.ZodString;
    warehouseId: z.ZodString;
    warehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    warehouseCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    reasonId: z.ZodString;
    reasonName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    reasonCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    description: z.ZodNullable<z.ZodString>;
    status: z.ZodEnum<{
        DRAFT: "DRAFT";
        CONFIRMED: "CONFIRMED";
        CANCELLED: "CANCELLED";
    }>;
    createdBy: z.ZodNullable<z.ZodString>;
    createdByName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    confirmedBy: z.ZodNullable<z.ZodString>;
    confirmedByName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    confirmedAt: z.ZodNullable<z.ZodString>;
    stockMovementId: z.ZodNullable<z.ZodString>;
    journalEntryId: z.ZodNullable<z.ZodString>;
    journalEntryNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lines: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        adjustmentId: z.ZodString;
        lineNo: z.ZodNumber;
        itemId: z.ZodString;
        itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        itemSku: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        locationId: z.ZodString;
        locationName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        locationCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        unitId: z.ZodString;
        unitName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        unitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        baseUnitId: z.ZodString;
        baseUnitName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        baseUnitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        batchId: z.ZodNullable<z.ZodString>;
        batchNumber: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        countedQuantity: z.ZodString;
        systemQuantityBase: z.ZodString;
        countedQuantityBase: z.ZodString;
        quantityDeltaBase: z.ZodString;
        snapshotToken: z.ZodNullable<z.ZodString>;
        notes: z.ZodNullable<z.ZodString>;
        unitCost: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        zeroCostReason: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        proposedUnitCost: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type InventoryAdjustmentDto = z.infer<typeof InventoryAdjustmentDtoSchema>;
export declare const InventoryAdjustmentListItemDtoSchema: z.ZodObject<{
    id: z.ZodString;
    number: z.ZodString;
    referenceNumber: z.ZodNullable<z.ZodString>;
    date: z.ZodString;
    warehouseId: z.ZodString;
    warehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    warehouseCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    reasonId: z.ZodString;
    reasonName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    reasonCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    status: z.ZodEnum<{
        DRAFT: "DRAFT";
        CONFIRMED: "CONFIRMED";
        CANCELLED: "CANCELLED";
    }>;
    lineCount: z.ZodNumber;
    createdBy: z.ZodNullable<z.ZodString>;
    confirmedAt: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type InventoryAdjustmentListItemDto = z.infer<typeof InventoryAdjustmentListItemDtoSchema>;
export declare const InventoryAdjustmentOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    search: z.ZodOptional<z.ZodString>;
    warehouseId: z.ZodOptional<z.ZodString>;
    reasonId: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<{
        DRAFT: "DRAFT";
        CONFIRMED: "CONFIRMED";
        CANCELLED: "CANCELLED";
    }>>;
    fromDate: z.ZodOptional<z.ZodString>;
    toDate: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type InventoryAdjustmentOffsetListQuery = z.infer<typeof InventoryAdjustmentOffsetListQuerySchema>;
export declare const InventoryAdjustmentOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        number: z.ZodString;
        referenceNumber: z.ZodNullable<z.ZodString>;
        date: z.ZodString;
        warehouseId: z.ZodString;
        warehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        warehouseCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        reasonId: z.ZodString;
        reasonName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        reasonCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        status: z.ZodEnum<{
            DRAFT: "DRAFT";
            CONFIRMED: "CONFIRMED";
            CANCELLED: "CANCELLED";
        }>;
        lineCount: z.ZodNumber;
        createdBy: z.ZodNullable<z.ZodString>;
        confirmedAt: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type InventoryAdjustmentOffsetListResponse = z.infer<typeof InventoryAdjustmentOffsetListResponseSchema>;
export declare const StockSnapshotQuerySchema: z.ZodObject<{
    warehouseId: z.ZodString;
    itemId: z.ZodString;
    locationId: z.ZodString;
    unitId: z.ZodString;
    batchId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type StockSnapshotQuery = z.infer<typeof StockSnapshotQuerySchema>;
export declare const StockSnapshotDtoSchema: z.ZodObject<{
    itemId: z.ZodString;
    locationId: z.ZodString;
    batchId: z.ZodNullable<z.ZodString>;
    baseUnitId: z.ZodString;
    selectedUnitId: z.ZodString;
    conversionFactor: z.ZodString;
    systemQuantityBase: z.ZodString;
    systemQuantitySelectedUnit: z.ZodString;
    snapshotToken: z.ZodString;
    proposedUnitCost: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type StockSnapshotDto = z.infer<typeof StockSnapshotDtoSchema>;
//# sourceMappingURL=schemas.d.ts.map