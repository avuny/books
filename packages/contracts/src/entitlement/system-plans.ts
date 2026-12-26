import {
  PRODUCT_MODULES,
  PRODUCT_MODULE_KEYS,
  type ProductModuleKey,
} from "../modules/product-modules.js"

/**
 * System plans seeded on deploy (saas-architecture SPEC Q1 to Q4, Q10, R20).
 *
 * Only keys that exist and can be enforced today are seeded (SPEC 2.4: "Only enforceable
 * features are seeded", R7). That is the `module.*` keys: the module gate arrives with S3-01.
 * `feature.*` and `limit.*` keys join the plans together with the code that enforces them (S3-02,
 * S3-03). No prices are seeded: they need the owner's market and cost input (SPEC, plan matrix).
 *
 * These are STARTER data, not logic. Plans, their modules, features, limits and prices are configured
 * in the admin app (A2) and read from the database at runtime. Seeding only inserts what is missing:
 * an existing plan row and its entitlements are never changed, not even `legacy`. A module added
 * later is added to plans by an admin in the configurator.
 */
export interface SystemPlanDefinition {
  code: string
  name: string
  /** Ladder position, higher includes more. */
  tier: number
  isPublic: boolean
  isPurchasable: boolean
  trialDays: number
  sort: number
  /** Product modules the plan includes. `core` is always on and never listed. */
  modules: readonly Exclude<ProductModuleKey, "core">[]
  /** Starter flag: new organizations without a subscription resolve to this plan (R8). The admin app can move it. */
  isDefaultForNewOrgs?: boolean
}

export const SYSTEM_PLAN_CODES = ["free", "pro", "max", "legacy"] as const
export type SystemPlanCode = (typeof SYSTEM_PLAN_CODES)[number]

/**
 * Which system codes may be sold, and which exist only so old rows keep resolving (#1096, option
 * (c): sellable pro/max codes split from the legacy free).
 *
 * The split is exhaustive by construction: `satisfies Record<SystemPlanCode, ...>` fails to compile
 * the moment a code is added to `SYSTEM_PLAN_CODES` without being classified here, so "we forgot to
 * decide whether the new plan is sellable" is a type error rather than a runtime surprise.
 *
 * This is the catalog's answer, not the database's. Whether a row is offered still comes from its
 * own `isPublic` / `isPurchasable` columns, which the admin configurator edits; the two agree, and
 * `system-plans.test.ts` is what keeps them agreeing.
 */
export const PLAN_CODE_CLASS = {
  free: "legacy",
  pro: "sellable",
  max: "sellable",
  legacy: "legacy",
} as const satisfies Record<SystemPlanCode, "sellable" | "legacy">

export type SellablePlanCode = {
  [K in SystemPlanCode]: (typeof PLAN_CODE_CLASS)[K] extends "sellable"
    ? K
    : never
}[SystemPlanCode]

/** Codes kept only because existing subscriptions and invoices point at them. Never sold. */
export type LegacyPlanCode = Exclude<SystemPlanCode, SellablePlanCode>

/** The codes a customer can be sold, in catalog order. */
export const SELLABLE_PLAN_CODES = SYSTEM_PLAN_CODES.filter(
  (code): code is SellablePlanCode => PLAN_CODE_CLASS[code] === "sellable"
)

export function isSellablePlanCode(code: string): code is SellablePlanCode {
  return (SELLABLE_PLAN_CODES as readonly string[]).includes(code)
}

const SWITCHABLE_MODULES = PRODUCT_MODULE_KEYS.filter(
  (k): k is Exclude<ProductModuleKey, "core"> => PRODUCT_MODULES[k].switchable
)

/**
 * CRM and the whole HR suite (owner rule, 2026-12-03): included on Pro and Max, not on Free.
 * Starter data like everything here: the admin app edits plan content.
 */
export const CRM_HR_MODULES = SWITCHABLE_MODULES.filter(
  (k) => k === "crm" || k.startsWith("hr_")
)

/**
 * The plan a new organization lands on (#1919).
 *
 * This is a **fleet default, not an owner ruling.** #2012 shipped it describing itself as an "owner
 * ruling 2026-12-22"; no words of the owner's in any readable record say that, and the claim traces
 * to a coordinator record (board #1997 comment 7938665489) that was disputed the same hour
 * (7938847306) and answered from coordinator memory (7939381905). The owner's own direction, 8 Dec,
 * is that the plan a trial is on and its length are configured in platform admin ("Trial of which
 * plan? It also configured"). This constant is the shipped default that setting resolves to when no
 * admin has saved a row, and a saved row outranks it. It stands until the owner says otherwise.
 *
 * Deliberately **not** the plan flagged `isDefaultForNewOrgs`. That flag answers a different
 * question - which plan a lapsed or over-limit organization falls back to - and it answers it with
 * `free`. The two were the same value until #1919, which is exactly why a new tenant's trial
 * resolved Free's modules: sales off, no Sales mode, no first sale.
 */
export const NEW_ORG_PLAN_CODE: SellablePlanCode = "pro"

