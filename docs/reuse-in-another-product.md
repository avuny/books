# Reusing billing, entitlements and gateways in another product

Owner decision (2026-11-29): billing, entitlements and payment gateway adapters must not depend on avuny-books app code, so another SaaS can reuse them. This page is the target boundary and an honest list of where the code is coupled today. It is a design rule for phases S2 to S7 and A2 to A5, not a claim that the code is already portable.

## Target packages

| Package | Holds | May import | Must not import |
|---|---|---|---|
| `@avuny/entitlements` | Pure resolver, snapshot recompute, module/feature/limit rules | its own contracts, a storage port | `apps/*`, books modules, `@avuny/db` tables of the books app |
| `@avuny/billing` (new, S6) | `BillingProvider` port, `BillingProviderRegistry`, subscription state machine, event ledger rules | entitlements types, storage port | `apps/*`, books modules |
| `@avuny/billing-paymob`, `@avuny/billing-stripe`, `@avuny/billing-manual` (new, S6) | One gateway adapter each | `@avuny/billing` port, fetch, Web Crypto | anything else |
| `@avuny/platform-admin-api` and `@avuny/platform-admin-ui` (A1 to A8, target) | Admin panel: plan and catalog configurator, overrides, organizations, subscriptions, payments, gateways, jobs, audit, roles | the packages above, a product config, storage and auth ports | `apps/*`, books modules, books copy, books routes |
| Apps (`apps/server`, `apps/platform-server`, `apps/platform-web`) | Wiring only: build the registry, pass storage, secrets, product catalog and audit sink in | the packages above | n/a |

Rule: dependencies point one way, apps to packages. A package never imports an app, a route, a books module or a books table.

## The admin app is reusable too (owner decision, 2026-11-29)

The admin panel is config-driven and holds no avuny-books code. A second product supplies a product config and adapters; the panel code does not change.
- **Product config**: product name, brand (logo, colors), locales, the catalog (modules, features, limits with labels), tenant noun ("organization", "workspace"), enabled admin roles and their permissions, enabled screens (landing editor A8 optional).
- **Tenant source port**: list and read tenants, their owners and member counts, usage per limit. The panel never queries books tables; the host maps its own tenant and usage data.
- **Auth port**: admin identity, TOTP, sessions. The books implementation is one adapter.
- **Jobs and templates**: scheduled jobs, reminder templates and dunning steps are data in the panel's own tables, edited in the panel.
- **Copy and branding** come from the product config, not from strings in components. Books text such as "Books", "organization" or inventory terms must not appear in panel components.
- **Storage**: the panel's own tables (platform admins, roles, jobs, templates, payment providers, audit) are a reference schema the host migrates.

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

## Packaging plan (private registry, nothing published yet)

Owner decision (2026-11-29): share through a private registry. This is the plan; no package is published until the owner says so.
- **Scope and names**: all reusable packages under one scope (today `@avuny/*`). The books app packages that must stay private to this repo (`@avuny/db` books schema, app modules) are marked `"private": true` so they cannot be published by mistake.
- **Versioning**: semver per package, driven by changesets (or equivalent) so a change to the port, the catalog shape or the reference schema is a visible version bump. A breaking change to a port is a major version.
- **Build output**: each publishable package builds to `dist` (ESM plus `.d.ts`), exports only through `exports`, has no workspace-only imports (`workspace:*` is replaced by real version ranges at publish), and lists `files`, `license` and `repository`.
- **Contracts first**: port types, schemas and error codes live in a small `contracts` package per area, so a host can type its adapters without pulling the implementation.
- **Reference schema**: SQL migrations for the reference tables ship inside the package (`migrations/`) with their own numbering, so a host applies them in its own migration tool. A host that names its tenant table differently sets it through config.
- **Compatibility check in CI**: a job packs each package and installs it into a tiny sample host (fake storage, fake audit sink, fake gateway) to prove it works without `apps/*`. This is the test of the boundary.
- **Access**: read token for hosts, publish token only in CI, stored as a repository secret. No token in the repo.
- **Release flow**: PR with a changeset, merge to dev, publish from `main` releases only (owner's call, same as app releases).
- **Order**: boundary fixes first (storage port, audit sink, catalog argument in `@avuny/entitlements`), then `@avuny/billing` and adapters in S6, then the admin packages from A2. Publishing setup comes after the first package passes the sample-host check.

## Rules for new code in these phases

- New billing and gateway code goes in packages, not in `apps/server` modules.
- No import from `apps/*` or `packages/db` schema inside a package that is meant to be reused; use a port and an adapter.
- Config comes in through arguments or the registry, never read from `process.env` or app config inside a package.
- Each gateway adapter has contract tests that run against a fake HTTP layer and need no database or app.
- Plans, limits, gateways, templates and dunning are data, edited in the admin app (see Q25 and the standing owner rule: nothing hardcoded).

## Not decided

- Which private registry. Decided: a private registry, not copying by git (owner, 2026-11-29). The host is not chosen. GitHub Packages (npm) is the natural candidate because the repo is on GitHub; confirm before setup.
- How the panel UI is shared: a package with a config object, or a template repo. Needs a decision before A2 UI work grows.
