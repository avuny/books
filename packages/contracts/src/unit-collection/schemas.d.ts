import { z } from "@avuny/zod";
/** A decimal STRING (never a float), e.g. "0.01". Must be greater than zero. */
export declare const UnitConversionFactorSchema: z.ZodString;
export declare const UnitCollectionUnitInputSchema: z.ZodObject<{
    unitId: z.ZodString;
    conversionFactor: z.ZodString;
}, z.core.$strip>;
export type UnitCollectionUnitInput = z.infer<typeof UnitCollectionUnitInputSchema>;
export declare const CreateUnitCollectionSchema: z.ZodObject<{
    baseUnitId: z.ZodString;
    name: z.ZodOptional<z.ZodString>;
    units: z.ZodDefault<z.ZodArray<z.ZodObject<{
        unitId: z.ZodString;
        conversionFactor: z.ZodString;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type CreateUnitCollectionInput = z.infer<typeof CreateUnitCollectionSchema>;
export declare const UpdateUnitCollectionSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    units: z.ZodOptional<z.ZodArray<z.ZodObject<{
        unitId: z.ZodString;
        conversionFactor: z.ZodString;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type UpdateUnitCollectionInput = z.infer<typeof UpdateUnitCollectionSchema>;
export declare const UnitCollectionUnitDtoSchema: z.ZodObject<{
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
    conversionFactor: z.ZodString;
    isBase: z.ZodBoolean;
}, z.core.$strip>;
export type UnitCollectionUnitDto = z.infer<typeof UnitCollectionUnitDtoSchema>;
export declare const UnitCollectionDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    name: z.ZodString;
    baseUnitId: z.ZodString;
    units: z.ZodArray<z.ZodObject<{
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
        conversionFactor: z.ZodString;
        isBase: z.ZodBoolean;
    }, z.core.$strip>>;
    itemCount: z.ZodNumber;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type UnitCollectionDto = z.infer<typeof UnitCollectionDtoSchema>;
export declare const UnitCollectionListItemDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    name: z.ZodString;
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
    unitCount: z.ZodNumber;
    itemCount: z.ZodNumber;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type UnitCollectionListItemDto = z.infer<typeof UnitCollectionListItemDtoSchema>;
export declare const UnitCollectionOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    search: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type UnitCollectionOffsetListQuery = z.infer<typeof UnitCollectionOffsetListQuerySchema>;
export declare const UnitCollectionOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodString;
        name: z.ZodString;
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
        unitCount: z.ZodNumber;
        itemCount: z.ZodNumber;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type UnitCollectionOffsetListResponse = z.infer<typeof UnitCollectionOffsetListResponseSchema>;
export declare const unitCollectionOptionCursorSchema: z.ZodObject<{
    name: z.ZodString;
    id: z.ZodString;
}, z.core.$strip>;
export declare const UnitCollectionOptionListQuerySchema: z.ZodObject<{
    search: z.ZodOptional<z.ZodString>;
    cursor: z.ZodOptional<z.ZodString>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export declare const DeleteUnitCollectionResponseSchema: z.ZodObject<{
    id: z.ZodString;
}, z.core.$strip>;
export type DeleteUnitCollectionResponse = z.infer<typeof DeleteUnitCollectionResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map