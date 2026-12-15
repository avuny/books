import { sql } from "drizzle-orm"
import {
  bigint,
  boolean,
  check,
  index,
  integer,
  jsonb,
  pgEnum,
  pgTable,
  text,
  uniqueIndex,
  uuid,
  char,
} from "drizzle-orm/pg-core"
import {
  ADDON_CODE_MAX_LENGTH,
  BILLING_INTERVALS,
  ENTITLEMENT_KINDS,
  PLAN_CODE_MAX_LENGTH,
  PLAN_CODE_PATTERN,
  PLAN_NAME_MAX_LENGTH,
  PROVIDER_PRICE_REF_MAX_LENGTH,
} from "@avuny/contracts/entitlement"
import { platformAdmins } from "../platform/admins.js"
import {
  isCurrency,
  lengthBetween,
  matchesRegex,
  pk,
  timestamps,
  timestamptz,
} from "../_helpers.js"

export const entitlementKindEnum = pgEnum("entitlement_kind", ENTITLEMENT_KINDS)
export const billingIntervalEnum = pgEnum("billing_interval", BILLING_INTERVALS)

/**
 * PLANS: global catalog of plans (saas-architecture SPEC 5). Not tenant-scoped.
 * `code` is stable and lowercase (`pro`, `max`, `legacy`); `legacy` is hidden and
 * not purchasable (R20). `free` is retired in place and is no longer a system plan code (#1096); its
 * row stays for the subscriptions and invoices that point at it. Plan versions arrive with the
 * admin configurator (A2).
 */
export const plans = pgTable(
  "plans",
  {
    id: pk(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    // Ordering of plans for upgrade/downgrade decisions: higher is bigger.
    tier: integer("tier").notNull().default(0),
    isPublic: boolean("is_public").notNull().default(true),
    isPurchasable: boolean("is_purchasable").notNull().default(true),
    trialDays: integer("trial_days").notNull().default(0),
    sort: integer("sort").notNull().default(0),
    metadata: jsonb("metadata")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("plans_code_uidx").on(t.code),
    check("plans_code_chk", matchesRegex(t.code, PLAN_CODE_PATTERN.source)),
    check("plans_code_len_chk", lengthBetween(t.code, 1, PLAN_CODE_MAX_LENGTH)),
    check(
      "plans_name_chk",
      sql`${lengthBetween(t.name, 1, PLAN_NAME_MAX_LENGTH)} and ${t.name} = btrim(${t.name})`
    ),
    check("plans_tier_chk", sql`${t.tier} >= 0`),
    check("plans_trial_days_chk", sql`${t.trialDays} >= 0`),
    // A hidden plan cannot be purchased (legacy, enterprise grants).
    check(
      "plans_public_purchasable_chk",
      sql`${t.isPurchasable} = false or ${t.isPublic} = true`
    ),
  ]
)

/**
 * PLAN_VERSIONS (PLATFORM-ADMIN-SPEC 4.2, Q20). A plan is edited as a draft version and published,
 * which supersedes the previous published version. Entitlements and prices hang off a version, and a
 * subscription points to the version it was sold, so the admin can always tell what a subscriber
 * was promised. At most one draft and one published version per plan.
 */
export const planVersions = pgTable(
  "plan_versions",
  {
    id: pk(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "cascade" }),
    version: integer("version").notNull(),
    status: text("status")
      .$type<PlanVersionStatus>()
      .notNull()
      .default("draft"),
    reason: text("reason"),
    publishedAt: timestamptz("published_at"),
    publishedBy: uuid("published_by").references(() => platformAdmins.id, {
      onDelete: "set null",
    }),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("plan_versions_plan_version_uidx").on(t.planId, t.version),
    uniqueIndex("plan_versions_one_published_uidx")
      .on(t.planId)
      .where(sql`${t.status} = 'published'`),
    uniqueIndex("plan_versions_one_draft_uidx")
      .on(t.planId)
      .where(sql`${t.status} = 'draft'`),
    check(
      "plan_versions_status_chk",
      sql`${t.status} in ('draft', 'published', 'superseded')`
    ),
    check("plan_versions_version_chk", sql`${t.version} >= 1`),
    check(
      "plan_versions_published_chk",
      sql`(${t.status} = 'draft') or ${t.publishedAt} is not null`
    ),
  ]
)

/**
 * PLAN_PRICES: one price per plan version, currency and interval. Minor units, no runtime exchange (R19).
 */
