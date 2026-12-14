import { sql } from "drizzle-orm"
import {
  boolean,
  check,
  jsonb,
  pgTable,
  text,
  uniqueIndex,
  uuid,
} from "drizzle-orm/pg-core"
import type { LocalizedText } from "@avuny/contracts/platform-admin"
import { pk, timestamps } from "../_helpers.js"
import { planVersions } from "../billing/plans.js"

/**
 * PLAN_MARKETING: the marketing side of a plan version (landing spec 3.2). Prices, entitlements and
 * names stay in the billing tables; this row adds only what the pricing section says about a plan
 * that is not a price: tagline, badge, highlight, CTA label and target, and which catalog keys to
 * feature as bullets.
 *
 * One row per plan version, not per plan: marketing text follows a version the same way a
 * subscription does, so a published plan change cannot silently retitle an older published site
 * snapshot. `bullets` holds ordered catalog keys, never copied display names, so a rename in the
 * catalog propagates (LR7).
 */
export const planMarketing = pgTable(
  "plan_marketing",
  {
    id: pk(),
    planVersionId: uuid("plan_version_id")
      .notNull()
      .references(() => planVersions.id, { onDelete: "cascade" }),
    tagline: jsonb("tagline").$type<LocalizedText>(),
    badge: jsonb("badge").$type<LocalizedText>(),
    isHighlighted: boolean("is_highlighted").notNull().default(false),
    ctaLabel: jsonb("cta_label").$type<LocalizedText>(),
    /** Internal path or https URL. Validated at publish (LR3). */
    ctaTarget: text("cta_target"),
    /** Ordered catalog module/feature keys to feature as bullets on the plan card. */
    bullets: jsonb("bullets").$type<string[]>().notNull().default(sql`'[]'::jsonb`),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("plan_marketing_plan_version_uidx").on(t.planVersionId),
    check(
      "plan_marketing_cta_target_chk",
      sql`${t.ctaTarget} is null or length(${t.ctaTarget}) > 0`
    ),
    check(
      "plan_marketing_bullets_is_array_chk",
      sql`jsonb_typeof(${t.bullets}) = 'array'`
    ),
    check(
      "plan_marketing_bullets_size_chk",
      sql`jsonb_array_length(${t.bullets}) <= 12`
    ),
  ]
)
