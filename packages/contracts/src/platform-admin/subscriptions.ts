import { z } from "@avuny/zod"
import { SUBSCRIPTION_STATUSES } from "../entitlement/constants.js"

/** Subscriptions screen (A4-04). Money-related state is read here; actions go through the lifecycle machine. */

export const PlatformSubscriptionErrorCode = {
  SUBSCRIPTION_NOT_FOUND: "SUBSCRIPTION_NOT_FOUND",
  SUBSCRIPTION_NOT_LIVE: "SUBSCRIPTION_NOT_LIVE",
  NOTHING_TO_RESUME: "NOTHING_TO_RESUME",
  PLAN_NOT_FOUND: "PLAN_NOT_FOUND",
  PLAN_NOT_PUBLISHED: "PLAN_NOT_PUBLISHED",
  ALREADY_ON_PLAN: "ALREADY_ON_PLAN",
  INVALID_TRANSITION: "INVALID_TRANSITION",
} as const
export type PlatformSubscriptionErrorCode =
  (typeof PlatformSubscriptionErrorCode)[keyof typeof PlatformSubscriptionErrorCode]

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
})
export type PlatformSubscription = z.infer<typeof PlatformSubscriptionSchema>

export const PlatformSubscriptionListQuerySchema = z.object({
  status: z.enum(SUBSCRIPTION_STATUSES).optional(),
  q: z.string().trim().max(100).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(50),
})
export type PlatformSubscriptionListQuery = z.infer<
  typeof PlatformSubscriptionListQuerySchema
>

export const PlatformSubscriptionListSchema = z.object({
  items: z.array(PlatformSubscriptionSchema),
})
export type PlatformSubscriptionList = z.infer<
  typeof PlatformSubscriptionListSchema
>

/**
 * The screen's filters without paging (A7-01c). Gated on `read:platform-subscription`, the same key
 * the list uses: the registry has no separate export action for subscriptions, and taking a copy of
 * a list you may already read is the same decision as reading it.
 */
export const PlatformSubscriptionExportQuerySchema =
  PlatformSubscriptionListQuerySchema.omit({ limit: true })
export type PlatformSubscriptionExportQuery = z.infer<
  typeof PlatformSubscriptionExportQuerySchema
>

/** CSV of the subscription list (A7-01c). */
export const PlatformSubscriptionExportSchema = z.object({
  fileName: z.string(),
  contentType: z.string(),
  rowCount: z.number().int(),
  content: z.string(),
})
export type PlatformSubscriptionExport = z.infer<
  typeof PlatformSubscriptionExportSchema
>

export const PlatformSubscriptionParamsSchema = z.object({
  subscriptionId: z.string().uuid(),
})

const Reason = z.string().trim().min(3).max(500)

export const PlatformCancelSubscriptionSchema = z.object({
  /** True ends access now. Default false: the subscription ends at the period end. */
  immediately: z.boolean().default(false),
  reason: Reason,
})
export type PlatformCancelSubscription = z.infer<
  typeof PlatformCancelSubscriptionSchema
>

export const PlatformResumeSubscriptionSchema = z.object({ reason: Reason })
export type PlatformResumeSubscription = z.infer<
  typeof PlatformResumeSubscriptionSchema
>

export const PlatformChangeSubscriptionSchema = z.object({
  planId: z.string().uuid(),
  reason: Reason,
})
export type PlatformChangeSubscription = z.infer<
  typeof PlatformChangeSubscriptionSchema
>
