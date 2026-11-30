import { PRODUCT_MODULES, PRODUCT_MODULE_KEYS, } from "../modules/product-modules.js";
export const SYSTEM_PLAN_CODES = ["free", "pro", "max", "legacy"];
const SWITCHABLE_MODULES = PRODUCT_MODULE_KEYS.filter((k) => PRODUCT_MODULES[k].switchable);
export const SYSTEM_PLANS = [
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
    },
];
export const planModuleKey = (m) => `module.${m}`;
/** Starter entitlement rows of a system plan: every switchable module, true when included. */
export function systemPlanEntitlements(plan) {
    const on = new Set(plan.modules);
    return SWITCHABLE_MODULES.map((m) => ({
        key: planModuleKey(m),
        value: on.has(m),
    }));
}
