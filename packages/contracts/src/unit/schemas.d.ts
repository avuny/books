import { z } from "@avuny/zod";
export declare const UnitTypeSchema: z.ZodEnum<{
    length: "length";
    count: "count";
    weight: "weight";
    area: "area";
    volume: "volume";
}>;
export declare const UnitDtoSchema: z.ZodObject<{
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
export type UnitDto = z.infer<typeof UnitDtoSchema>;
export type UnitListItemDto = UnitDto;
export declare const CreateUnitSchema: z.ZodObject<{
    name: z.ZodString;
    symbol: z.ZodString;
    type: z.ZodEnum<{
        length: "length";
        count: "count";
        weight: "weight";
        area: "area";
        volume: "volume";
    }>;
}, z.core.$strip>;
export type CreateUnitInput = z.infer<typeof CreateUnitSchema>;
export declare const UpdateUnitSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    symbol: z.ZodOptional<z.ZodString>;
    isActive: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export type UpdateUnitInput = z.infer<typeof UpdateUnitSchema>;
export declare const UnitOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    search: z.ZodOptional<z.ZodString>;
    type: z.ZodOptional<z.ZodEnum<{
        length: "length";
        count: "count";
        weight: "weight";
        area: "area";
        volume: "volume";
    }>>;
    isActive: z.ZodOptional<z.ZodCoercedBoolean<unknown>>;
}, z.core.$strip>;
export type UnitOffsetListQuery = z.infer<typeof UnitOffsetListQuerySchema>;
export declare const UnitOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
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
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type UnitOffsetListResponse = z.infer<typeof UnitOffsetListResponseSchema>;
/** Units picker: the shared option query plus optional filters. */
export declare const UnitOptionListQuerySchema: z.ZodObject<{
    search: z.ZodOptional<z.ZodString>;
    cursor: z.ZodOptional<z.ZodString>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    sameTypeAs: z.ZodOptional<z.ZodString>;
    type: z.ZodOptional<z.ZodEnum<{
        length: "length";
        count: "count";
        weight: "weight";
        area: "area";
        volume: "volume";
    }>>;
}, z.core.$strip>;
export type UnitOptionListQuery = z.infer<typeof UnitOptionListQuerySchema>;
export declare const unitOptionCursorSchema: z.ZodObject<{
    name: z.ZodString;
    id: z.ZodString;
}, z.core.$strip>;
export declare const DeleteUnitResponseSchema: z.ZodObject<{
    id: z.ZodString;
}, z.core.$strip>;
export type DeleteUnitResponse = z.infer<typeof DeleteUnitResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map