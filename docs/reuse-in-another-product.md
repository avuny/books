# Reusing billing, entitlements and gateways in another product

Owner decision (2026-11-29): billing, entitlements and payment gateway adapters must not depend on avuny-books app code, so another SaaS can reuse them. This page is the target boundary and an honest list of where the code is coupled today. It is a design rule for phases S2 to S7 and A2 to A5, not a claim that the code is already portable.

## Target packages

| Package | Holds | May import | Must not import |
|---|---|---|---|
| `@avuny/entitlements` | Pure resolver, snapshot recompute, module/feature/limit rules | its own contracts, a storage port | `apps/*`, books modules, `@avuny/db` tables of the books app |
| `@avuny/billing` (new, S6) | `BillingProvider` port, `BillingProviderRegistry`, subscription state machine, event ledger rules | entitlements types, storage port | `apps/*`, books modules |
| `@avuny/billing-paymob`, `@avuny/billing-stripe`, `@avuny/billing-manual` (new, S6) | One gateway adapter each | `@avuny/billing` port, fetch, Web Crypto | anything else |
| Apps (`apps/server`, `apps/platform-server`) | Wiring only: build the registry, pass storage, secrets, product catalog and audit sink in | the packages above | n/a |

Rule: dependencies point one way, apps to packages. A package never imports an app, a route, a books module or a books table.

## What the host product injects

1. **Catalog**: the list of modules, features and limits (`module.*`, `feature.*`, `limit.*`) with dependencies and defaults. Today this is `PRODUCT_MODULES` in `@avuny/contracts`, books-specific.
2. **Storage port**: read and write of plans, subscriptions, overrides, switches, snapshot, event ledger, in one transaction. Today the code calls Drizzle tables directly.
3. **Audit sink**: a function that records who changed what, before and after. Today it writes `organization_activity_logs`.
4. **Gateway registry**: adapters plus which are enabled (data in `payment_providers`), with secrets read through an injected `getSecret(ref)`.
5. **Clock and ids**: `now` is already an input to the resolver.
6. **Tenant id**: an opaque string. The package must not assume it is an `organizations` row.

## Where the code is coupled today (to fix as the phases land)

- `packages/entitlements/src/recompute.ts` (PR #168) imports `@avuny/db` tables directly, including `organization_activity_logs`. Fix: move the queries behind the storage port and the audit sink above, keep a Drizzle implementation in `apps/*` or a `@avuny/entitlements-drizzle` adapter.
- `@avuny/entitlements` imports `PRODUCT_MODULES` from `@avuny/contracts/modules`, which is the books catalog. Fix: the resolver takes the catalog as an argument (it already takes `knownKeys` for features and limits).
- The database tables use `org_id` with foreign keys to books' `organizations`. A second product needs its own migration for the same shape; document the tables as a reference schema.
- The audit action names live in the books module registry (`entitlement.*`). A host maps them to its own log.
- The resolver (`resolver.ts`) is already pure and has no database, clock or app imports.

## Rules for new code in these phases

- New billing and gateway code goes in packages, not in `apps/server` modules.
- No import from `apps/*` or `packages/db` schema inside a package that is meant to be reused; use a port and an adapter.
- Config comes in through arguments or the registry, never read from `process.env` or app config inside a package.
- Each gateway adapter has contract tests that run against a fake HTTP layer and need no database or app.
- Plans, limits, gateways, templates and dunning are data, edited in the admin app (see Q25 and the standing owner rule: nothing hardcoded).

## Not decided

- Whether the reusable packages are published to a private registry or copied by git. Needs the owner.
- Whether the admin app (`apps/platform-*`) is reusable too. This page covers only the packages above.
