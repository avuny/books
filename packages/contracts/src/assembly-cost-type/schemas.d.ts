import { z } from "@avuny/zod";
export declare const AssemblyCostKindSchema: z.ZodEnum<{
    LABOR: "LABOR";
    MACHINE: "MACHINE";
    OVERHEAD: "OVERHEAD";
    SERVICE: "SERVICE";
    OTHER: "OTHER";
}>;
export declare const AssemblyCostTypeDtoSchema: z.ZodObject<{
    id: z.ZodString;
    name: z.ZodString;
    kind: z.ZodEnum<{
        LABOR: "LABOR";
        MACHINE: "MACHINE";
        OVERHEAD: "OVERHEAD";
        SERVICE: "SERVICE";
        OTHER: "OTHER";
    }>;
    defaultRateMinor: z.ZodNullable<z.ZodString>;
    unitLabel: z.ZodNullable<z.ZodString>;
    isActive: z.ZodBoolean;
    isDefault: z.ZodBoolean;
    notes: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    updatedAt: z.ZodString;
}, z.core.$strip>;
export type AssemblyCostTypeDto = z.infer<typeof AssemblyCostTypeDtoSchema>;
export declare const CreateAssemblyCostTypeSchema: z.ZodObject<{
    name: z.ZodString;
    kind: z.ZodEnum<{
        LABOR: "LABOR";
        MACHINE: "MACHINE";
        OVERHEAD: "OVERHEAD";
        SERVICE: "SERVICE";
        OTHER: "OTHER";
    }>;
    defaultRateMinor: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    unitLabel: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type CreateAssemblyCostTypeInput = z.infer<typeof CreateAssemblyCostTypeSchema>;
/** Activate and deactivate go through `isActive` here (SPEC section 8: through update). */
export declare const UpdateAssemblyCostTypeSchema: z.ZodObject<{
    name: z.ZodOptional<z.ZodString>;
    kind: z.ZodOptional<z.ZodEnum<{
        LABOR: "LABOR";
        MACHINE: "MACHINE";
        OVERHEAD: "OVERHEAD";
        SERVICE: "SERVICE";
        OTHER: "OTHER";
    }>>;
    defaultRateMinor: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    unitLabel: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    notes: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    isActive: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export type UpdateAssemblyCostTypeInput = z.infer<typeof UpdateAssemblyCostTypeSchema>;
export declare const AssemblyCostTypeListQuerySchema: z.ZodObject<{
    includeInactive: z.ZodOptional<z.ZodPipe<z.ZodEnum<{
        true: "true";
        false: "false";
    }>, z.ZodTransform<boolean, "true" | "false">>>;
    kind: z.ZodOptional<z.ZodEnum<{
        LABOR: "LABOR";
        MACHINE: "MACHINE";
        OVERHEAD: "OVERHEAD";
        SERVICE: "SERVICE";
        OTHER: "OTHER";
    }>>;
    search: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type AssemblyCostTypeListQuery = z.infer<typeof AssemblyCostTypeListQuerySchema>;
export declare const AssemblyCostTypeListResponseSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        name: z.ZodString;
        kind: z.ZodEnum<{
            LABOR: "LABOR";
            MACHINE: "MACHINE";
            OVERHEAD: "OVERHEAD";
            SERVICE: "SERVICE";
            OTHER: "OTHER";
        }>;
        defaultRateMinor: z.ZodNullable<z.ZodString>;
        unitLabel: z.ZodNullable<z.ZodString>;
        isActive: z.ZodBoolean;
        isDefault: z.ZodBoolean;
        notes: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        updatedAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type AssemblyCostTypeListResponse = z.infer<typeof AssemblyCostTypeListResponseSchema>;
//# sourceMappingURL=schemas.d.ts.map