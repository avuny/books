import { z } from "@avuny/zod";
export declare const EntitlementKindSchema: z.ZodEnum<{
    limit: "limit";
    module: "module";
    feature: "feature";
}>;
export declare const ModuleEntitlementKeySchema: z.ZodString;
export declare const FeatureEntitlementKeySchema: z.ZodString;
export declare const LimitEntitlementKeySchema: z.ZodString;
/** `module.<key>`, `feature.<name>` or `limit.<name>` (SPEC 2.1). */
export declare const EntitlementKeySchema: z.ZodUnion<readonly [z.ZodString, z.ZodString, z.ZodString]>;
export type EntitlementKey = z.infer<typeof EntitlementKeySchema>;
export declare const moduleEntitlementKey: (productModule: string) => `module.${string}`;
export declare const featureEntitlementKey: (name: string) => `feature.${string}`;
export declare const limitEntitlementKey: (name: string) => `limit.${string}`;
/** The kind is the key prefix; they can never disagree. */
export declare const entitlementKindOf: (key: EntitlementKey) => z.infer<typeof EntitlementKindSchema>;
/**
 * Resolved value for one entitlement: modules and boolean features are
 * boolean, enum features are a string, limits are an integer
 * (`-1` = unlimited, SPEC 2.1).
 */
