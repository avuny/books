import { z } from "@avuny/zod";
/** Batch details as typed on a receipt, an opening balance or a production order. */
export declare const BatchInputSchema: z.ZodObject<{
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
}, z.core.$strip>;
export type BatchInput = z.infer<typeof BatchInputSchema>;
export declare const ChangeBatchStatusSchema: z.ZodObject<{
    status: z.ZodEnum<{
        blocked: "blocked";
        available: "available";
        quarantined: "quarantined";
        recalled: "recalled";
    }>;
    note: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type ChangeBatchStatusInput = z.infer<typeof ChangeBatchStatusSchema>;
export declare const BatchDtoSchema: z.ZodObject<{
    id: z.ZodString;
    itemId: z.ZodString;
    batchNumber: z.ZodString;
    manufacturedOn: z.ZodNullable<z.ZodString>;
    expiresOn: z.ZodNullable<z.ZodString>;
    shelfLifeValue: z.ZodNullable<z.ZodNumber>;
    shelfLifeUnit: z.ZodNullable<z.ZodEnum<{
        DAY: "DAY";
        MONTH: "MONTH";
        YEAR: "YEAR";
    }>>;
    status: z.ZodEnum<{
        blocked: "blocked";
        available: "available";
        quarantined: "quarantined";
        recalled: "recalled";
    }>;
    notes: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type BatchDto = z.infer<typeof BatchDtoSchema>;
export declare const BatchOffsetListQuerySchema: z.ZodObject<{
    page: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    pageSize: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    itemId: z.ZodString;
    status: z.ZodOptional<z.ZodEnum<{
        blocked: "blocked";
        available: "available";
        quarantined: "quarantined";
        recalled: "recalled";
    }>>;
    search: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type BatchOffsetListQuery = z.infer<typeof BatchOffsetListQuerySchema>;
export declare const BatchOffsetListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        itemId: z.ZodString;
        batchNumber: z.ZodString;
        manufacturedOn: z.ZodNullable<z.ZodString>;
        expiresOn: z.ZodNullable<z.ZodString>;
        shelfLifeValue: z.ZodNullable<z.ZodNumber>;
        shelfLifeUnit: z.ZodNullable<z.ZodEnum<{
            DAY: "DAY";
            MONTH: "MONTH";
            YEAR: "YEAR";
        }>>;
        status: z.ZodEnum<{
            blocked: "blocked";
            available: "available";
            quarantined: "quarantined";
            recalled: "recalled";
        }>;
        notes: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
    page: z.ZodNumber;
    pageSize: z.ZodNumber;
    total: z.ZodNumber;
}, z.core.$strip>;
export type BatchOffsetListResponse = z.infer<typeof BatchOffsetListResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map