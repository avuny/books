import { z } from "@avuny/zod";
export declare const CreateWarehouseSchema: z.ZodObject<{
    code: z.ZodString;
    name: z.ZodString;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    type: z.ZodDefault<z.ZodEnum<{
        physical: "physical";
        virtual: "virtual";
    }>>;
    addressLine: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    city: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    region: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    postalCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    countryCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    createDefaultLocation: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
export type CreateWarehouseInput = z.infer<typeof CreateWarehouseSchema>;
export declare const UpdateWarehouseSchema: z.ZodObject<{
    code: z.ZodOptional<z.ZodString>;
    name: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    addressLine: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    city: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    region: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    postalCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    countryCode: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type UpdateWarehouseInput = z.infer<typeof UpdateWarehouseSchema>;
export declare const WarehouseDtoSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
    type: z.ZodEnum<{
        physical: "physical";
        virtual: "virtual";
    }>;
    isDefault: z.ZodBoolean;
    isSystem: z.ZodBoolean;
    isActive: z.ZodBoolean;
    addressLine: z.ZodNullable<z.ZodString>;
    city: z.ZodNullable<z.ZodString>;
    region: z.ZodNullable<z.ZodString>;
    postalCode: z.ZodNullable<z.ZodString>;
    countryCode: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type WarehouseDto = z.infer<typeof WarehouseDtoSchema>;
export declare const WarehouseListItemDtoSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    type: z.ZodEnum<{
        physical: "physical";
        virtual: "virtual";
    }>;
    isDefault: z.ZodBoolean;
    isSystem: z.ZodBoolean;
    isActive: z.ZodBoolean;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type WarehouseListItemDto = z.infer<typeof WarehouseListItemDtoSchema>;
export declare const DeleteWarehouseResultSchema: z.ZodObject<{
    id: z.ZodString;
}, z.core.$strip>;
export type DeleteWarehouseResult = z.infer<typeof DeleteWarehouseResultSchema>;
export declare const WarehouseOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    search: z.ZodOptional<z.ZodString>;
    type: z.ZodOptional<z.ZodEnum<{
        physical: "physical";
        virtual: "virtual";
    }>>;
    isActive: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
}, z.core.$strip>;
export type WarehouseOffsetListQuery = z.infer<typeof WarehouseOffsetListQuerySchema>;
export declare const WarehouseOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        type: z.ZodEnum<{
            physical: "physical";
            virtual: "virtual";
        }>;
        isDefault: z.ZodBoolean;
        isSystem: z.ZodBoolean;
        isActive: z.ZodBoolean;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type WarehouseOffsetListResponse = z.infer<typeof WarehouseOffsetListResponseSchema>;
export declare const WarehouseOptionListQuerySchema: z.ZodObject<{
    search: z.ZodOptional<z.ZodString>;
    type: z.ZodOptional<z.ZodEnum<{
        physical: "physical";
        virtual: "virtual";
    }>>;
    includeSystem: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    cursor: z.ZodOptional<z.ZodString>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type WarehouseOptionListQuery = z.infer<typeof WarehouseOptionListQuerySchema>;
/** Keyset cursor payload: ordered by label then id. */
export declare const WarehouseOptionCursorSchema: z.ZodObject<{
    name: z.ZodString;
    id: z.ZodString;
}, z.core.$strip>;
export type WarehouseOptionCursor = z.infer<typeof WarehouseOptionCursorSchema>;
//# sourceMappingURL=schemas.d.ts.map