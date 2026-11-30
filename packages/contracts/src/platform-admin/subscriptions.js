import { z } from "@avuny/zod";
import { SUBSCRIPTION_STATUSES } from "../entitlement/constants.js";
/** Subscriptions screen (A4-04). Money-related state is read here; actions go through the lifecycle machine. */
export const PlatformSubscriptionErrorCode = {
    SUBSCRIPTION_NOT_FOUND: "SUBSCRIPTION_NOT_FOUND",
    SUBSCRIPTION_NOT_LIVE: "SUBSCRIPTION_NOT_LIVE",
    NOTHING_TO_RESUME: "NOTHING_TO_RESUME",
    PLAN_NOT_FOUND: "PLAN_NOT_FOUND",
    PLAN_NOT_PUBLISHED: "PLAN_NOT_PUBLISHED",
    ALREADY_ON_PLAN: "ALREADY_ON_PLAN",
    INVALID_TRANSITION: "INVALID_TRANSITION",
};
export const PlatformSubscriptionSchema = z.object({
    id: z.string().uuid(),
    orgId: z.string().uuid(),
    orgName: z.string(),
    orgCode: z.string(),
    planId: z.string().uuid(),
    planCode: z.string(),
    planName: z.string(),
    status: z.enum(SUBSCRIPTION_STATUSES),
    provider: z.string().nullable(),
    trialEndsAt: z.string().nullable(),
    currentPeriodEnd: z.string().nullable(),
    cancelAtPeriodEnd: z.boolean(),
    canceledAt: z.string().nullable(),
    pastDueSince: z.string().nullable(),
    createdAt: z.string(),
});
export const PlatformSubscriptionListQuerySchema = z.object({
    status: z.enum(SUBSCRIPTION_STATUSES).optional(),
    q: z.string().trim().max(100).optional(),
    limit: z.coerce.number().int().min(1).max(100).default(50),
});
export const PlatformSubscriptionListSchema = z.object({
    items: z.array(PlatformSubscriptionSchema),
});
export const PlatformSubscriptionParamsSchema = z.object({
    subscriptionId: z.string().uuid(),
});
const Reason = z.string().trim().min(3).max(500);
export const PlatformCancelSubscriptionSchema = z.object({
    /** True ends access now. Default false: the subscription ends at the period end. */
    immediately: z.boolean().default(false),
    reason: Reason,
});
export const PlatformResumeSubscriptionSchema = z.object({ reason: Reason });
export const PlatformChangeSubscriptionSchema = z.object({
    planId: z.string().uuid(),
    reason: Reason,
});
