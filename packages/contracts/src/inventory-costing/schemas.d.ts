import { z } from "@avuny/zod";
export declare const CostSourceSchema: z.ZodEnum<{
    DOCUMENT: "DOCUMENT";
    USER: "USER";
    INHERITED: "INHERITED";
    CONFIRMED_PROPOSAL: "CONFIRMED_PROPOSAL";
}>;
export declare const CostEntrySourceSchema: z.ZodEnum<{
    DOCUMENT: "DOCUMENT";
    USER: "USER";
    INHERITED: "INHERITED";
    CONFIRMED_PROPOSAL: "CONFIRMED_PROPOSAL";
    METHOD: "METHOD";
    CONVERSION: "CONVERSION";
}>;
export declare const CostEntryKindSchema: z.ZodEnum<{
    CONVERSION: "CONVERSION";
    RECEIPT: "RECEIPT";
    ISSUE: "ISSUE";
    REVERSAL_IN: "REVERSAL_IN";
    REVERSAL_OUT: "REVERSAL_OUT";
    REVALUATION: "REVALUATION";
}>;
export declare const ZeroCostReasonSchema: z.ZodEnum<{
    OTHER: "OTHER";
    SAMPLE: "SAMPLE";
    PROMOTION: "PROMOTION";
    FREE_ISSUE: "FREE_ISSUE";
}>;
/** Integer minor units as a string, so no precision is lost in JSON. */
export declare const ValueMinorSchema: z.ZodString;
/** Unit cost in minor units per base unit, decimal string, up to 10 decimals. */
export declare const UnitCostMinorSchema: z.ZodString;
export declare const ZeroCostSchema: z.ZodObject<{
    reason: z.ZodEnum<{
        OTHER: "OTHER";
        SAMPLE: "SAMPLE";
        PROMOTION: "PROMOTION";
        FREE_ISSUE: "FREE_ISSUE";
    }>;
}, z.core.$strict>;
/**
 * Cost determination for one value-in line (SPEC 7.1). There is no default: a line without a
 * valid cost input is rejected by the stock engine with STOCK_MOVEMENT_COST_REQUIRED.
 * A zero value needs `zeroCost` with a reason (R3), except INHERITED.
 */
export declare const CostInputSchema: z.ZodDiscriminatedUnion<[z.ZodObject<{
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
}, z.core.$strict>], "source">;
export type CostInput = z.infer<typeof CostInputSchema>;
//# sourceMappingURL=schemas.d.ts.map