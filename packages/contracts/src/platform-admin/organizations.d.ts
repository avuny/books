import { z } from "@avuny/zod";
/**
 * Organizations screens (A4-01, PA-R13, PA-R14). Account-level metadata and counts only: never
 * the customer's business data, never a secret.
 */
export declare const PlatformOrganizationErrorCode: {
    readonly ORGANIZATION_NOT_FOUND: "ORGANIZATION_NOT_FOUND";
    readonly INVALID_CURSOR: "INVALID_CURSOR";
    readonly PLAN_NOT_FOUND: "PLAN_NOT_FOUND";
    readonly PLAN_NOT_PUBLISHED: "PLAN_NOT_PUBLISHED";
    readonly ALREADY_ON_PLAN: "ALREADY_ON_PLAN";
    readonly NO_TRIAL: "NO_TRIAL";
    readonly ENTITLEMENT_KEY_UNKNOWN: "ENTITLEMENT_KEY_UNKNOWN";
    readonly OVERRIDE_NOT_FOUND: "OVERRIDE_NOT_FOUND";
};
export type PlatformOrganizationErrorCode = (typeof PlatformOrganizationErrorCode)[keyof typeof PlatformOrganizationErrorCode];
export declare const PlatformOrganizationListQuerySchema: z.ZodObject<{
    search: z.ZodOptional<z.ZodString>;
    status: z.ZodOptional<z.ZodEnum<{
        closed: "closed";
        active: "active";
        suspended: "suspended";
    }>>;
    country: z.ZodOptional<z.ZodString>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
    cursor: z.ZodOptional<z.ZodString>;
}, z.core.$strip>;
export type PlatformOrganizationListQuery = z.infer<typeof PlatformOrganizationListQuerySchema>;
export declare const PlatformOrganizationListItemSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    status: z.ZodString;
    countryCode: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    ownerEmail: z.ZodNullable<z.ZodString>;
    memberCount: z.ZodNumber;
    planName: z.ZodNullable<z.ZodString>;
    subscriptionStatus: z.ZodNullable<z.ZodString>;
    accessState: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type PlatformOrganizationListItem = z.infer<typeof PlatformOrganizationListItemSchema>;
export declare const PlatformOrganizationListSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        code: z.ZodString;
        name: z.ZodString;
        status: z.ZodString;
        countryCode: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
        ownerEmail: z.ZodNullable<z.ZodString>;
        memberCount: z.ZodNumber;
        planName: z.ZodNullable<z.ZodString>;
        subscriptionStatus: z.ZodNullable<z.ZodString>;
        accessState: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    nextCursor: z.ZodNullable<z.ZodString>;
}, z.core.$strip>;
export type PlatformOrganizationList = z.infer<typeof PlatformOrganizationListSchema>;
export declare const PlatformOrganizationDetailSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    status: z.ZodString;
    countryCode: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
    ownerEmail: z.ZodNullable<z.ZodString>;
    memberCount: z.ZodNumber;
    planName: z.ZodNullable<z.ZodString>;
    subscriptionStatus: z.ZodNullable<z.ZodString>;
    accessState: z.ZodNullable<z.ZodString>;
    defaultCurrency: z.ZodString;
    timezone: z.ZodString;
    trialUsedAt: z.ZodNullable<z.ZodString>;
    limitsGraceUntil: z.ZodNullable<z.ZodString>;
    members: z.ZodObject<{
        owner: z.ZodNumber;
        managed: z.ZodNumber;
        portal: z.ZodNumber;
        inactive: z.ZodNumber;
    }, z.core.$strip>;
    subscription: z.ZodNullable<z.ZodObject<{
        id: z.ZodString;
        status: z.ZodString;
        planCode: z.ZodString;
        planVersion: z.ZodNullable<z.ZodNumber>;
        pendingPlanVersion: z.ZodNullable<z.ZodNumber>;
        trialEndsAt: z.ZodNullable<z.ZodString>;
        currentPeriodStart: z.ZodNullable<z.ZodString>;
        currentPeriodEnd: z.ZodNullable<z.ZodString>;
        cancelAtPeriodEnd: z.ZodBoolean;
    }, z.core.$strip>>;
    modules: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        enabled: z.ZodBoolean;
    }, z.core.$strip>>;
    overrides: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        value: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
        reason: z.ZodString;
        expiresAt: z.ZodNullable<z.ZodString>;
    }, z.core.$strip>>;
    limits: z.ZodArray<z.ZodObject<{
        key: z.ZodString;
        value: z.ZodUnknown;
    }, z.core.$strip>>;
    entitlementsVersion: z.ZodNullable<z.ZodNumber>;
}, z.core.$strip>;
export type PlatformOrganizationDetail = z.infer<typeof PlatformOrganizationDetailSchema>;
export declare const PlatformOrganizationParamsSchema: z.ZodObject<{
    orgId: z.ZodString;
}, z.core.$strip>;
export declare const PlatformAssignPlanSchema: z.ZodObject<{
    planId: z.ZodString;
    reason: z.ZodString;
}, z.core.$strip>;
export type PlatformAssignPlan = z.infer<typeof PlatformAssignPlanSchema>;
export declare const PlatformExtendTrialSchema: z.ZodObject<{
    days: z.ZodNumber;
    reason: z.ZodString;
}, z.core.$strip>;
export type PlatformExtendTrial = z.infer<typeof PlatformExtendTrialSchema>;
export declare const PlatformSetOverrideSchema: z.ZodObject<{
    key: z.ZodString;
    value: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
    reason: z.ZodString;
    expiresAt: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type PlatformSetOverride = z.infer<typeof PlatformSetOverrideSchema>;
export declare const PlatformRemoveOverrideSchema: z.ZodObject<{
    key: z.ZodString;
    reason: z.ZodString;
}, z.core.$strip>;
export type PlatformRemoveOverride = z.infer<typeof PlatformRemoveOverrideSchema>;
//# sourceMappingURL=organizations.d.ts.map