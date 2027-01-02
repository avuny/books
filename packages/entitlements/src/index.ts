/**
 * @avuny/entitlements: shared, runtime-agnostic entitlement domain code
 * (resolver, snapshot recompute, plan publish rules) used by both
 * `apps/server` (reads) and `apps/platform-server` (reads and writes).
 *
 * The pure resolver lives in `./resolver.ts` (S2-03). Snapshot recompute and
 * persistence arrive with S2-05. Schemas live in `@avuny/contracts` (contracts
 * first); this package imports them, it does not redefine them.
 */

// Contracts own the vocabulary (S2-01); re-exported so existing imports keep working.
export {
  ENTITLEMENT_KINDS,
  type EntitlementKind,
} from "@avuny/contracts/entitlement"
export * from "./resolver.js"
export * from "./recompute.js"
export * from "./port.js"
export * from "./can-disable.js"
export * from "./feature-switch.js"
export * from "./module-switch.js"
export * from "./usage.js"
export * from "./document-quota.js"
export * from "./catalog-sync.js"
export * from "./plan-version.js"
export * from "./plan-diff.js"
export * from "./plan-keys.js"
export * from "./fallback-plan.js"
export * from "./plan-propagation.js"
export * from "./subscription-machine.js"
export * from "./request-access.js"
export * from "./subscription-lifecycle.js"
export * from "./new-org-defaults.js"
export * from "./subscription-start.js"
export * from "./subscription-admin.js"
export * from "./subscription-sweep.js"
export * from "./billing/provider-port.js"
export * from "./billing/provider-failure.js"
export * from "./billing/provider-events.js"
export * from "./billing/invoices.js"
export * from "./billing/checkout.js"
export * from "./billing/bank-transfer.js"
export * from "./billing/legal-details.js"
export * from "./billing/gateway-factory.js"
export * from "./billing/crypto.js"
export * from "./billing/fake-gateway.js"
export * from "./billing/gateway-checkout.js"
export * from "./billing/gateway-registry.js"
export * from "./billing/paymob-gateway.js"
export * from "./billing/stripe-gateway.js"
export * from "./trial.js"
