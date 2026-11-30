import { z } from "@avuny/zod";
export declare const StockMovementLineInputSchema: z.ZodObject<{
    itemId: z.ZodString;
    batchId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    fromLocationId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    toLocationId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    quantity: z.ZodString;
    cost: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
        source: z.ZodLiteral<"DOCUMENT">;
        totalValueMinor: z.ZodString;
        zeroCost: z.ZodOptional<z.ZodObject<{
            reason: z.ZodEnum<{
                OTHER: "OTHER";
                SAMPLE: "SAMPLE";
                PROMOTION: "PROMOTION";
                FREE_ISSUE: "FREE_ISSUE";
            }>;
        }, z.core.$strict>>;
    }, z.core.$strict>, z.ZodObject<{
        source: z.ZodLiteral<"USER">;
        unitCost: z.ZodString;
        zeroCost: z.ZodOptional<z.ZodObject<{
            reason: z.ZodEnum<{
                OTHER: "OTHER";
                SAMPLE: "SAMPLE";
                PROMOTION: "PROMOTION";
                FREE_ISSUE: "FREE_ISSUE";
            }>;
        }, z.core.$strict>>;
    }, z.core.$strict>, z.ZodObject<{
        source: z.ZodLiteral<"CONFIRMED_PROPOSAL">;
        unitCost: z.ZodString;
        proposedUnitCost: z.ZodString;
    }, z.core.$strict>, z.ZodObject<{
        source: z.ZodLiteral<"INHERITED">;
        sourceEntryId: z.ZodOptional<z.ZodString>;
        sourceLayerIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
        fromMovementId: z.ZodOptional<z.ZodString>;
        additionalValueMinor: z.ZodOptional<z.ZodString>;
    }, z.core.$strict>], "source">>;
}, z.core.$strip>;
export type StockMovementLineInput = z.infer<typeof StockMovementLineInputSchema>;
export declare const PostStockMovementSchema: z.ZodObject<{
    type: z.ZodEnum<{
        purchase_return: "purchase_return";
        adjustment: "adjustment";
        purchase: "purchase";
        transfer: "transfer";
        opening: "opening";
        sale: "sale";
        sale_return: "sale_return";
        assembly_consume: "assembly_consume";
        assembly_produce: "assembly_produce";
    }>;
    postedAt: z.ZodOptional<z.ZodString>;
    sourceType: z.ZodOptional<z.ZodString>;
    sourceId: z.ZodOptional<z.ZodString>;
    sourceRef: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodString>;
    currency: z.ZodOptional<z.ZodString>;
    lines: z.ZodArray<z.ZodObject<{
        itemId: z.ZodString;
        batchId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        fromLocationId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        toLocationId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        quantity: z.ZodString;
        cost: z.ZodOptional<z.ZodDiscriminatedUnion<[z.ZodObject<{
            source: z.ZodLiteral<"DOCUMENT">;
            totalValueMinor: z.ZodString;
            zeroCost: z.ZodOptional<z.ZodObject<{
                reason: z.ZodEnum<{
                    OTHER: "OTHER";
                    SAMPLE: "SAMPLE";
                    PROMOTION: "PROMOTION";
                    FREE_ISSUE: "FREE_ISSUE";
                }>;
            }, z.core.$strict>>;
        }, z.core.$strict>, z.ZodObject<{
            source: z.ZodLiteral<"USER">;
            unitCost: z.ZodString;
            zeroCost: z.ZodOptional<z.ZodObject<{
                reason: z.ZodEnum<{
                    OTHER: "OTHER";
                    SAMPLE: "SAMPLE";
                    PROMOTION: "PROMOTION";
                    FREE_ISSUE: "FREE_ISSUE";
                }>;
            }, z.core.$strict>>;
        }, z.core.$strict>, z.ZodObject<{
            source: z.ZodLiteral<"CONFIRMED_PROPOSAL">;
            unitCost: z.ZodString;
            proposedUnitCost: z.ZodString;
        }, z.core.$strict>, z.ZodObject<{
            source: z.ZodLiteral<"INHERITED">;
            sourceEntryId: z.ZodOptional<z.ZodString>;
            sourceLayerIds: z.ZodOptional<z.ZodArray<z.ZodString>>;
            fromMovementId: z.ZodOptional<z.ZodString>;
            additionalValueMinor: z.ZodOptional<z.ZodString>;
        }, z.core.$strict>], "source">>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PostStockMovementInput = z.infer<typeof PostStockMovementSchema>;
export declare const ReverseStockMovementSchema: z.ZodObject<{
    postedAt: z.ZodOptional<z.ZodString>;
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type ReverseStockMovementInput = z.infer<typeof ReverseStockMovementSchema>;
export declare const StockMovementLineDtoSchema: z.ZodObject<{
    id: z.ZodString;
    lineNo: z.ZodNumber;
    itemId: z.ZodString;
    batchId: z.ZodNullable<z.ZodString>;
    fromLocationId: z.ZodString;
    toLocationId: z.ZodString;
    quantity: z.ZodString;
}, z.core.$strip>;
export type StockMovementLineDto = z.infer<typeof StockMovementLineDtoSchema>;
export declare const StockMovementDtoSchema: z.ZodObject<{
    id: z.ZodString;
    type: z.ZodEnum<{
        purchase_return: "purchase_return";
        adjustment: "adjustment";
        purchase: "purchase";
        transfer: "transfer";
        opening: "opening";
        sale: "sale";
        sale_return: "sale_return";
        assembly_consume: "assembly_consume";
        assembly_produce: "assembly_produce";
    }>;
    postedAt: z.ZodString;
    sourceType: z.ZodNullable<z.ZodString>;
    sourceId: z.ZodNullable<z.ZodString>;
    sourceRef: z.ZodNullable<z.ZodString>;
    note: z.ZodNullable<z.ZodString>;
    reversalOfId: z.ZodNullable<z.ZodString>;
    reversedById: z.ZodNullable<z.ZodString>;
    createdBy: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    lines: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        lineNo: z.ZodNumber;
        itemId: z.ZodString;
        batchId: z.ZodNullable<z.ZodString>;
        fromLocationId: z.ZodString;
        toLocationId: z.ZodString;
        quantity: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type StockMovementDto = z.infer<typeof StockMovementDtoSchema>;
export declare const StockMovementLineHistoryQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    itemId: z.ZodOptional<z.ZodString>;
    batchId: z.ZodOptional<z.ZodString>;
    locationId: z.ZodOptional<z.ZodString>;
    warehouseId: z.ZodOptional<z.ZodString>;
    type: z.ZodOptional<z.ZodEnum<{
        purchase_return: "purchase_return";
        adjustment: "adjustment";
        purchase: "purchase";
        transfer: "transfer";
        opening: "opening";
        sale: "sale";
        sale_return: "sale_return";
        assembly_consume: "assembly_consume";
        assembly_produce: "assembly_produce";
    }>>;
    from: z.ZodOptional<z.ZodString>;
    to: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type StockMovementLineHistoryQuery = z.infer<typeof StockMovementLineHistoryQuerySchema>;
export declare const StockMovementLineHistoryItemSchema: z.ZodObject<{
    lineId: z.ZodString;
    movementId: z.ZodString;
    lineNo: z.ZodNumber;
    type: z.ZodEnum<{
        purchase_return: "purchase_return";
        adjustment: "adjustment";
        purchase: "purchase";
        transfer: "transfer";
        opening: "opening";
        sale: "sale";
        sale_return: "sale_return";
        assembly_consume: "assembly_consume";
        assembly_produce: "assembly_produce";
    }>;
    postedAt: z.ZodString;
    sourceType: z.ZodNullable<z.ZodString>;
    sourceId: z.ZodNullable<z.ZodString>;
    sourceRef: z.ZodNullable<z.ZodString>;
    isReversal: z.ZodBoolean;
    itemId: z.ZodString;
    itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    baseUnitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    batchId: z.ZodNullable<z.ZodString>;
    fromLocationId: z.ZodString;
    fromLocationCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    fromLocationName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    fromWarehouseId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    fromWarehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    fromWarehouseType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        physical: "physical";
        virtual: "virtual";
    }>>>;
    toLocationId: z.ZodString;
    toLocationCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    toLocationName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    toWarehouseId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    toWarehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    toWarehouseType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        physical: "physical";
        virtual: "virtual";
    }>>>;
    physicalWarehouseId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    physicalWarehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    physicalLocationId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    physicalLocationCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    physicalLocationName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    direction: z.ZodOptional<z.ZodEnum<{
        IN: "IN";
        OUT: "OUT";
    }>>;
    quantity: z.ZodString;
    runningBalance: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type StockMovementLineHistoryItem = z.infer<typeof StockMovementLineHistoryItemSchema>;
export declare const StockMovementLineHistoryResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        lineId: z.ZodString;
        movementId: z.ZodString;
        lineNo: z.ZodNumber;
        type: z.ZodEnum<{
            purchase_return: "purchase_return";
            adjustment: "adjustment";
            purchase: "purchase";
            transfer: "transfer";
            opening: "opening";
            sale: "sale";
            sale_return: "sale_return";
            assembly_consume: "assembly_consume";
            assembly_produce: "assembly_produce";
        }>;
        postedAt: z.ZodString;
        sourceType: z.ZodNullable<z.ZodString>;
        sourceId: z.ZodNullable<z.ZodString>;
        sourceRef: z.ZodNullable<z.ZodString>;
        isReversal: z.ZodBoolean;
        itemId: z.ZodString;
        itemName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        baseUnitSymbol: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        batchId: z.ZodNullable<z.ZodString>;
        fromLocationId: z.ZodString;
        fromLocationCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        fromLocationName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        fromWarehouseId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        fromWarehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        fromWarehouseType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
            physical: "physical";
            virtual: "virtual";
        }>>>;
        toLocationId: z.ZodString;
        toLocationCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        toLocationName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        toWarehouseId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        toWarehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        toWarehouseType: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
            physical: "physical";
            virtual: "virtual";
        }>>>;
        physicalWarehouseId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        physicalWarehouseName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        physicalLocationId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        physicalLocationCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        physicalLocationName: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        direction: z.ZodOptional<z.ZodEnum<{
            IN: "IN";
            OUT: "OUT";
        }>>;
        quantity: z.ZodString;
        runningBalance: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type StockMovementLineHistoryResponse = z.infer<typeof StockMovementLineHistoryResponseSchema>;
export declare const InventoryItemDtoSchema: z.ZodObject<{
    id: z.ZodString;
    itemId: z.ZodString;
    warehouseId: z.ZodString;
    locationId: z.ZodString;
    onHandQty: z.ZodString;
    reservedQty: z.ZodString;
    onOrderQty: z.ZodDefault<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type InventoryItemDto = z.infer<typeof InventoryItemDtoSchema>;
export declare const InventoryItemBatchDtoSchema: z.ZodObject<{
    id: z.ZodString;
    inventoryItemId: z.ZodString;
    itemId: z.ZodString;
    batchId: z.ZodString;
    onHandQty: z.ZodString;
    reservedQty: z.ZodString;
    onOrderQty: z.ZodDefault<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type InventoryItemBatchDto = z.infer<typeof InventoryItemBatchDtoSchema>;
export declare const StockBalanceDtoSchema: z.ZodObject<{
    id: z.ZodOptional<z.ZodString>;
    warehouseId: z.ZodString;
    warehouseName: z.ZodOptional<z.ZodString>;
    warehouseCode: z.ZodOptional<z.ZodString>;
    warehouseType: z.ZodOptional<z.ZodEnum<{
        physical: "physical";
        virtual: "virtual";
    }>>;
    locationId: z.ZodString;
    locationName: z.ZodOptional<z.ZodString>;
    locationCode: z.ZodOptional<z.ZodString>;
    locationType: z.ZodOptional<z.ZodString>;
    itemId: z.ZodString;
    batchId: z.ZodNullable<z.ZodString>;
    quantity: z.ZodString;
    onHandQty: z.ZodOptional<z.ZodString>;
    reservedQty: z.ZodOptional<z.ZodString>;
    onOrderQty: z.ZodOptional<z.ZodString>;
    availableQty: z.ZodOptional<z.ZodString>;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type StockBalanceDto = z.infer<typeof StockBalanceDtoSchema>;
export declare const StockBalanceListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    itemId: z.ZodOptional<z.ZodString>;
    batchId: z.ZodOptional<z.ZodString>;
    warehouseId: z.ZodOptional<z.ZodString>;
    locationId: z.ZodOptional<z.ZodString>;
    includeSystem: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    includeZero: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
}, z.core.$strip>;
export type StockBalanceListQuery = z.infer<typeof StockBalanceListQuerySchema>;
export declare const StockBalanceListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodOptional<z.ZodString>;
        warehouseId: z.ZodString;
        warehouseName: z.ZodOptional<z.ZodString>;
        warehouseCode: z.ZodOptional<z.ZodString>;
        warehouseType: z.ZodOptional<z.ZodEnum<{
            physical: "physical";
            virtual: "virtual";
        }>>;
        locationId: z.ZodString;
        locationName: z.ZodOptional<z.ZodString>;
        locationCode: z.ZodOptional<z.ZodString>;
        locationType: z.ZodOptional<z.ZodString>;
        itemId: z.ZodString;
        batchId: z.ZodNullable<z.ZodString>;
        quantity: z.ZodString;
        onHandQty: z.ZodOptional<z.ZodString>;
        reservedQty: z.ZodOptional<z.ZodString>;
        onOrderQty: z.ZodOptional<z.ZodString>;
        availableQty: z.ZodOptional<z.ZodString>;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type StockBalanceListResponse = z.infer<typeof StockBalanceListResponseSchema>;
/** On hand for several items at once (an item list column), optionally inside one warehouse. */
export declare const OnHandQuerySchema: z.ZodObject<{
    itemIds: z.ZodArray<z.ZodString>;
    warehouseId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type OnHandQuery = z.infer<typeof OnHandQuerySchema>;
export declare const OnHandResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        itemId: z.ZodString;
        quantity: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type OnHandResponse = z.infer<typeof OnHandResponseSchema>;
export declare const ItemStockDtoSchema: z.ZodObject<{
    itemId: z.ZodString;
    onHand: z.ZodString;
    inTransit: z.ZodString;
    reserved: z.ZodDefault<z.ZodString>;
    onOrder: z.ZodDefault<z.ZodString>;
    available: z.ZodDefault<z.ZodString>;
    warehouses: z.ZodArray<z.ZodObject<{
        warehouseId: z.ZodString;
        warehouseName: z.ZodOptional<z.ZodString>;
        warehouseCode: z.ZodOptional<z.ZodString>;
        warehouseType: z.ZodOptional<z.ZodEnum<{
            physical: "physical";
            virtual: "virtual";
        }>>;
        isSystem: z.ZodBoolean;
        quantity: z.ZodString;
        reserved: z.ZodOptional<z.ZodString>;
        onOrder: z.ZodOptional<z.ZodString>;
        available: z.ZodOptional<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type ItemStockDto = z.infer<typeof ItemStockDtoSchema>;
/** How much of a batch-tracked item is on hand per batch (real warehouses only, non-zero only). */
export declare const ItemBatchStockDtoSchema: z.ZodObject<{
    itemId: z.ZodString;
    batches: z.ZodArray<z.ZodObject<{
        batchId: z.ZodString;
        quantity: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type ItemBatchStockDto = z.infer<typeof ItemBatchStockDtoSchema>;
//# sourceMappingURL=schemas.d.ts.map