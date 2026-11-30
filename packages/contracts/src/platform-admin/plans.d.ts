import { z } from "@avuny/zod";
/**
 * Plan configurator contracts (A2-02/A2-03, PLATFORM-ADMIN-SPEC 4). A plan is edited as a draft
 * version and published; the catalog says which keys a plan can carry (PA-R8).
 */
export declare const PlatformPlanErrorCode: {
    readonly PLAN_NOT_FOUND: "PLAN_NOT_FOUND";
    readonly DRAFT_EXISTS: "DRAFT_EXISTS";
    readonly NO_DRAFT: "NO_DRAFT";
    readonly VERSION_NOT_FOUND: "VERSION_NOT_FOUND";
    /** The draft fails PA-R8 to PA-R10; the validate route lists the problems. */
    readonly PLAN_INVALID: "PLAN_INVALID";
};
export type PlatformPlanErrorCode = (typeof PlatformPlanErrorCode)[keyof typeof PlatformPlanErrorCode];
export declare const PlatformEntitlementValueSchema: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
export declare const PlatformPlanEntrySchema: z.ZodObject<{
    key: z.ZodString;
    value: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
}, z.core.$strip>;
export type PlatformPlanEntry = z.infer<typeof PlatformPlanEntrySchema>;
export declare const PlatformPlanListItemSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    tier: z.ZodNumber;
    isPublic: z.ZodBoolean;
    isPurchasable: z.ZodBoolean;
    publishedVersion: z.ZodNullable<z.ZodNumber>;
    hasDraft: z.ZodBoolean;
}, z.core.$strip>;
export type PlatformPlanListItem = z.infer<typeof PlatformPlanListItemSchema>;
export declare const PlatformPlanVersionSchema: z.ZodObject<{
    version: z.ZodNumber;
    status: z.ZodString;
    reason: z.ZodNullable<z.ZodString>;
    publishedAt: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export declare const PlatformPlanDetailSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    tier: z.ZodNumber;
    isPublic: z.ZodBoolean;
    isPurchasable: z.ZodBoolean;
    publishedVersion: z.ZodNullable<z.ZodNumber>;
    hasDraft: z.ZodBoolean;
    versions: z.ZodArray<z.ZodObject<{
        version: z.ZodNumber;
        status: z.ZodString;
        reason: z.ZodNullable<z.ZodString>;
        publishedAt: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    published: z.ZodNullable<z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        value: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
    }, z.core.$strip>>>;
    draft: z.ZodNullable<z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        value: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
    }, z.core.$strip>>>;
}, z.core.$strip>;
export type PlatformPlanDetail = z.infer<typeof PlatformPlanDetailSchema>;
export declare const PlatformCatalogSchema: z.ZodObject<{
    modules: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        label: z.ZodString;
        description: z.ZodString;
        defaultOn: z.ZodBoolean;
        isActive: z.ZodBoolean;
    }, z.core.$strip>>;
    features: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        label: z.ZodString;
        description: z.ZodString;
        valueType: z.ZodString;
        enumValues: z.ZodArray<z.ZodString>;
        isActive: z.ZodBoolean;
    }, z.core.$strip>>;
    limits: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        label: z.ZodString;
        description: z.ZodString;
        unit: z.ZodString;
        isActive: z.ZodBoolean;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PlatformCatalog = z.infer<typeof PlatformCatalogSchema>;
/** Sets and removes entries on the draft; opens the draft first when there is none. */
export declare const PlatformUpdateDraftSchema: z.ZodObject<{
    set: z.ZodDefault<z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        value: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
    }, z.core.$strip>>>;
    remove: z.ZodDefault<z.ZodArray<z.ZodString>>;
}, z.core.$strip>;
export type PlatformUpdateDraftInput = z.infer<typeof PlatformUpdateDraftSchema>;
export declare const PlatformPlanIssueSchema: z.ZodObject<{
    code: z.ZodString;
    key: z.ZodOptional<z.ZodString>;
    message: z.ZodString;
}, z.core.$strip>;
export declare const PlatformPlanValidationSchema: z.ZodObject<{
    issues: z.ZodArray<z.ZodObject<{
        code: z.ZodString;
        key: z.ZodOptional<z.ZodString>;
        message: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export declare const PlatformPublishPlanSchema: z.ZodObject<{
    reason: z.ZodOptional<z.ZodString>;
    applyNow: z.ZodOptional<z.ZodBoolean>;
}, z.core.$strip>;
export declare const PlatformRollbackPlanSchema: z.ZodObject<{
    version: z.ZodNumber;
    reason: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export declare const PlatformPublishedVersionSchema: z.ZodObject<{
    version: z.ZodNumber;
    movedNow: z.ZodNumber;
    waitingForRenewal: z.ZodNumber;
}, z.core.$strip>;
export declare const PlatformPlanImpactSchema: z.ZodObject<{
    subscribers: z.ZodNumber;
    gainOnly: z.ZodNumber;
    losing: z.ZodNumber;
    unchanged: z.ZodNumber;
    changes: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        kind: z.ZodEnum<{
            gain: "gain";
            loss: "loss";
        }>;
        before: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
        after: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PlatformPlanImpact = z.infer<typeof PlatformPlanImpactSchema>;
/** The public pricing table as customers would see it (A2-05): published versions of public plans. */
export declare const PlatformPricingPreviewSchema: z.ZodObject<{
    rows: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        label: z.ZodString;
        group: z.ZodEnum<{
            limit: "limit";
            module: "module";
            feature: "feature";
        }>;
        valueType: z.ZodString;
        unit: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    plans: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        tier: z.ZodNumber;
        trialDays: z.ZodNumber;
        isPurchasable: z.ZodBoolean;
        version: z.ZodNumber;
        prices: z.ZodArray<z.ZodObject<{
            currency: z.ZodString;
            interval: z.ZodString;
            amountMinor: z.ZodNumber;
        }, z.core.$strip>>;
        entries: z.ZodArray<z.ZodObject<{
            key: z.ZodString;
            value: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PlatformPricingPreview = z.infer<typeof PlatformPricingPreviewSchema>;
export declare const PlatformRegistryViewSchema: z.ZodObject<{
    groups: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        icon: z.ZodString;
        label: z.ZodObject<{
            en: z.ZodString;
            ar: z.ZodString;
        }, z.core.$strip>;
    }, z.core.$strip>>;
    modules: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        product: z.ZodString;
        scopable: z.ZodBoolean;
        sidebar: z.ZodNullable<z.ZodObject<{
            group: z.ZodString;
            label: z.ZodObject<{
                en: z.ZodString;
                ar: z.ZodString;
            }, z.core.$strip>;
            icon: z.ZodString;
            path: z.ZodString;
        }, z.core.$strip>>;
        actions: z.ZodArray<z.ZodObject<{
            key: z.ZodString;
            grantable: z.ZodBoolean;
            event: z.ZodNullable<z.ZodString>;
        }, z.core.$strip>>;
    }, z.core.$strip>>;
    platformModules: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        actions: z.ZodArray<z.ZodString>;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PlatformRegistryView = z.infer<typeof PlatformRegistryViewSchema>;
//# sourceMappingURL=plans.d.ts.map