import { z } from "@avuny/zod";
export declare const InventoryValuationMethodSchema: z.ZodEnum<{
    fifo: "fifo";
    weighted_average: "weighted_average";
}>;
export declare const ShelfLifeUnitSchema: z.ZodEnum<{
    DAY: "DAY";
    MONTH: "MONTH";
    YEAR: "YEAR";
}>;
export declare const ItemExpirySettingsInputSchema: z.ZodObject<{
    defaultShelfLifeValue: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
    defaultShelfLifeUnit: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
        DAY: "DAY";
        MONTH: "MONTH";
        YEAR: "YEAR";
    }>>>;
}, z.core.$strip>;
export type ItemExpirySettingsInput = z.infer<typeof ItemExpirySettingsInputSchema>;
export declare const ItemExpirySettingsDtoSchema: z.ZodObject<{
    defaultShelfLifeValue: z.ZodNullable<z.ZodNumber>;
    defaultShelfLifeUnit: z.ZodNullable<z.ZodEnum<{
        DAY: "DAY";
        MONTH: "MONTH";
        YEAR: "YEAR";
    }>>;
}, z.core.$strip>;
export type ItemExpirySettingsDto = z.infer<typeof ItemExpirySettingsDtoSchema>;
/**
 * Optional prices of ONE non-base unit of the item's collection, per 1 of that unit
 * (e.g. a ton can cost less than 1000 x 1 kg). Base-unit prices stay in costPrice/sellingPrice.
 */
