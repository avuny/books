import { z } from "@avuny/zod"

/**
 * Organizations screens (A4-01, PA-R13, PA-R14). Account-level metadata and counts only: never
 * the customer's business data, never a secret.
 */

export const PlatformOrganizationErrorCode = {
  ORGANIZATION_NOT_FOUND: "ORGANIZATION_NOT_FOUND",
  INVALID_CURSOR: "INVALID_CURSOR",
  PLAN_NOT_FOUND: "PLAN_NOT_FOUND",
  PLAN_NOT_PUBLISHED: "PLAN_NOT_PUBLISHED",
  ALREADY_ON_PLAN: "ALREADY_ON_PLAN",
  NO_TRIAL: "NO_TRIAL",
  ENTITLEMENT_KEY_UNKNOWN: "ENTITLEMENT_KEY_UNKNOWN",
  OVERRIDE_NOT_FOUND: "OVERRIDE_NOT_FOUND",
  REASON_INVALID: "REASON_INVALID",
  TRANSITION_FAILED: "TRANSITION_FAILED",
  DAYS_INVALID: "DAYS_INVALID",
  OVERRIDE_REASON_INVALID: "OVERRIDE_REASON_INVALID",
  OVERRIDE_VALUE_INVALID: "OVERRIDE_VALUE_INVALID",
  OVERRIDE_EXPIRED: "OVERRIDE_EXPIRED",
  ALREADY_SUBSCRIBED: "ALREADY_SUBSCRIBED",
  ORGANIZATION_SUSPENDED: "ORGANIZATION_SUSPENDED",
  ORGANIZATION_NOT_SUSPENDED: "ORGANIZATION_NOT_SUSPENDED",
  ORGANIZATION_CLOSED: "ORGANIZATION_CLOSED",
} as const
export type PlatformOrganizationErrorCode =
  (typeof PlatformOrganizationErrorCode)[keyof typeof PlatformOrganizationErrorCode]

export const PlatformOrganizationListQuerySchema = z.object({
  search: z.string().trim().max(100).optional(),
  status: z.enum(["active", "suspended", "closed"]).optional(),
  country: z.string().length(2).optional(),
  limit: z.coerce.number().int().min(1).max(100).default(25),
  cursor: z.string().max(200).optional(),
})
export type PlatformOrganizationListQuery = z.infer<
  typeof PlatformOrganizationListQuerySchema
>

export const PlatformOrganizationListItemSchema = z.object({
  id: z.string().uuid(),
  code: z.string(),
  name: z.string(),
  status: z.string(),
  countryCode: z.string().nullable(),
  createdAt: z.string(),
  ownerEmail: z.string().nullable(),
  memberCount: z.number().int(),
  planName: z.string().nullable(),
  subscriptionStatus: z.string().nullable(),
  accessState: z.string().nullable(),
})
export type PlatformOrganizationListItem = z.infer<
  typeof PlatformOrganizationListItemSchema
>

export const PlatformOrganizationListSchema = z.object({
  items: z.array(PlatformOrganizationListItemSchema),
  /** Pass back as `cursor` for the next page; null on the last page. */
  nextCursor: z.string().nullable(),
})
export type PlatformOrganizationList = z.infer<
  typeof PlatformOrganizationListSchema
>

/**
 * One point on the subscription timeline (A4-01b). Derived from the subscription rows' own
 * timestamps and the platform audit actions on the organization, never stored as its own table.
 */
export const PlatformOrganizationTimelineEntrySchema = z.object({
  /** When it happened, ISO. Only moments that have already passed appear. */
  at: z.string(),
  /**
   * `subscription_created`, `trial_used`, `trial_ended`, `period_started`, `past_due`, `canceled`,
   * or the platform audit action (`org_plan_assigned`, `org_trial_extended`, ...).
   */
  event: z.string(),
  /** Short factual detail: the plan code, the override key, the days added, the admin's reason. */
  detail: z.string().nullable(),
})
export type PlatformOrganizationTimelineEntry = z.infer<
  typeof PlatformOrganizationTimelineEntrySchema
>

