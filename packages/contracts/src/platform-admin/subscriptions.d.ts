import { z } from "@avuny/zod";
/** Subscriptions screen (A4-04). Money-related state is read here; actions go through the lifecycle machine. */
export declare const PlatformSubscriptionErrorCode: {
    readonly SUBSCRIPTION_NOT_FOUND: "SUBSCRIPTION_NOT_FOUND";
    readonly SUBSCRIPTION_NOT_LIVE: "SUBSCRIPTION_NOT_LIVE";
    readonly NOTHING_TO_RESUME: "NOTHING_TO_RESUME";
    readonly PLAN_NOT_FOUND: "PLAN_NOT_FOUND";
    readonly PLAN_NOT_PUBLISHED: "PLAN_NOT_PUBLISHED";
    readonly ALREADY_ON_PLAN: "ALREADY_ON_PLAN";
    readonly INVALID_TRANSITION: "INVALID_TRANSITION";
};
export type PlatformSubscriptionErrorCode = (typeof PlatformSubscriptionErrorCode)[keyof typeof PlatformSubscriptionErrorCode];
export declare const PlatformSubscriptionSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    orgName: z.ZodString;
    orgCode: z.ZodString;
    planId: z.ZodString;
    planCode: z.ZodString;
    planName: z.ZodString;
    status: z.ZodEnum<{
        created: "created";
        active: "active";
        trialing: "trialing";
        past_due: "past_due";
        canceling: "canceling";
        canceled: "canceled";
        expired: "expired";
    }>;
    provider: z.ZodNullable<z.ZodString>;
    trialEndsAt: z.ZodNullable<z.ZodString>;
    currentPeriodEnd: z.ZodNullable<z.ZodString>;
    cancelAtPeriodEnd: z.ZodBoolean;
    canceledAt: z.ZodNullable<z.ZodString>;
    pastDueSince: z.ZodNullable<z.ZodString>;
    createdAt: z.ZodString;
}, z.core.$strip>;
export type PlatformSubscription = z.infer<typeof PlatformSubscriptionSchema>;
export declare const PlatformSubscriptionListQuerySchema: z.ZodObject<{
    status: z.ZodOptional<z.ZodEnum<{
        created: "created";
        active: "active";
        trialing: "trialing";
        past_due: "past_due";
        canceling: "canceling";
        canceled: "canceled";
        expired: "expired";
    }>>;
    q: z.ZodOptional<z.ZodString>;
    limit: z.ZodDefault<z.ZodCoercedNumber<unknown>>;
}, z.core.$strip>;
export type PlatformSubscriptionListQuery = z.infer<typeof PlatformSubscriptionListQuerySchema>;
export declare const PlatformSubscriptionListSchema: z.ZodObject<{
    items: z.ZodArray<z.ZodObject<{
        id: z.ZodString;
        orgId: z.ZodString;
        orgName: z.ZodString;
        orgCode: z.ZodString;
        planId: z.ZodString;
        planCode: z.ZodString;
        planName: z.ZodString;
        status: z.ZodEnum<{
            created: "created";
            active: "active";
            trialing: "trialing";
            past_due: "past_due";
            canceling: "canceling";
            canceled: "canceled";
            expired: "expired";
        }>;
        provider: z.ZodNullable<z.ZodString>;
        trialEndsAt: z.ZodNullable<z.ZodString>;
        currentPeriodEnd: z.ZodNullable<z.ZodString>;
        cancelAtPeriodEnd: z.ZodBoolean;
        canceledAt: z.ZodNullable<z.ZodString>;
        pastDueSince: z.ZodNullable<z.ZodString>;
        createdAt: z.ZodString;
    }, z.core.$strip>>;
}, z.core.$strip>;
export type PlatformSubscriptionList = z.infer<typeof PlatformSubscriptionListSchema>;
export declare const PlatformSubscriptionParamsSchema: z.ZodObject<{
    subscriptionId: z.ZodString;
}, z.core.$strip>;
export declare const PlatformCancelSubscriptionSchema: z.ZodObject<{
    immediately: z.ZodDefault<z.ZodBoolean>;
    reason: z.ZodString;
}, z.core.$strip>;
export type PlatformCancelSubscription = z.infer<typeof PlatformCancelSubscriptionSchema>;
export declare const PlatformResumeSubscriptionSchema: z.ZodObject<{
    reason: z.ZodString;
}, z.core.$strip>;
export type PlatformResumeSubscription = z.infer<typeof PlatformResumeSubscriptionSchema>;
export declare const PlatformChangeSubscriptionSchema: z.ZodObject<{
    planId: z.ZodString;
    reason: z.ZodString;
}, z.core.$strip>;
export type PlatformChangeSubscription = z.infer<typeof PlatformChangeSubscriptionSchema>;
//# sourceMappingURL=subscriptions.d.ts.map