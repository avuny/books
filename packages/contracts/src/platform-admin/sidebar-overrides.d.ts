import { z } from "@avuny/zod";
/** Sidebar override editor (A3-02). The override shape itself lives with the resolver. */
export declare const PlatformSidebarOverrideErrorCode: {
    /** The key is not in the registry. Only registry keys can carry an override. */
    readonly UNKNOWN_KEY: "UNKNOWN_KEY";
    readonly OVERRIDE_NOT_FOUND: "OVERRIDE_NOT_FOUND";
};
export type PlatformSidebarOverrideErrorCode = (typeof PlatformSidebarOverrideErrorCode)[keyof typeof PlatformSidebarOverrideErrorCode];
export declare const PlatformSidebarOverrideItemSchema: z.ZodObject<{
    kind: z.ZodEnum<{
        heading: "heading";
        option: "option";
    }>;
    name: z.ZodString;
    labelEn: z.ZodNullable<z.ZodString>;
    labelAr: z.ZodNullable<z.ZodString>;
    icon: z.ZodNullable<z.ZodString>;
    sortOrder: z.ZodNullable<z.ZodNumber>;
    hidden: z.ZodNullable<z.ZodBoolean>;
    stale: z.ZodBoolean;
    updatedAt: z.ZodString;
    updatedBy: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type PlatformSidebarOverrideItem = z.infer<typeof PlatformSidebarOverrideItemSchema>;
export declare const PlatformSidebarOverridesSchema: z.ZodObject<{
    overrides: z.ZodArray<z.ZodObject<{
        kind: z.ZodEnum<{
            heading: "heading";
            option: "option";
        }>;
        name: z.ZodString;
        labelEn: z.ZodNullable<z.ZodString>;
        labelAr: z.ZodNullable<z.ZodString>;
        icon: z.ZodNullable<z.ZodString>;
        sortOrder: z.ZodNullable<z.ZodNumber>;
        hidden: z.ZodNullable<z.ZodBoolean>;
        stale: z.ZodBoolean;
        updatedAt: z.ZodString;
        updatedBy: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PlatformSidebarOverrides = z.infer<typeof PlatformSidebarOverridesSchema>;
export declare const PlatformSidebarOverrideParamsSchema: z.ZodObject<{
    kind: z.ZodEnum<{
        heading: "heading";
        option: "option";
    }>;
    name: z.ZodString;
}, z.core.$strip>;
//# sourceMappingURL=sidebar-overrides.d.ts.map