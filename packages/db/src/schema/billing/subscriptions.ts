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
} from "drizzle-orm/pg-core"
import {
  ACCESS_STATES,
  OVERRIDE_REASON_MAX_LENGTH,
  SUBSCRIPTION_LIVE_STATUSES,
  SUBSCRIPTION_STATUSES,
} from "@avuny/contracts/entitlement"
import { lengthBetween, pk, timestamps, timestamptz } from "../_helpers.js"
import { orgRef } from "../organization/organizations.js"
import { users } from "../user/users.js"
import { platformAdmins } from "../platform/admins.js"
import { addons, entitlementKindEnum, planVersions, plans } from "./plans.js"

export const subscriptionStatusEnum = pgEnum(
  "subscription_status",
  SUBSCRIPTION_STATUSES
)
export const accessStateEnum = pgEnum(
  "organization_access_state",
  ACCESS_STATES
)

const liveStatusList = sql.raw(
  SUBSCRIPTION_LIVE_STATUSES.map((s) => `'${s}'`).join(", ")
)

/**
 * SUBSCRIPTIONS: one live subscription per organization (partial unique index on the live
 * statuses, SPEC 3.1). History stays: canceled and expired rows are kept.
 * Provider columns are null for plans granted by an admin (Enterprise, legacy).
 */
