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
 * Seeding never overwrites an existing plan row or its entitlements: once the admin panel edits a
 * plan, the database is the source of truth. The one exception is `legacy`, which is additive: it
 * always gains every module, so a module added later is on for legacy organizations (R20).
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
  /** Legacy keeps every module, including ones added later. */
  includesAllModules?: boolean
}

export const SYSTEM_PLAN_CODES = ["free", "pro", "max", "legacy"] as const
export type SystemPlanCode = (typeof SYSTEM_PLAN_CODES)[number]

const SWITCHABLE_MODULES = PRODUCT_MODULE_KEYS.filter(
  (k): k is Exclude<ProductModuleKey, "core"> => PRODUCT_MODULES[k].switchable
)

export const SYSTEM_PLANS: readonly SystemPlanDefinition[] = [
  {
    // Q1 (a), Q4 (b): free forever after the trial, small footprint.
    code: "free",
    name: "Free",
    tier: 0,
    isPublic: true,
    isPurchasable: false,
    trialDays: 0,
    sort: 10,
    modules: ["inventory"],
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
    includesAllModules: true,
  },
]

export const planModuleKey = (m: ProductModuleKey) => `module.${m}` as const

/** Entitlement rows of a system plan: every switchable module, true when included. */
export function systemPlanEntitlements(
  plan: SystemPlanDefinition
): { key: string; value: boolean }[] {
  const on = new Set<string>(
    plan.includesAllModules ? SWITCHABLE_MODULES : plan.modules
  )
  return SWITCHABLE_MODULES.map((m) => ({
    key: planModuleKey(m),
    value: on.has(m),
  }))
}
