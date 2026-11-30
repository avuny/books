import { type ProductModuleKey } from "../modules/product-modules.js";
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
    code: string;
    name: string;
    /** Ladder position, higher includes more. */
    tier: number;
    isPublic: boolean;
    isPurchasable: boolean;
    trialDays: number;
    sort: number;
    /** Product modules the plan includes. `core` is always on and never listed. */
    modules: readonly Exclude<ProductModuleKey, "core">[];
    /** Starter flag: new organizations without a subscription resolve to this plan (R8). The admin app can move it. */
    isDefaultForNewOrgs?: boolean;
}
export declare const SYSTEM_PLAN_CODES: readonly ["free", "pro", "max", "legacy"];
export type SystemPlanCode = (typeof SYSTEM_PLAN_CODES)[number];
export declare const SYSTEM_PLANS: readonly SystemPlanDefinition[];
export declare const planModuleKey: (m: ProductModuleKey) => "module.accounting" | "module.core" | "module.inventory" | "module.inventory_advanced" | "module.inventory_costing" | "module.purchasing" | "module.sales" | "module.assembly" | "module.crm";
/** Starter entitlement rows of a system plan: every switchable module, true when included. */
export declare function systemPlanEntitlements(plan: SystemPlanDefinition): {
    key: string;
    value: boolean;
}[];
//# sourceMappingURL=system-plans.d.ts.map