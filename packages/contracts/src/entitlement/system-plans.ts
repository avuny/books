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

export const SYSTEM_PLANS: readonly SystemPlanDefinition[] = [
  {
    // Retired in place (#1096, owner decision 2026-12-08, plan SPEC 5.4): there is no free tier, so the
    // row ships hidden and unpurchasable. It is not removed: existing subscriptions and invoices point at
    // it, so it stays resolvable and keeps its entitlements, and an organization already on it keeps
    // working. `isDefaultForNewOrgs` stays until the creation path consumes the configured defaults
    // (#1088, #1089); retiring it here is about the plan catalog, not about what a new organization gets.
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
    // Q4 (b): 14-day trial of Pro, then Free.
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