export const planPrices = pgTable(
  "plan_prices",
  {
    id: pk(),
    planVersionId: uuid("plan_version_id")
      .notNull()
      .references(() => planVersions.id, { onDelete: "cascade" }),
    currency: char("currency", { length: 3 }).notNull(),
    interval: billingIntervalEnum("interval").notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    providerPriceRef: text("provider_price_ref"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("plan_prices_version_currency_interval_uidx").on(
      t.planVersionId,
      t.currency,
      t.interval
    ),
    index("plan_prices_version_idx").on(t.planVersionId),
    check("plan_prices_currency_chk", isCurrency(t.currency)),
    check("plan_prices_amount_chk", sql`${t.amountMinor} >= 0`),
    check(
      "plan_prices_provider_ref_chk",
      sql`${t.providerPriceRef} is null or ${lengthBetween(t.providerPriceRef, 1, PROVIDER_PRICE_REF_MAX_LENGTH)}`
    ),
  ]
)

/**
 * PLAN_ENTITLEMENTS: what a plan version includes. `key` is a catalog key (`module.*`, `feature.*`,
 * `limit.*`) and the prefix must match `kind`. Unknown keys are rejected in the service (R6),
 * the database only checks the shape. `value` is a boolean, a string or an integer (-1 = unlimited).
 */
export const planEntitlements = pgTable(
  "plan_entitlements",
  {
    id: pk(),
    planVersionId: uuid("plan_version_id")
      .notNull()
      .references(() => planVersions.id, { onDelete: "cascade" }),
    key: text("key").notNull(),
    kind: entitlementKindEnum("kind").notNull(),
    value: jsonb("value").$type<boolean | string | number>().notNull(),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("plan_entitlements_version_key_uidx").on(
      t.planVersionId,
      t.key
    ),
    check(
      "plan_entitlements_key_prefix_chk",
      sql`${t.key} like ${t.kind}::text || '.%'`
    ),
    check(
      "plan_entitlements_value_chk",
      sql`jsonb_typeof(${t.value}) in ('boolean', 'string', 'number')`
    ),
  ]
)

/**
 * ADDONS: purchasable increments on top of a plan (extra limit, extra module or feature).
 */
export const addons = pgTable(
  "addons",
  {
    id: pk(),
    code: text("code").notNull(),
    name: text("name").notNull(),
    kind: entitlementKindEnum("kind").notNull(),
    key: text("key").notNull(),
    // Limit add-ons add this many per quantity; module/feature add-ons use 1.
    increment: integer("increment").notNull().default(1),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("addons_code_uidx").on(t.code),
    check("addons_code_chk", matchesRegex(t.code, PLAN_CODE_PATTERN.source)),
    check(
      "addons_code_len_chk",
      lengthBetween(t.code, 1, ADDON_CODE_MAX_LENGTH)
    ),
    check(
      "addons_name_chk",
      sql`${lengthBetween(t.name, 1, PLAN_NAME_MAX_LENGTH)} and ${t.name} = btrim(${t.name})`
    ),
    check("addons_key_prefix_chk", sql`${t.key} like ${t.kind}::text || '.%'`),
    check("addons_increment_chk", sql`${t.increment} >= 1`),
  ]
)

/** ADDON_PRICES: same shape as plan prices; add-ons renew with the subscription, so no one-time. */
export const addonPrices = pgTable(
  "addon_prices",
  {
    id: pk(),
    addonId: uuid("addon_id")
      .notNull()
      .references(() => addons.id, { onDelete: "cascade" }),
    currency: char("currency", { length: 3 }).notNull(),
    interval: billingIntervalEnum("interval").notNull(),
    amountMinor: bigint("amount_minor", { mode: "number" }).notNull(),
    providerPriceRef: text("provider_price_ref"),
    isActive: boolean("is_active").notNull().default(true),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("addon_prices_addon_currency_interval_uidx").on(
      t.addonId,
      t.currency,
      t.interval
    ),
    index("addon_prices_addon_idx").on(t.addonId),
    check("addon_prices_currency_chk", isCurrency(t.currency)),
    check("addon_prices_amount_chk", sql`${t.amountMinor} >= 0`),
    check("addon_prices_interval_chk", sql`${t.interval} <> 'one_time'`),
    check(
      "addon_prices_provider_ref_chk",
      sql`${t.providerPriceRef} is null or ${lengthBetween(t.providerPriceRef, 1, PROVIDER_PRICE_REF_MAX_LENGTH)}`
    ),
  ]
)

export type PlanVersionStatus = "draft" | "published" | "superseded"

export type Plan = typeof plans.$inferSelect
export type NewPlan = typeof plans.$inferInsert
export type PlanPrice = typeof planPrices.$inferSelect
export type PlanEntitlement = typeof planEntitlements.$inferSelect
export type Addon = typeof addons.$inferSelect
export type AddonPrice = typeof addonPrices.$inferSelect
export type PlanVersion = typeof planVersions.$inferSelect