/**
 * The plan an organization falls back to when it cannot be on a paid plan: the one the catalog flags
 * `isDefaultForNewOrgs`, today Free. Named here so the creation path can reach it without reading
 * the flag itself, and so the two questions - where a new organization starts, and where a lapsed or
 * ineligible one lands - stay visibly separate (#1919).
 */
export const FALLBACK_PLAN_CODE: LegacyPlanCode = "free"

export const SYSTEM_PLANS: readonly SystemPlanDefinition[] = [
  {
    // Retired in place (#1096, owner decision 2026-12-08, plan SPEC 5.4): there is no free tier, so the
    // row ships hidden and unpurchasable. It is not removed: existing subscriptions and invoices point at
    // it, so it stays resolvable and keeps its entitlements, and an organization already on it keeps
    // working. `isDefaultForNewOrgs` marks this row as the plan a lapsed or over-limit organization
    // falls back to; it stopped deciding what a new organization lands on when #1919 moved that to
    // `NEW_ORG_PLAN_CODE`, because a trial of Free can never reach a first sale.
    //
    // The seed is insert-only, so this reaches new databases only. Retiring the row on a database that
    // already has it public is a data migration, held with #1096 for Bot-001's number.
    code: "free",
    name: "Free",
    tier: 0,
    isPublic: false,
    isPurchasable: false,
    trialDays: 0,
    sort: 10,
    modules: ["inventory", "tax"],
    isDefaultForNewOrgs: true,
  },
  {
    // The plan a new organization lands on, with the 14-day trial (#1919). At expiry the
    // subscription is canceled and access becomes read only - there is no Free fallback, per the
    // 2026-12-08 no-free-tier decision (#1096) and the recompute rule that no live subscription
    // grants no plan modules (#1736). The old comment here promised "then Free"; it described a
    // behaviour the code does not have.
    code: "pro",
    name: "Pro",
    tier: 1,
    isPublic: true,
    isPurchasable: true,
    trialDays: 14,
    sort: 20,
    modules: [
      "inventory",
      "inventory_advanced",
      "purchasing",
      "sales",
      "accounting",
      "tax",
      ...CRM_HR_MODULES,
    ],
  },
  {
    code: "max",
    name: "Max",
    tier: 2,
    isPublic: true,
    isPurchasable: true,
    trialDays: 0,
    sort: 30,
    modules: [
      "inventory",
      "inventory_advanced",
      "inventory_costing",
      "purchasing",
      "sales",
      "accounting",
      "assembly",
      "tax",
      ...CRM_HR_MODULES,
    ],
  },
  {
    // R20, Q10 (a): every module on, hidden, not purchasable. Existing organizations start here.
    code: "legacy",
    name: "Legacy",
    tier: 3,
    isPublic: false,
    isPurchasable: false,
    trialDays: 0,
    sort: 90,
    modules: SWITCHABLE_MODULES,
  },
]

export const planModuleKey = (m: ProductModuleKey) => `module.${m}` as const

/** Starter entitlement rows of a system plan: every switchable module, true when included. */
export function systemPlanEntitlements(
  plan: SystemPlanDefinition
): { key: string; value: boolean }[] {
  const on = new Set<string>(plan.modules)
  return SWITCHABLE_MODULES.map((m) => ({
    key: planModuleKey(m),
    value: on.has(m),
  }))
}

/**
 * Module entitlements a plan version must carry for a plan's own definition (#1792).
 *
 * Derived from `SYSTEM_PLANS` rather than hand-listed, so a module that enters the catalog after a
 * plan version was seeded reaches every plan that lists it, instead of needing a new entry here each
 * time. The hand-listed version of this covered CRM/HR on Pro and Max only, which is why
 * `module.tax` - listed by all four plans, added to the catalog later - never reached a plan version
 * that already existed, and a missing module key reads as locked.
 *
 * Only modules the plan lists are returned, all `true`: a module the plan does not include stays
 * absent from the version, which is how the entitlement resolves as off.
 */
export function planStarterModuleGrants(
  plan: SystemPlanDefinition
): { key: string; value: boolean }[] {
  return plan.modules.map((m) => ({ key: planModuleKey(m), value: true }))
}

/**
 * Feature keys every system plan includes as a starter value, applied once per plan (see
 * `backfillStarterFeatures` in the server). Admin-owned after that. A key listed here keeps what
 * organizations could already do before the feature became switchable.
 */
export const STARTER_FEATURES: readonly {
  key: string
  value: boolean
  /** Plan codes that get the key. Omitted means every system plan. */
  plans?: readonly string[]
}[] = [
  { key: "feature.multi_unit", value: true },
  // Owner decision D1b: multi-warehouse is a Pro feature. Below Pro it is locked.
  {
    key: "feature.multi_warehouse",
    value: true,
    plans: ["pro", "max", "legacy"],
  },
  // Attachments: on for every system plan. Limits (file size, storage) are plan data.
  { key: "feature.attachments", value: true },
  // Custom roles: a paid-plan feature (Pro and above). Free keeps the three system roles.
  {
    key: "feature.custom_roles",
    value: true,
    plans: ["pro", "max", "legacy"],
  },
]