export const PlatformOrganizationDetailSchema =
  PlatformOrganizationListItemSchema.extend({
    defaultCurrency: z.string(),
    timezone: z.string(),
    trialUsedAt: z.string().nullable(),
    limitsGraceUntil: z.string().nullable(),
    members: z.object({
      owner: z.number().int(),
      managed: z.number().int(),
      portal: z.number().int(),
      inactive: z.number().int(),
    }),
    subscription: z
      .object({
        id: z.string().uuid(),
        status: z.string(),
        planCode: z.string(),
        planVersion: z.number().int().nullable(),
        pendingPlanVersion: z.number().int().nullable(),
        trialEndsAt: z.string().nullable(),
        currentPeriodStart: z.string().nullable(),
        currentPeriodEnd: z.string().nullable(),
        cancelAtPeriodEnd: z.boolean(),
      })
      .nullable(),
    /** Owner switches. A module with no row follows the catalog default. */
    modules: z.array(z.object({ key: z.string(), enabled: z.boolean() })),
    overrides: z.array(
      z.object({
        key: z.string(),
        value: z.union([z.boolean(), z.string(), z.number()]),
        reason: z.string(),
        expiresAt: z.string().nullable(),
      })
    ),
    /**
     * Resolved limits from the entitlement snapshot (limit.* keys), each with its counter where one
     * exists: `used` is null for a key that is only a cap (no running total), and `usedPeriod` names
     * the month for monthly counters so the screen can say "this month".
     */
    limits: z.array(
      z.object({
        key: z.string(),
        value: z.unknown(),
        used: z.number().int().nonnegative().nullable(),
        usedPeriod: z.string().nullable(),
      })
    ),
    /**
     * Subscription history, newest first: the subscription rows' timestamps plus the platform audit
     * actions on this organization. Capped at 50 entries; a future period end is not on it yet.
     */
    timeline: z.array(PlatformOrganizationTimelineEntrySchema),
    entitlementsVersion: z.number().int().nullable(),
    /**
     * The app type this organisation carries (#1772). Null is "not classified
     * yet". The type constrains which business application it may be given;
     * it grants nothing.
     */
    appTypeId: z.string().uuid().nullable(),
  })
export type PlatformOrganizationDetail = z.infer<
  typeof PlatformOrganizationDetailSchema
>

export const PlatformOrganizationParamsSchema = z.object({
  orgId: z.string().uuid(),
})

/** Back office actions on one organization (A4-02, S5-03). Every action needs a reason and is audited. */
const ReasonSchema = z.string().trim().min(1).max(500)

export const PlatformAssignPlanSchema = z.object({
  planId: z.string().uuid(),
  reason: ReasonSchema,
})
export type PlatformAssignPlan = z.infer<typeof PlatformAssignPlanSchema>

export const PlatformExtendTrialSchema = z.object({
  days: z.number().int().min(1).max(90),
  reason: ReasonSchema,
})
export type PlatformExtendTrial = z.infer<typeof PlatformExtendTrialSchema>

export const PlatformSetOverrideSchema = z.object({
  key: z.string().min(3).max(100),
  value: z.union([z.boolean(), z.string().max(100), z.number().int()]),
  reason: ReasonSchema,
  expiresAt: z.string().datetime().nullable().optional(),
})
export type PlatformSetOverride = z.infer<typeof PlatformSetOverrideSchema>

export const PlatformRemoveOverrideSchema = z.object({
  key: z.string().min(3).max(100),
  reason: ReasonSchema,
})
export type PlatformRemoveOverride = z.infer<
  typeof PlatformRemoveOverrideSchema
>

/**
 * Suspend or unsuspend one organization (A4-02a, `suspend:platform-organization`). Suspension is a
 * platform admin action for fraud or abuse and never a money problem (SPEC 3.3); it needs a reason
 * like every other back office action and is audited.
 */
export const PlatformOrganizationStatusChangeSchema = z.object({
  reason: ReasonSchema,
})
export type PlatformOrganizationStatusChange = z.infer<
  typeof PlatformOrganizationStatusChangeSchema
>