export declare const EntitlementValueSchema: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
export type EntitlementValue = z.infer<typeof EntitlementValueSchema>;
/** Limit value: integer, `-1` means unlimited (LIMIT_UNLIMITED). */
export declare const LimitValueSchema: z.ZodNumber;
export declare const BillingIntervalSchema: z.ZodEnum<{
    monthly: "monthly";
    yearly: "yearly";
    one_time: "one_time";
}>;
export declare const AddonBillingIntervalSchema: z.ZodEnum<{
    monthly: "monthly";
    yearly: "yearly";
}>;
export declare const SubscriptionStatusSchema: z.ZodEnum<{
    created: "created";
    active: "active";
    trialing: "trialing";
    past_due: "past_due";
    canceling: "canceling";
    canceled: "canceled";
    expired: "expired";
}>;
export declare const PlanSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    tier: z.ZodNumber;
    isPublic: z.ZodBoolean;
    isPurchasable: z.ZodBoolean;
    trialDays: z.ZodNumber;
    sort: z.ZodNumber;
    metadata: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodUnknown>>>;
}, z.core.$strip>;
export type Plan = z.infer<typeof PlanSchema>;
export declare const PlanInputSchema: z.ZodObject<{
    code: z.ZodString;
    name: z.ZodString;
    sort: z.ZodNumber;
    metadata: z.ZodOptional<z.ZodNullable<z.ZodRecord<z.ZodString, z.ZodUnknown>>>;
    tier: z.ZodNumber;
    isPublic: z.ZodBoolean;
    isPurchasable: z.ZodBoolean;
    trialDays: z.ZodNumber;
}, z.core.$strip>;
export type PlanInput = z.infer<typeof PlanInputSchema>;
export declare const PlanPriceSchema: z.ZodObject<{
    id: z.ZodString;
    planId: z.ZodString;
    currency: z.ZodString;
    interval: z.ZodEnum<{
        monthly: "monthly";
        yearly: "yearly";
        one_time: "one_time";
    }>;
    amountMinor: z.ZodString;
    providerPriceRef: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    isActive: z.ZodBoolean;
}, z.core.$strip>;
export type PlanPrice = z.infer<typeof PlanPriceSchema>;
export declare const PlanPriceInputSchema: z.ZodObject<{
    isActive: z.ZodBoolean;
    currency: z.ZodString;
    amountMinor: z.ZodString;
    planId: z.ZodString;
    interval: z.ZodEnum<{
        monthly: "monthly";
        yearly: "yearly";
        one_time: "one_time";
    }>;
    providerPriceRef: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type PlanPriceInput = z.infer<typeof PlanPriceInputSchema>;
/**
 * One row of what a plan includes (SPEC 5 `plan_entitlements`): the kind is
 * carried by the key prefix, the value shape follows the kind.
 */
export declare const PlanEntitlementSchema: z.ZodObject<{
    id: z.ZodString;
    planId: z.ZodString;
    key: z.ZodUnion<readonly [z.ZodString, z.ZodString, z.ZodString]>;
    value: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
}, z.core.$strip>;
export type PlanEntitlement = z.infer<typeof PlanEntitlementSchema>;
export declare const PlanEntitlementInputSchema: z.ZodObject<{
    key: z.ZodUnion<readonly [z.ZodString, z.ZodString, z.ZodString]>;
    value: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
}, z.core.$strip>;
export type PlanEntitlementInput = z.infer<typeof PlanEntitlementInputSchema>;
export declare const AddonSchema: z.ZodObject<{
    id: z.ZodString;
    code: z.ZodString;
    name: z.ZodString;
    key: z.ZodUnion<readonly [z.ZodString, z.ZodString, z.ZodString]>;
    increment: z.ZodNumber;
    isActive: z.ZodBoolean;
}, z.core.$strip>;
export type Addon = z.infer<typeof AddonSchema>;
export declare const AddonInputSchema: z.ZodObject<{
    code: z.ZodString;
    key: z.ZodUnion<readonly [z.ZodString, z.ZodString, z.ZodString]>;
    name: z.ZodString;
    isActive: z.ZodBoolean;
    increment: z.ZodNumber;
}, z.core.$strip>;
export type AddonInput = z.infer<typeof AddonInputSchema>;
export declare const AddonPriceSchema: z.ZodObject<{
    id: z.ZodString;
    addonId: z.ZodString;
    currency: z.ZodString;
    interval: z.ZodEnum<{
        monthly: "monthly";
        yearly: "yearly";
    }>;
    amountMinor: z.ZodString;
    providerPriceRef: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    isActive: z.ZodBoolean;
}, z.core.$strip>;
export type AddonPrice = z.infer<typeof AddonPriceSchema>;
export declare const ModuleStateSchema: z.ZodEnum<{
    enabled: "enabled";
    off: "off";
    locked: "locked";
    blocked_by_dependency: "blocked_by_dependency";
    winding_down: "winding_down";
}>;
export declare const AccessStateSchema: z.ZodEnum<{
    full: "full";
    grace: "grace";
    restricted: "restricted";
    suspended: "suspended";
}>;
/**
 * Owner switch row (`organization_modules`). Rows are created lazily; a
 * missing row means the catalog `defaultOn` for that module (SPEC 5).
 */
export declare const ModuleSwitchSchema: z.ZodObject<{
    moduleKey: z.ZodEnum<{
        accounting: "accounting";
        core: "core";
        inventory: "inventory";
        inventory_advanced: "inventory_advanced";
        inventory_costing: "inventory_costing";
        purchasing: "purchasing";
        sales: "sales";
        assembly: "assembly";
        crm: "crm";
    }>;
    enabled: z.ZodBoolean;
}, z.core.$strip>;
export type ModuleSwitch = z.infer<typeof ModuleSwitchSchema>;
/** Admin grant (`organization_entitlement_overrides`), R1: applied last. */
export declare const EntitlementOverrideSchema: z.ZodObject<{
    id: z.ZodString;
    orgId: z.ZodString;
    key: z.ZodUnion<readonly [z.ZodString, z.ZodString, z.ZodString]>;
    value: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
    reason: z.ZodString;
    grantedBy: z.ZodString;
    expiresAt: z.ZodOptional<z.ZodNullable<z.ZodString>>;
}, z.core.$strip>;
export type EntitlementOverride = z.infer<typeof EntitlementOverrideSchema>;
export declare const EntitlementOverrideInputSchema: z.ZodObject<{
    key: z.ZodUnion<readonly [z.ZodString, z.ZodString, z.ZodString]>;
    orgId: z.ZodString;
    value: z.ZodUnion<readonly [z.ZodBoolean, z.ZodString, z.ZodNumber]>;
    reason: z.ZodString;
    expiresAt: z.ZodOptional<z.ZodNullable<z.ZodString>>;
    grantedBy: z.ZodString;
}, z.core.$strip>;
export type EntitlementOverrideInput = z.infer<typeof EntitlementOverrideInputSchema>;
/** Per-module resolution inside the snapshot (SPEC 3.3). */
export declare const ResolvedModuleSchema: z.ZodObject<{
    state: z.ZodEnum<{
        enabled: "enabled";
        off: "off";
        locked: "locked";
        blocked_by_dependency: "blocked_by_dependency";
        winding_down: "winding_down";
    }>;
    entitled: z.ZodBoolean;
    switchedOn: z.ZodBoolean;
}, z.core.$strip>;
export type ResolvedModule = z.infer<typeof ResolvedModuleSchema>;
/**
 * Stored resolution for one organization (`organization_entitlements`),
 * recomputed in the same transaction as any input change; `version` bumps
 * every recompute and readers compare versions, no time-based cache (R5).
 */
export declare const EntitlementSnapshotSchema: z.ZodObject<{
    orgId: z.ZodString;
    version: z.ZodNumber;
    accessState: z.ZodEnum<{
        full: "full";
        grace: "grace";
        restricted: "restricted";
        suspended: "suspended";
    }>;
    modules: z.ZodRecord<z.ZodEnum<{
        accounting: "accounting";
        core: "core";
        inventory: "inventory";
        inventory_advanced: "inventory_advanced";
        inventory_costing: "inventory_costing";
        purchasing: "purchasing";
        sales: "sales";
        assembly: "assembly";
        crm: "crm";
    }>, z.ZodObject<{
        state: z.ZodEnum<{
            enabled: "enabled";
            off: "off";
            locked: "locked";
            blocked_by_dependency: "blocked_by_dependency";
            winding_down: "winding_down";
        }>;
        entitled: z.ZodBoolean;
        switchedOn: z.ZodBoolean;
    }, z.core.$strip>>;
    features: z.ZodRecord<z.ZodString, z.ZodUnion<readonly [z.ZodBoolean, z.ZodString]>>;
    limits: z.ZodRecord<z.ZodString, z.ZodNumber>;
    computedAt: z.ZodString;
}, z.core.$strip>;
export type EntitlementSnapshot = z.infer<typeof EntitlementSnapshotSchema>;
//# sourceMappingURL=schemas.d.ts.map