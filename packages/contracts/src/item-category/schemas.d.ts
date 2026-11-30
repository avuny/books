import { z } from "@avuny/zod";
export declare const CreateItemCategorySchema: z.ZodObject<{
    name: z.ZodString;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    parentId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type CreateItemCategoryInput = z.infer<typeof CreateItemCategorySchema>;
export declare const UpdateItemCategorySchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    parentId: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    isActive: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export type UpdateItemCategoryInput = z.infer<typeof UpdateItemCategorySchema>;
export declare const ItemCategoryDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    name: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
    isActive: z.ZodBoolean;
    childCount: z.ZodNumber;
    itemCount: z.ZodNumber;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type ItemCategoryDto = z.infer<typeof ItemCategoryDtoSchema>;
/** Same shape as the detail DTO: the list screens show the counts too. */
export declare const ItemCategoryListItemDtoSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    name: z.ZodString;
    description: z.ZodNullable<z.ZodString>;
    isActive: z.ZodBoolean;
    childCount: z.ZodNumber;
    itemCount: z.ZodNumber;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type ItemCategoryListItemDto = ItemCategoryDto;
/** One row of the whole tree. The client nests them by parentId. */
export declare const ItemCategoryTreeNodeSchema: z.ZodObject<{
    id: z.ZodString;
    parentId: z.ZodNullable<z.ZodString>;
    name: z.ZodString;
    isActive: z.ZodBoolean;
}, z.core.$strip>;
export type ItemCategoryTreeNode = z.infer<typeof ItemCategoryTreeNodeSchema>;
export declare const ItemCategoryTreeResponseSchema: z.ZodObject<{
    nodes: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        parentId: z.ZodNullable<z.ZodString>;
        name: z.ZodString;
        isActive: z.ZodBoolean;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type ItemCategoryTreeResponse = z.infer<typeof ItemCategoryTreeResponseSchema>;
export declare const ItemCategoryOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    search: z.ZodOptional<z.ZodString>;
    isActive: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    parentId: z.ZodOptional<z.ZodUnion<readonly [z.ZodLiteral<"root">, z.ZodString]>>;
}, z.core.$strip>;
export type ItemCategoryOffsetListQuery = z.infer<typeof ItemCategoryOffsetListQuerySchema>;
export declare const ItemCategoryOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodString;
        parentId: z.ZodNullable<z.ZodString>;
        name: z.ZodString;
        description: z.ZodNullable<z.ZodString>;
        isActive: z.ZodBoolean;
        childCount: z.ZodNumber;
        itemCount: z.ZodNumber;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type ItemCategoryOffsetListResponse = z.infer<typeof ItemCategoryOffsetListResponseSchema>;
/** Cursor of the category picker (GET .../item-category-options): last name + id of the page. */
export declare const itemCategoryOptionCursorSchema: z.ZodObject<{
    name: z.ZodString;
    id: z.ZodString;
}, z.core.$strip>;
export declare const DeleteItemCategoryResponseSchema: z.ZodObject<{
    id: z.ZodString;
}, z.core.$strip>;
export type DeleteItemCategoryResponse = z.infer<typeof DeleteItemCategoryResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map