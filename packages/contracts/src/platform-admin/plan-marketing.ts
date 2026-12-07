import { z } from "@avuny/zod"
import { LocalizedTextSchema } from "./site.js"
import { SiteHrefSchema } from "./site-blocks.js"

/**
 * The marketing side of a plan version (landing spec 3.2). Prices, plan names and entitlements stay
 * in the billing tables; this adds only what the pricing section says about a plan that is not a
 * price: its tagline, badge, whether the card is highlighted, the call to action, and the catalog
 * keys to feature as bullets.
 *
 * `bullets` holds catalog keys, never copied display names, so a rename in the catalog follows
 * through to the site instead of leaving a stale label behind (LR7).
 */
export const PLAN_MARKETING_BULLETS_MAX = 12

export const PlanMarketingSchema = z
  .object({
    tagline: LocalizedTextSchema,
    badge: LocalizedTextSchema,
    isHighlighted: z.boolean(),
    ctaLabel: LocalizedTextSchema,
    /** Internal path or https URL, validated by the same rules as every other landing target. */
    ctaTarget: SiteHrefSchema.nullable(),
    bullets: z
      .array(z.string().min(1).max(100))
      .max(PLAN_MARKETING_BULLETS_MAX),
  })
  .strict()

export type PlanMarketing = z.infer<typeof PlanMarketingSchema>

/** A blank but valid shape, so a plan with no marketing row yet opens on something editable. */
export const PLAN_MARKETING_DEFAULTS: PlanMarketing = {
  tagline: {},
  badge: {},
  isHighlighted: false,
  ctaLabel: {},
  ctaTarget: null,
  bullets: [],
}

export const PutPlanMarketingSchema = PlanMarketingSchema

export type PutPlanMarketing = z.infer<typeof PutPlanMarketingSchema>

/**
 * One plan's marketing, always read from and written to its draft version: a published version's
 * marketing text is fixed, because a published snapshot has to keep rendering what it published.
 */
export const PlanMarketingDtoSchema = z
  .object({
    planId: z.string().uuid(),
    planVersionId: z.string().uuid(),
    version: z.number().int(),
    marketing: PlanMarketingSchema,
    /** Null until the draft has a marketing row, which is a normal state, not an error. */
    updatedAt: z.string().nullable(),
  })
  .strict()

export type PlanMarketingDto = z.infer<typeof PlanMarketingDtoSchema>
