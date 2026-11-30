import { z } from "@avuny/zod";
export declare const BomLineInputSchema: z.ZodObject<{
    itemId: z.ZodString;
    unitId: z.ZodString;
    quantity: z.ZodString;
    scrapPercent: z.ZodDefault<z.ZodString>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type BomLineInput = z.infer<typeof BomLineInputSchema>;
export declare const BomCostLineInputSchema: z.ZodObject<{
    costTypeId: z.ZodString;
    description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    quantity: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    rateMinor: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    amountMinor: z.ZodString;
    scalesWithQty: z.ZodDefault<z.ZodBoolean>;
}, z.core.$strip>;
export type BomCostLineInput = z.infer<typeof BomCostLineInputSchema>;
/** SPEC R4/R10: at least one component, at most ASSEMBLY_MAX_COMPONENTS, at most BOM_MAX_COST_LINES cost lines. */
export declare const CreateBomSchema: z.ZodObject<{
    isDefault: z.ZodOptional<z.ZodBoolean>;
    lines: z.ZodArray<z.ZodObject<{
        itemId: z.ZodString;
        unitId: z.ZodString;
        quantity: z.ZodString;
        scrapPercent: z.ZodDefault<z.ZodString>;
        notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>;
    costLines: z.ZodOptional<z.ZodArray<z.ZodObject<{
        costTypeId: z.ZodString;
        description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        quantity: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        rateMinor: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        amountMinor: z.ZodString;
        scalesWithQty: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
    code: z.ZodString;
    name: z.ZodString;
    outputItemId: z.ZodString;
    outputUnitId: z.ZodString;
    outputQty: z.ZodString;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type CreateBomInput = z.infer<typeof CreateBomSchema>;
/** PATCH: header fields partial; when lines or costLines are present they replace the set (SPEC section 6). */
export declare const UpdateBomSchema: z.ZodObject<{
    code: z.ZodOptional<z.ZodString>;
    name: z.ZodOptional<z.ZodString>;
    outputItemId: z.ZodOptional<z.ZodString>;
    outputUnitId: z.ZodOptional<z.ZodString>;
    outputQty: z.ZodOptional<z.ZodString>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    lines: z.ZodOptional<z.ZodArray<z.ZodObject<{
        itemId: z.ZodString;
        unitId: z.ZodString;
        quantity: z.ZodString;
        scrapPercent: z.ZodDefault<z.ZodString>;
        notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    }, z.core.$strip>>>;
    costLines: z.ZodOptional<z.ZodArray<z.ZodObject<{
        costTypeId: z.ZodString;
        description: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        quantity: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        rateMinor: z.ZodOptional<z.ZodNullable<z.ZodString>>;
        amountMinor: z.ZodString;
        scalesWithQty: z.ZodDefault<z.ZodBoolean>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type UpdateBomInput = z.infer<typeof UpdateBomSchema>;
export declare const BomLineDtoSchema: z.ZodObject<{
    id: z.ZodString;
    bomId: z.ZodString;
    lineNo: z.ZodNumber;
    itemId: z.ZodString;
    itemName: z.ZodNullable<z.ZodString>;
    itemIsActive: z.ZodBoolean;
    unitId: z.ZodString;
    unitSymbol: z.ZodNullable<z.ZodString>;
    quantity: z.ZodString;
    conversionFactorSnapshot: z.ZodString;
    baseQty: z.ZodString;
    scrapPercent: z.ZodString;
    notes: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type BomLineDto = z.infer<typeof BomLineDtoSchema>;
export declare const BomCostLineDtoSchema: z.ZodObject<{
    id: z.ZodString;
    bomId: z.ZodString;
    lineNo: z.ZodNumber;
    costTypeId: z.ZodString;
    costTypeName: z.ZodNullable<z.ZodString>;
    description: z.ZodNullable<z.ZodString>;
    quantity: z.ZodNullable<z.ZodString>;
    rateMinor: z.ZodNullable<z.ZodString>;
    amountMinor: z.ZodString;
    scalesWithQty: z.ZodBoolean;
}, z.core.$strip>;
export type BomCostLineDto = z.infer<typeof BomCostLineDtoSchema>;
export declare const BomDtoSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    outputItemId: z.ZodString;
    outputItemName: z.ZodNullable<z.ZodString>;
    outputUnitId: z.ZodString;
    outputUnitSymbol: z.ZodNullable<z.ZodString>;
    outputQty: z.ZodString;
    outputBaseQty: z.ZodString;
    isDefault: z.ZodBoolean;
    isActive: z.ZodBoolean;
    notes: z.ZodNullable<z.ZodString>;
    lineCount: z.ZodNumber;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type BomDto = z.infer<typeof BomDtoSchema>;
export declare const BomDetailDtoSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    outputItemId: z.ZodString;
    outputItemName: z.ZodNullable<z.ZodString>;
    outputUnitId: z.ZodString;
    outputUnitSymbol: z.ZodNullable<z.ZodString>;
    outputQty: z.ZodString;
    outputBaseQty: z.ZodString;
    isDefault: z.ZodBoolean;
    isActive: z.ZodBoolean;
    notes: z.ZodNullable<z.ZodString>;
    lineCount: z.ZodNumber;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
    lines: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        bomId: z.ZodString;
        lineNo: z.ZodNumber;
        itemId: z.ZodString;
        itemName: z.ZodNullable<z.ZodString>;
        itemIsActive: z.ZodBoolean;
        unitId: z.ZodString;
        unitSymbol: z.ZodNullable<z.ZodString>;
        quantity: z.ZodString;
        conversionFactorSnapshot: z.ZodString;
        baseQty: z.ZodString;
        scrapPercent: z.ZodString;
        notes: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    costLines: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        bomId: z.ZodString;
        lineNo: z.ZodNumber;
        costTypeId: z.ZodString;
        costTypeName: z.ZodNullable<z.ZodString>;
        description: z.ZodNullable<z.ZodString>;
        quantity: z.ZodNullable<z.ZodString>;
        rateMinor: z.ZodNullable<z.ZodString>;
        amountMinor: z.ZodString;
        scalesWithQty: z.ZodBoolean;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type BomDetailDto = z.infer<typeof BomDetailDtoSchema>;
export declare const BomListQuerySchema: z.ZodObject<{
    outputItemId: z.ZodOptional<z.ZodString>;
    active: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    search: z.ZodOptional<z.ZodString>;
    offset: z.ZodOptional<z.ZodPipe<z.ZodString, z.ZodTransform<number, string>>>;
    limit: z.ZodOptional<z.ZodPipe<z.ZodString, z.ZodTransform<number, string>>>;
}, z.core.$strip>;
export type BomListQuery = z.infer<typeof BomListQuerySchema>;
export declare const BomListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        outputItemId: z.ZodString;
        outputItemName: z.ZodNullable<z.ZodString>;
        outputUnitId: z.ZodString;
        outputUnitSymbol: z.ZodNullable<z.ZodString>;
        outputQty: z.ZodString;
        outputBaseQty: z.ZodString;
        isDefault: z.ZodBoolean;
        isActive: z.ZodBoolean;
        notes: z.ZodNullable<z.ZodString>;
        lineCount: z.ZodNumber;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    total: z.ZodNumber;
}, z.core.$strip>;
export type BomListResponse = z.infer<typeof BomListResponseSchema>;
export declare const BomEstimateQuerySchema: z.ZodObject<{
    qty: z.ZodOptional<z.ZodString>;
    unitId: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type BomEstimateQuery = z.infer<typeof BomEstimateQuerySchema>;
export declare const BomEstimateLineSchema: z.ZodObject<{
    itemId: z.ZodString;
    itemName: z.ZodNullable<z.ZodString>;
    unitId: z.ZodString;
    unitSymbol: z.ZodNullable<z.ZodString>;
    qtyPerOutput: z.ZodString;
    consumedQty: z.ZodString;
    unitCost: z.ZodNullable<z.ZodString>;
    costSource: z.ZodEnum<{
        item_cost_price: "item_cost_price";
        last_layer: "last_layer";
        none: "none";
    }>;
    lineTotalMinor: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type BomEstimateLine = z.infer<typeof BomEstimateLineSchema>;
export declare const BomEstimateCostLineSchema: z.ZodObject<{
    costTypeId: z.ZodString;
    costTypeName: z.ZodNullable<z.ZodString>;
    description: z.ZodNullable<z.ZodString>;
    amountMinor: z.ZodString;
    scalesWithQty: z.ZodBoolean;
    scaledAmountMinor: z.ZodString;
}, z.core.$strip>;
export type BomEstimateCostLine = z.infer<typeof BomEstimateCostLineSchema>;
export declare const BomEstimateResponseSchema: z.ZodObject<{
    bomId: z.ZodString;
    outputQty: z.ZodString;
    outputUnitId: z.ZodString;
    outputUnitSymbol: z.ZodNullable<z.ZodString>;
    lines: z.ZodArray<z.ZodObject<{
        itemId: z.ZodString;
        itemName: z.ZodNullable<z.ZodString>;
        unitId: z.ZodString;
        unitSymbol: z.ZodNullable<z.ZodString>;
        qtyPerOutput: z.ZodString;
        consumedQty: z.ZodString;
        unitCost: z.ZodNullable<z.ZodString>;
        costSource: z.ZodEnum<{
            item_cost_price: "item_cost_price";
            last_layer: "last_layer";
            none: "none";
        }>;
        lineTotalMinor: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    costLines: z.ZodArray<z.ZodObject<{
        costTypeId: z.ZodString;
        costTypeName: z.ZodNullable<z.ZodString>;
        description: z.ZodNullable<z.ZodString>;
        amountMinor: z.ZodString;
        scalesWithQty: z.ZodBoolean;
        scaledAmountMinor: z.ZodString;
    }, z.core.$strip>>;
    componentsTotalMinor: z.ZodString;
    costsTotalMinor: z.ZodString;
    totalMinor: z.ZodString;
    perOutputUnitMinor: z.ZodString;
    currency: z.ZodString;
    isEstimate: z.ZodLiteral<true>;
}, z.core.$strip>;
export type BomEstimateResponse = z.infer<typeof BomEstimateResponseSchema>;
export declare const BomAvailabilityQuerySchema: z.ZodObject<{
    warehouseId: z.ZodString;
}, z.core.$strip>;
export type BomAvailabilityQuery = z.infer<typeof BomAvailabilityQuerySchema>;
export declare const BomAvailabilityLineSchema: z.ZodObject<{
    itemId: z.ZodString;
    itemName: z.ZodNullable<z.ZodString>;
    neededPerOutputBaseUnit: z.ZodString;
    availableBaseQty: z.ZodString;
    buildableQty: z.ZodString;
}, z.core.$strip>;
export type BomAvailabilityLine = z.infer<typeof BomAvailabilityLineSchema>;
export declare const BomAvailabilityResponseSchema: z.ZodObject<{
    bomId: z.ZodString;
    warehouseId: z.ZodString;
    maxBuildableQty: z.ZodString;
    limitingItemId: z.ZodNullable<z.ZodString>;
    limitingItemName: z.ZodNullable<z.ZodString>;
    lines: z.ZodArray<z.ZodObject<{
        itemId: z.ZodString;
        itemName: z.ZodNullable<z.ZodString>;
        neededPerOutputBaseUnit: z.ZodString;
        availableBaseQty: z.ZodString;
        buildableQty: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type BomAvailabilityResponse = z.infer<typeof BomAvailabilityResponseSchema>;
export declare const ItemBomSummarySchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    outputItemId: z.ZodString;
    outputItemName: z.ZodNullable<z.ZodString>;
    outputQty: z.ZodString;
    outputUnitId: z.ZodString;
    isDefault: z.ZodBoolean;
    isActive: z.ZodBoolean;
    lineCount: z.ZodNumber;
}, z.core.$strip>;
export type ItemBomSummary = z.infer<typeof ItemBomSummarySchema>;
export declare const ItemBomsResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        outputItemId: z.ZodString;
        outputItemName: z.ZodNullable<z.ZodString>;
        outputQty: z.ZodString;
        outputUnitId: z.ZodString;
        isDefault: z.ZodBoolean;
        isActive: z.ZodBoolean;
        lineCount: z.ZodNumber;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type ItemBomsResponse = z.infer<typeof ItemBomsResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map