export declare const ItemUnitPriceInputSchema: z.ZodObject<{
    unitId: z.ZodString;
    costPrice: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    sellingPrice: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type ItemUnitPriceInput = z.infer<typeof ItemUnitPriceInputSchema>;
export declare const ItemUnitPriceDtoSchema: z.ZodObject<{
    unit: z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodNullable<z.ZodString>;
        name: z.ZodString;
        symbol: z.ZodString;
        type: z.ZodEnum<{
            length: "length";
            count: "count";
            weight: "weight";
            area: "area";
            volume: "volume";
        }>;
        isActive: z.ZodBoolean;
        isSystem: z.ZodBoolean;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>;
    costPrice: z.ZodNullable<z.ZodString>;
    sellingPrice: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type ItemUnitPriceDto = z.infer<typeof ItemUnitPriceDtoSchema>;
export declare const ItemOpeningStockLineSchema: z.ZodObject<{
    locationId: z.ZodString;
    quantity: z.ZodString;
    unitId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    cost: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    postedAt: z.ZodOptional<z.ZodNullable<z.ZodUnion<[z.ZodString, z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>]>>>;
    manufacturedOn: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    batch: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        number: z.ZodString;
        manufacturedOn: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        expiresOn: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        shelfLifeValue: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
        shelfLifeUnit: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
            DAY: "DAY";
            MONTH: "MONTH";
            YEAR: "YEAR";
        }>>>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type ItemOpeningStockLine = z.infer<typeof ItemOpeningStockLineSchema>;
export declare const ItemOpeningStockSchema: z.ZodObject<{
    postedAt: z.ZodOptional<z.ZodUnion<[z.ZodString, z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>]>>;
    lines: z.ZodArray<z.ZodObject<{
        locationId: z.ZodString;
        quantity: z.ZodString;
        unitId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        cost: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        postedAt: z.ZodOptional<z.ZodNullable<z.ZodUnion<[z.ZodString, z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>]>>>;
        manufacturedOn: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        batch: z.ZodOptional<z.ZodNullable<z.ZodObject<{
            number: z.ZodString;
            manufacturedOn: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            expiresOn: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            shelfLifeValue: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
            shelfLifeUnit: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                DAY: "DAY";
                MONTH: "MONTH";
                YEAR: "YEAR";
            }>>>;
        }, z.core.$strip>>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type ItemOpeningStock = z.infer<typeof ItemOpeningStockSchema>;
export declare const CreateItemSchema: z.ZodObject<{
    name: z.ZodString;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    sku: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    barcode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    categoryId: z.ZodString;
    baseUnitId: z.ZodOptional<z.ZodString>;
    unitCollectionId: z.ZodOptional<z.ZodString>;
    canAssembled: z.ZodDefault<z.ZodBoolean>;
    isReturnable: z.ZodDefault<z.ZodBoolean>;
    isInventoryTracked: z.ZodDefault<z.ZodBoolean>;
    isBatchTracked: z.ZodDefault<z.ZodBoolean>;
    isExpiryTracked: z.ZodDefault<z.ZodBoolean>;
    expirySettings: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        defaultShelfLifeValue: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
        defaultShelfLifeUnit: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
            DAY: "DAY";
            MONTH: "MONTH";
            YEAR: "YEAR";
        }>>>;
    }, z.core.$strip>>>;
    openingStock: z.ZodOptional<z.ZodObject<{
        postedAt: z.ZodOptional<z.ZodUnion<[z.ZodString, z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>]>>;
        lines: z.ZodArray<z.ZodObject<{
            locationId: z.ZodString;
            quantity: z.ZodString;
            unitId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            cost: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            postedAt: z.ZodOptional<z.ZodNullable<z.ZodUnion<[z.ZodString, z.ZodPipe<z.ZodString, z.ZodTransform<string, string>>]>>>;
            manufacturedOn: z.ZodOptional<z.ZodNullable<z.ZodString>>;
            batch: z.ZodOptional<z.ZodNullable<z.ZodObject<{
                number: z.ZodString;
                manufacturedOn: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                expiresOn: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
                shelfLifeValue: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
                shelfLifeUnit: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
                    DAY: "DAY";
                    MONTH: "MONTH";
                    YEAR: "YEAR";
                }>>>;
            }, z.core.$strip>>>;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
    inventoryValuationMethod: z.ZodDefault<z.ZodEnum<{
        fifo: "fifo";
        weighted_average: "weighted_average";
    }>>;
    allowNegativeStock: z.ZodDefault<z.ZodBoolean>;
    reorderPoint: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    costPrice: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    sellingPrice: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    unitPrices: z.ZodOptional<z.ZodArray<z.ZodObject<{
        unitId: z.ZodString;
        costPrice: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        sellingPrice: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type CreateItemInput = z.infer<typeof CreateItemSchema>;
export declare const UpdateItemSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    sku: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    barcode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    categoryId: z.ZodOptional<z.ZodString>;
    baseUnitId: z.ZodOptional<z.ZodString>;
    unitCollectionId: z.ZodOptional<z.ZodString>;
    canAssembled: z.ZodOptional<z.ZodBoolean>;
    isReturnable: z.ZodOptional<z.ZodBoolean>;
    isInventoryTracked: z.ZodOptional<z.ZodBoolean>;
    isBatchTracked: z.ZodOptional<z.ZodBoolean>;
    isExpiryTracked: z.ZodOptional<z.ZodBoolean>;
    expirySettings: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        defaultShelfLifeValue: z.ZodOptional<z.ZodNullable<z.ZodNumber>>;
        defaultShelfLifeUnit: z.ZodOptional<z.ZodNullable<z.ZodEnum<{
            DAY: "DAY";
            MONTH: "MONTH";
            YEAR: "YEAR";
        }>>>;
    }, z.core.$strip>>>;
    inventoryValuationMethod: z.ZodOptional<z.ZodEnum<{
        fifo: "fifo";
        weighted_average: "weighted_average";
    }>>;
    isActive: z.ZodOptional<z.ZodBoolean>;
    allowNegativeStock: z.ZodOptional<z.ZodBoolean>;
    reorderPoint: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    costPrice: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    sellingPrice: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    unitPrices: z.ZodOptional<z.ZodArray<z.ZodObject<{
        unitId: z.ZodString;
        costPrice: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        sellingPrice: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type UpdateItemInput = z.infer<typeof UpdateItemSchema>;
export declare const ItemDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    name: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
    sku: z.ZodNullable<z.ZodString>;
    barcode: z.ZodNullable<z.ZodString>;
    categoryId: z.ZodString;
    categoryName: z.ZodString;
    baseUnit: z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodNullable<z.ZodString>;
        name: z.ZodString;
        symbol: z.ZodString;
        type: z.ZodEnum<{
            length: "length";
            count: "count";
            weight: "weight";
            area: "area";
            volume: "volume";
        }>;
        isActive: z.ZodBoolean;
        isSystem: z.ZodBoolean;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>;
    unitCollectionId: z.ZodString;
    canAssembled: z.ZodBoolean;
    isReturnable: z.ZodBoolean;
    isInventoryTracked: z.ZodBoolean;
    isBatchTracked: z.ZodBoolean;
    isExpiryTracked: z.ZodBoolean;
    expirySettings: z.ZodOptional<z.ZodNullable<z.ZodObject<{
        defaultShelfLifeValue: z.ZodNullable<z.ZodNumber>;
        defaultShelfLifeUnit: z.ZodNullable<z.ZodEnum<{
            DAY: "DAY";
            MONTH: "MONTH";
            YEAR: "YEAR";
        }>>;
    }, z.core.$strip>>>;
    inventoryValuationMethod: z.ZodEnum<{
        fifo: "fifo";
        weighted_average: "weighted_average";
    }>;
    isActive: z.ZodBoolean;
    allowNegativeStock: z.ZodBoolean;
    reorderPoint: z.ZodNullable<z.ZodString>;
    costPrice: z.ZodNullable<z.ZodString>;
    sellingPrice: z.ZodNullable<z.ZodString>;
    unitPrices: z.ZodArray<z.ZodObject<{
        unit: z.ZodObject<{
            id: z.ZodString;
            orgId: z.ZodNullable<z.ZodString>;
            name: z.ZodString;
            symbol: z.ZodString;
            type: z.ZodEnum<{
                length: "length";
                count: "count";
                weight: "weight";
                area: "area";
                volume: "volume";
            }>;
            isActive: z.ZodBoolean;
            isSystem: z.ZodBoolean;
            createdAt: z.ZodString;
            updatedAt: z.ZodString;
        }, z.core.$strip>;
        costPrice: z.ZodNullable<z.ZodString>;
        sellingPrice: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type ItemDto = z.infer<typeof ItemDtoSchema>;
export declare const ItemListItemDtoSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    sku: z.ZodNullable<z.ZodString>;
    barcode: z.ZodNullable<z.ZodString>;
    categoryId: z.ZodString;
    categoryName: z.ZodString;
    baseUnit: z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodNullable<z.ZodString>;
        name: z.ZodString;
        symbol: z.ZodString;
        type: z.ZodEnum<{
            length: "length";
            count: "count";
            weight: "weight";
            area: "area";
            volume: "volume";
        }>;
        isActive: z.ZodBoolean;
        isSystem: z.ZodBoolean;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>;
    isInventoryTracked: z.ZodBoolean;
    isBatchTracked: z.ZodBoolean;
    isExpiryTracked: z.ZodBoolean;
    isActive: z.ZodBoolean;
    availableQuantity: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type ItemListItemDto = z.infer<typeof ItemListItemDtoSchema>;
export declare const ItemOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    search: z.ZodOptional<z.ZodString>;
    categoryId: z.ZodOptional<z.ZodString>;
    includeSubcategories: z.ZodPipe<z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>, z.ZodTransform<boolean, boolean | undefined>>;
    isActive: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    warehouseId: z.ZodOptional<z.ZodString>;
    locationId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type ItemOffsetListQuery = z.infer<typeof ItemOffsetListQuerySchema>;
export declare const ItemOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        sku: z.ZodNullable<z.ZodString>;
        barcode: z.ZodNullable<z.ZodString>;
        categoryId: z.ZodString;
        categoryName: z.ZodString;
        baseUnit: z.ZodObject<{
            id: z.ZodString;
            orgId: z.ZodNullable<z.ZodString>;
            name: z.ZodString;
            symbol: z.ZodString;
            type: z.ZodEnum<{
                length: "length";
                count: "count";
                weight: "weight";
                area: "area";
                volume: "volume";
            }>;
            isActive: z.ZodBoolean;
            isSystem: z.ZodBoolean;
            createdAt: z.ZodString;
            updatedAt: z.ZodString;
        }, z.core.$strip>;
        isInventoryTracked: z.ZodBoolean;
        isBatchTracked: z.ZodBoolean;
        isExpiryTracked: z.ZodBoolean;
        isActive: z.ZodBoolean;
        availableQuantity: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type ItemOffsetListResponse = z.infer<typeof ItemOffsetListResponseSchema>;
/** Cursor of the item picker (GET .../item-options): last name + id of the page. */
export declare const itemOptionCursorSchema: z.ZodObject<{
    name: z.ZodString;
    id: z.ZodString;
}, z.core.$strip>;
export type ItemOptionCursor = z.infer<typeof itemOptionCursorSchema>;
export declare const DeleteItemResponseSchema: z.ZodObject<{
    id: z.ZodString;
}, z.core.$strip>;
export type DeleteItemResponse = z.infer<typeof DeleteItemResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map