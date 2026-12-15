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

// `free` is not a system plan code (#1096): there is no free tier, so nothing in the code may offer
// one. The plan row itself stays - it is retired in place - because subscriptions and invoices point
// at it, and a code is not needed to read a row that already exists.
export const SYSTEM_PLAN_CODES = ["pro", "max", "legacy"] as const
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
    // working.
    //
    // It no longer carries `isDefaultForNewOrgs`. That flag is what a new organization without a
    // subscription resolves to, and since #1089 creation starts a trial on the plan the platform admin
    // configured instead; leaving the flag here would keep pointing new organizations at a plan nobody
    // can buy. `backfillDefaultPlan` moves a flag it finds on a retired plan like this one.
    //
    // The seed is insert-only, so this reaches new databases only. Retiring the row on a database that
    // already has it public is a data migration, held with #1096 for the coordinator's number.
    code: "free",
    name: "Free",
    tier: 0,
    isPublic: false,
    isPurchasable: false,
    trialDays: 0,
    sort: 10,
    modules: ["inventory", "tax"],
  },
  {
    // Q4 (b): 14-day trial of Pro, then Free.
    // The catalog's default for a new organization (#1096, owner decision 2026-12-08: a new
    // organization lands on Pro with a 14-day trial). Starter data, like the rest of this file: the
    // platform admin's saved setting overrides it, and this is the answer when no admin has saved one.
    // `trialDays` is the length that trial runs, read by `DEFAULT_NEW_ORG_DEFAULTS`.
    code: "pro",
    name: "Pro",
    tier: 1,
    isPublic: true,
    isPurchasable: true,
    trialDays: 14,
    sort: 20,
    isDefaultForNewOrgs: true,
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
 * Module keys added to plans that already exist, applied once per plan (see
 * `backfillStarterModules` in the server). Same rule as `STARTER_FEATURES`: admin-owned after that.
 */
export const STARTER_MODULES: readonly {
  key: string
  value: boolean
  plans: readonly string[]
}[] = CRM_HR_MODULES.map((m) => ({
  key: planModuleKey(m),
  value: true,
  plans: ["pro", "max"],
}))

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
