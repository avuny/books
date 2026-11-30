/**
 * Entitlement domain constants (saas-architecture SPEC 2.1, 3.1-3.3, 6.2).
 * Shared vocabulary for plans, entitlements, snapshots and module states.
 */
/** Kinds of entitlement, SPEC 2.1. The key prefix is the kind: `module.*`, `feature.*`, `limit.*`. */
export declare const ENTITLEMENT_KINDS: readonly ["module", "feature", "limit"];
export type EntitlementKind = (typeof ENTITLEMENT_KINDS)[number];
/** Module state per organization, SPEC 3.3. */
export declare const MODULE_STATES: readonly ["enabled", "off", "locked", "blocked_by_dependency", "winding_down"];
export type ModuleState = (typeof MODULE_STATES)[number];
/** Organization access state, SPEC 3.2. Money problems never reach `suspended`. */
export declare const ACCESS_STATES: readonly ["full", "grace", "restricted", "suspended"];
export type AccessState = (typeof ACCESS_STATES)[number];
/**
 * Subscription status, SPEC 3.1 (lifecycle owned by ../subscription/SPEC.md).
 * Only the first five are "live" and unique per organization (partial unique index).
 */
export declare const SUBSCRIPTION_STATUSES: readonly ["created", "trialing", "active", "past_due", "canceling", "canceled", "expired"];
export type SubscriptionStatus = (typeof SUBSCRIPTION_STATUSES)[number];
export declare const SUBSCRIPTION_LIVE_STATUSES: readonly ["created", "trialing", "active", "past_due", "canceling"];
/** Billing intervals, plan/SPEC.md. `one_time` is for prices that do not renew. */
export declare const BILLING_INTERVALS: readonly ["monthly", "yearly", "one_time"];
export type BillingInterval = (typeof BILLING_INTERVALS)[number];
/** Add-ons renew with the subscription, so no `one_time` (plan/SPEC.md). */
export declare const ADDON_BILLING_INTERVALS: readonly ["monthly", "yearly"];
export type AddonBillingInterval = (typeof ADDON_BILLING_INTERVALS)[number];
/** `limit.*` value meaning "no quota" (SPEC 2.1). */
export declare const LIMIT_UNLIMITED = -1;
export declare const PLAN_CODE_PATTERN: RegExp;
export declare const PLAN_CODE_MAX_LENGTH = 50;
export declare const PLAN_NAME_MAX_LENGTH = 100;
export declare const ADDON_CODE_MAX_LENGTH = 50;
export declare const OVERRIDE_REASON_MAX_LENGTH = 500;
export declare const PROVIDER_PRICE_REF_MAX_LENGTH = 200;
//# sourceMappingURL=constants.d.ts.map