export const subscriptions = pgTable(
  "subscriptions",
  {
    id: pk(),
    orgId: orgRef(),
    planId: uuid("plan_id")
      .notNull()
      .references(() => plans.id, { onDelete: "restrict" }),
    // The version this subscription was sold on (Q20). Null = unpinned, follows the plan's published version.
    planVersionId: uuid("plan_version_id").references(() => planVersions.id, {
      onDelete: "restrict",
    }),
    // A newer published version this subscription moves to at its next renewal (Q20: removals and
    // reductions wait for renewal, additions apply at once). Until then entitlements are the more
    // generous of the pinned and the pending version.
    pendingPlanVersionId: uuid("pending_plan_version_id").references(
      () => planVersions.id,
      { onDelete: "restrict" }
    ),
    status: subscriptionStatusEnum("status").notNull().default("created"),
    provider: text("provider"),
    providerSubscriptionRef: text("provider_subscription_ref"),
    trialEndsAt: timestamptz("trial_ends_at"),
    // When a trial lapsed without payment (#188). The subscription still ends, but `expired` is shared
    // with the dunning path, so this column says which ending happened: a lapsed trial leaves the
    // organization read only instead of falling back to the default plan.
    trialLapsedAt: timestamptz("trial_lapsed_at"),
    currentPeriodStart: timestamptz("current_period_start"),
    currentPeriodEnd: timestamptz("current_period_end"),
    cancelAtPeriodEnd: boolean("cancel_at_period_end").notNull().default(false),
    canceledAt: timestamptz("canceled_at"),
    // Timestamp of the newest applied provider event; older events are ignored (R18).
    lastEventAt: timestamptz("last_event_at"),
    // When the subscription became past_due. Grace and dunning are measured from here.
    pastDueSince: timestamptz("past_due_since"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("subscriptions_org_live_uidx")
      .on(t.orgId)
      .where(sql`${t.status} in (${liveStatusList})`),
    uniqueIndex("subscriptions_provider_ref_uidx")
      .on(t.provider, t.providerSubscriptionRef)
      .where(sql`${t.providerSubscriptionRef} is not null`),
    index("subscriptions_org_idx").on(t.orgId),
    index("subscriptions_plan_idx").on(t.planId),
    index("subscriptions_plan_version_idx").on(t.planVersionId),
    index("subscriptions_period_end_idx").on(t.currentPeriodEnd),
    check(
      "subscriptions_period_chk",
      sql`${t.currentPeriodStart} is null or ${t.currentPeriodEnd} is null or ${t.currentPeriodEnd} > ${t.currentPeriodStart}`
    ),
    // Provider and reference come as a pair.
    check(
      "subscriptions_provider_pair_chk",
      sql`(${t.provider} is null) = (${t.providerSubscriptionRef} is null)`
    ),
  ]
)

/** SUBSCRIPTION_ADDONS: add-ons on a subscription, with a quantity. */
export const subscriptionAddons = pgTable(
  "subscription_addons",
  {
    id: pk(),
    subscriptionId: uuid("subscription_id")
      .notNull()
      .references(() => subscriptions.id, { onDelete: "cascade" }),
    addonId: uuid("addon_id")
      .notNull()
      .references(() => addons.id, { onDelete: "restrict" }),
    quantity: integer("quantity").notNull().default(1),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("subscription_addons_sub_addon_uidx").on(
      t.subscriptionId,
      t.addonId
    ),
    index("subscription_addons_addon_idx").on(t.addonId),
    check("subscription_addons_quantity_chk", sql`${t.quantity} >= 1`),
  ]
)

/**
 * ORGANIZATION_MODULES: owner switches (R2). Rows are created lazily; a missing row means
 * the catalog default for the module.
 */
export const organizationModules = pgTable(
  "organization_modules",
  {
    id: pk(),
    orgId: orgRef("cascade"),
    moduleKey: text("module_key").notNull(),
    enabled: boolean("enabled").notNull(),
    changedBy: uuid("changed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    changedAt: timestamptz("changed_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("organization_modules_org_module_uidx").on(
      t.orgId,
      t.moduleKey
    ),
    check("organization_modules_key_chk", sql`${t.moduleKey} like 'module.%'`),
  ]
)

/**
 * ORGANIZATION_FEATURES: the organization's own switch for a `feature.*` key (FEATURES-SPEC 3).
 * Plan decides what can be used; this row decides what is on. A missing row means the catalog
 * default. `config` holds setup choices (for example an enum value).
 */
export const organizationFeatures = pgTable(
  "organization_features",
  {
    id: pk(),
    orgId: orgRef("cascade"),
    featureKey: text("feature_key").notNull(),
    enabled: boolean("enabled").notNull(),
    config: jsonb("config")
      .$type<Record<string, unknown>>()
      .notNull()
      .default({}),
    changedBy: uuid("changed_by").references(() => users.id, {
      onDelete: "set null",
    }),
    changedAt: timestamptz("changed_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("organization_features_org_feature_uidx").on(
      t.orgId,
      t.featureKey
    ),
    check(
      "organization_features_key_chk",
      sql`${t.featureKey} like 'feature.%'`
    ),
  ]
)

/**
 * ORGANIZATION_ENTITLEMENT_OVERRIDES: admin grants that replace the resolved value last (R1).
 * Every override has a reason; an expired override is ignored by the resolver.
 */
export const organizationEntitlementOverrides = pgTable(
  "organization_entitlement_overrides",
  {
    id: pk(),
    orgId: orgRef("cascade"),
    key: text("key").notNull(),
    kind: entitlementKindEnum("kind").notNull(),
    value: jsonb("value").$type<boolean | string | number>().notNull(),
    reason: text("reason").notNull(),
    grantedBy: uuid("granted_by").references(() => platformAdmins.id, {
      onDelete: "set null",
    }),
    expiresAt: timestamptz("expires_at"),
    ...timestamps(),
  },
  (t) => [
    uniqueIndex("organization_entitlement_overrides_org_key_uidx").on(
      t.orgId,
      t.key
    ),
    index("organization_entitlement_overrides_expires_idx").on(t.expiresAt),
    check(
      "organization_entitlement_overrides_key_prefix_chk",
      sql`${t.key} like ${t.kind}::text || '.%'`
    ),
    check(
      "organization_entitlement_overrides_value_chk",
      sql`jsonb_typeof(${t.value}) in ('boolean', 'string', 'number')`
    ),
    check(
      "organization_entitlement_overrides_reason_chk",
      lengthBetween(t.reason, 1, OVERRIDE_REASON_MAX_LENGTH)
    ),
  ]
)

/**
 * ORGANIZATION_ENTITLEMENTS: the resolved snapshot, one row per organization (R5, R8).
 * Written in the transaction that changed its inputs; `version` only grows.
 */
export const organizationEntitlements = pgTable(
  "organization_entitlements",
  {
    id: pk(),
    orgId: orgRef("cascade"),
    version: integer("version").notNull().default(1),
    resolved: jsonb("resolved").$type<Record<string, unknown>>().notNull(),
    accessState: accessStateEnum("access_state").notNull().default("full"),
    computedAt: timestamptz("computed_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("organization_entitlements_org_uidx").on(t.orgId),
    check("organization_entitlements_version_chk", sql`${t.version} >= 1`),
  ]
)

/**
 * ORGANIZATION_USAGE_COUNTERS: how much of a usage limit an organization has used (D8). One row
 * per organization, limit key and period (`YYYY-MM` for monthly keys, empty for running totals).
 * Changed with an atomic increment in the same transaction as the action it counts (R11).
 */
export const organizationUsageCounters = pgTable(
  "organization_usage_counters",
  {
    id: pk(),
    orgId: orgRef("cascade"),
    key: text("key").notNull(),
    period: text("period").notNull().default(""),
    used: bigint("used", { mode: "number" }).notNull().default(0),
    updatedAt: timestamptz("updated_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("organization_usage_counters_org_key_period_uidx").on(
      t.orgId,
      t.key,
      t.period
    ),
    check("organization_usage_counters_key_chk", sql`${t.key} like 'limit.%'`),
    check("organization_usage_counters_used_chk", sql`${t.used} >= 0`),
  ]
)

/**
 * DOCUMENT_USAGE_LEDGER: one row per independently created business document that counted against
 * a monthly document quota (DOCUMENT-QUOTAS.md). Unique per organization, quota key and document, so a
 * retried request never counts twice. Written in the same transaction as the document it counts.
 * `period` is the month of the first successful save in the organization timezone, kept as stored.
 * `over_limit` marks an offline sale accepted at sync after the quota was already used up.
 */
export const documentUsageLedger = pgTable(
  "document_usage_ledger",
  {
    id: pk(),
    orgId: orgRef("cascade"),
    quotaKey: text("quota_key").notNull(),
    documentId: uuid("document_id").notNull(),
    period: text("period").notNull(),
    timezone: text("timezone").notNull().default("UTC"),
    source: text("source").notNull().default("user"),
    overLimit: boolean("over_limit").notNull().default(false),
    createdAt: timestamptz("created_at").notNull().defaultNow(),
  },
  (t) => [
    uniqueIndex("document_usage_ledger_org_key_doc_uidx").on(
      t.orgId,
      t.quotaKey,
      t.documentId
    ),
    index("document_usage_ledger_org_key_period_idx").on(
      t.orgId,
      t.quotaKey,
      t.period
    ),
    check("document_usage_ledger_key_chk", sql`${t.quotaKey} like 'limit.%'`),
    check(
      "document_usage_ledger_source_chk",
      sql`${t.source} in ('user', 'api', 'import', 'pos_sync', 'historical_migration')`
    ),
  ]
)

export type Subscription = typeof subscriptions.$inferSelect
export type NewSubscription = typeof subscriptions.$inferInsert
export type SubscriptionAddon = typeof subscriptionAddons.$inferSelect
export type OrganizationModule = typeof organizationModules.$inferSelect
export type OrganizationFeature = typeof organizationFeatures.$inferSelect
export type OrganizationEntitlementOverride =
  typeof organizationEntitlementOverrides.$inferSelect
export type OrganizationEntitlements =
  typeof organizationEntitlements.$inferSelect
