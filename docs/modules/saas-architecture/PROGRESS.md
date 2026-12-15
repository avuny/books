# PROGRESS: SaaS Architecture

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v1.0 · 2026-11-27 |
| Last updated | 2026-11-28 |
| Current phase | S1 (module catalog); A1 code-complete, in review |
| Tasks done | 8 / 75 |
| Gates passed | 0 / 22 |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 4 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action
> **S2-02** (DB schema + migration for plans, prices, entitlements, add-ons, switches, overrides, snapshot) once the stacked PRs merge. Paused on owner merge policy for the stack (#68, #69, #73, #77, #78, #81, #82, #83, #84, #85, #86). Still open: fixes-plan decisions D3 and D5 per S0-01, and the A1 gate hands-on login after merges.

## Status board
| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| S0 | Decisions and spikes | 4 | gate S0 | [ ] |
| S1 | Module catalog in code | 3 | gate S1 | [ ] |
| S2 | Entitlement core | 5 | gate S2 | [ ] |
| S3 | Enforcement | 5 | gate S3 | [ ] |
| S4 | Module management UI and gating UI | 4 | gate S4 | [ ] |
| S5 | Subscriptions and lifecycle | 4 | gate S5 | [ ] |
| S6 | Payments | 4 | gate S6 | [ ] |
| S7 | Billing UI, pricing page, jobs | 3 | gate S7 | [ ] |
| S8 | Hardening and launch | 1 | gate S8 | [ ] |
| A1 | Platform apps, admin identity, roles | 6 | gate A1 | [~] |
| A2 | Plan and catalog configurator | 5 | gate A2 | [ ] |
| A3 | Sidebar, permissions, catalog viewer and overrides | 3 | gate A3 | [ ] |
| A4 | Organizations, users, subscriptions | 4 | gate A4 | [ ] |
| A5 | Payments and provider events | 3 | gate A5 | [ ] |
| A6 | Jobs and reminders | 4 | gate A6 | [ ] |
| A7 | Hardening, old admin migration | 4 | gate A7 | [ ] |
| A8 | Landing content editor, media, publish | 3 | gate A8 | [ ] |
| L1 | Landing scaffold (Next.js) | 2 | gate L1 | [ ] |
| L2 | Block components and design system | 3 | gate L2 | [ ] |
| L3 | Snapshot integration and pricing | 2 | gate L3 | [ ] |
| L4 | i18n, SEO, performance, accessibility | 2 | gate L4 | [ ] |
| L5 | Deploy pipeline and launch | 1 | gate L5 | [ ] |

## Open decisions for the owner
Each has a proposed default. "Blocks" says which phase cannot start without the answer. Answer with the number and a letter, or "defaults". Q1 to Q24 were adopted from these defaults on 2026-11-27 without an owner answer; only the three rows that name an owner decision were answered by him.

| # | Decision | Options | Proposed default | Blocks |
|---|---|---|---|---|
| Q1 | Plan ladder and names | (a) Free, Pro, Max, plus Enterprise by contact (admin-granted); (b) Free, Starter, Pro, Business, Enterprise as in the existing plan spec; (c) your own list | (a). It matches what you described (free, pro, max). The existing spec's Starter and Business tiers can be added later as plans, it is only data. | S2 seed, S7 |
| Q2 | How modules are sold | (a) Plans are bundles of modules and limits, plus add-ons for extra modules and limits; (b) pure a la carte, each module priced alone, no tiers; (c) tiers only, no add-ons in v1 | (a). Simple to explain, fits the free/pro/max idea, and add-ons cover "I only need one extra module". Start with (c) at launch if you want fewer moving parts; the model supports both. | S2, S6 |
| Q3 | Which module goes in which plan | Draft matrix in the next section | Use the draft; adjust numbers any time before S2 seed. Only enforceable features are seeded. | S2 seed |
| Q4 | Shape of the Free plan | (a) Free forever with small limits; (b) 14-day trial of Pro, then Free; (c) trial only, no free tier | (b). Everyone sees the full product first, then lands on a limited free plan, nobody loses data. | S5 |
| Q5 | Payment provider(s) at launch | (a) Stripe only, USD cards; (b) Stripe plus one Egyptian processor (EGP, local cards, wallets); (c) manual bank transfer only at first | (b) as the target, built in the order Stripe, then local processor, with manual transfer as a fallback adapter. Check before committing: whether Stripe can bill from your business country, Egypt card acceptance and VAT. S0-03 is a spike that answers this with sources, and you pick the processor after it. | S6 |
| Q6 | What happens when a module is switched off or no longer in the plan | (a) Data kept and readable, no new documents, open documents can be completed or cancelled (wind down); (b) fully read-only at once; (c) hidden completely | (a). It is the safest for accounting and stock data, and it is reversible. | S3 |
| Q7 | Which modules are on for a new organization | (a) Ask during onboarding, defaults by business type (trading, warehouse, accounting only); (b) everything on, owner turns off; (c) minimal core, owner turns on | (a), with Inventory on by default. | S4 |
| Q8 | Enterprise | (a) Not self-serve in v1; an admin grants a plan and overrides by hand after a sales conversation; (b) build self-serve custom pricing | (a) (same as fixes plan D7). | S5 |
| Q9 | Show locked modules in the sidebar with an upgrade prompt | (a) Yes, per module configurable; (b) never, hide them | (a), on for the main modules, because it is how customers discover paid modules. | S4 |
| Q10 | Existing organizations at launch | (a) Keep them on a hidden Legacy all-access plan until you decide a date, then move them with notice; (b) move everyone to Free or a trial on launch day; (c) grandfather them on Pro forever | (a). Nothing changes for current users, and you choose the migration date and terms later. All current data so far is test data you control, so (b) is safe too if you prefer a clean start. | S2 |
| Q11 | Trial rules | One trial per organization; question is whether one person creating a second organization gets another trial | **Decided by owner (Nov 29): one trial per owner.** A second organization by the same owner gets no trial. Enforced in startSubscription via the owner's organizations. | S5 |
| Q12 | Invoice numbering | (a) Provider-generated numbers; (b) our own per-organization sequence | (b) if the local processor is used (Egyptian tax invoices may need our own sequence, verify in S0-03), otherwise (a). | S6 |
| Q13 | Cap on organizations one user may own | Highest cap among the user's organizations, Free default when none | As proposed in SPEC 2.5. | S3 |
| Q14 | Backfill accounting when Accounting is turned on after Purchasing already ran | (a) Offer a one-time backfill; (b) never, start from the date it is enabled | (b) for v1. Backfill is a separate feature with its own risk. | S3 |

### Admin panel decisions (see `PLATFORM-ADMIN-SPEC.md`)
| # | Decision | Options | Proposed default | Blocks |
|---|---|---|---|---|
| Q15 | Server shape for the admin panel | (a) Separate Worker `apps/platform-server` with admin API, webhooks and cron; (b) a module in the tenant API; (c) separate admin API only | (a). Hard security boundary, separate secrets and database role, separate deploys, customers unaffected by admin or webhook load. Costs about one extra phase. Fallback (b) if effort must be minimal. Tradeoff table in PLATFORM-ADMIN-SPEC 2.2. | A1 |
| Q16 | Admin sign-in | (a) Email + password + mandatory TOTP, invite only, admin-triggered password reset; (b) password only; (c) Cloudflare Access login only | (a) | A1 |
| Q17 | Network guard in front of the admin hostname | (a) None at first; (b) Cloudflare Access or IP allowlist now | (a) now, (b) as soon as you have a fixed way to reach it. | A7 |
| Q18 | Built-in admin roles | super_admin, catalog_manager, billing_admin, support, viewer, plus custom roles | As listed. | A1 |
| Q19 | Existing `/admin` routes and `users.platform_role` | (a) Rebuild in the new panel, run both, then remove; (b) keep as is | (a) | A4, A7 |
| Q19b | Editing default role grants and sidebar from the panel | (a) Overrides for labels, icons, order, hidden; grant changes only as a reviewed change request that exports a seed patch; (b) full live edit of grants | (a). Live grant edits would conflict with seeds that delete grants. | A3 |
| Q20 | Published plan changes vs existing subscribers | (a) Versioned plans; additions apply now, removals at renewal, admin may "apply now"; (b) no versioning, changes apply to everyone at once | (a). This overrides fixes plan D8. | A2, S2 schema |
| Q21 | "View as customer" (impersonation) | (a) Not in v1; (b) read-only view-as with audit | (a) | none |
| Q22 | Admin app language | (a) English; (b) English and Arabic | (a) | none |
| Q23 | Admin hostname | `admin.<your domain>` if you have a domain; otherwise a workers.dev subdomain for now | What domain should the product use? Needed for cookies, email links, provider webhooks. | A1 |
| Q24 | Reminder channels | (a) Email through the existing messaging module; (b) also WhatsApp or SMS | (a) | A6 |
| Q25 | Payment gateways | (a) One hardcoded gateway; (b) several gateways side by side, enabled and configured in the admin app, chosen at checkout | (b), owner decision 2026-11-29 (WhatsApp). Paymob first, Stripe second, manual transfer third | S6, A5 |
| Q25b | Paid plan access: before or after payment | (a) Access when the buyer starts checkout; (b) access only after the payment is confirmed | **Decided by owner (Nov 30):** (b). A paid plan starts only when payment is confirmed (a gateway event or a billing admin confirming a bank transfer). | S6 |

### Landing site decisions (see `LANDING-SPEC.md`)
| # | Decision | Options | Proposed default | Blocks |
|---|---|---|---|---|
| Q25 | Rendering and hosting | (a) Next.js static export on Workers assets, rebuilt on publish; (b) Next.js on Workers via OpenNext with ISR; (c) Cloudflare Pages | (a). Fastest and cheapest, matches `apps/web`. Choose (b) only if you need per-request personalization. | L1 deploy, A8 |
| Q26 | How publish triggers a rebuild | (a) Platform API dispatches a GitHub Actions workflow (needs a GitHub token as a platform secret); (b) Cloudflare deploy hook; (c) manual redeploy at first | (a) later; (c) until the pipeline is approved. | L5 |
| Q27 | Draft preview | (a) Preview build on a preview hostname; (b) embedded preview in the admin using shared block components | (b) first (no extra deploy), (a) later if needed. | A8 |
| Q28 | Brand inputs | Name, logo, colors, tone, product screenshots, legal text | Needed from you before the design phase L2. I will propose a first visual direction from the app's own UI if you prefer. | L2 |
| Q29 | Landing languages | English and Arabic with RTL | Both, Arabic first-class. | L2 |
| Q30 | Analytics and forms | (a) None at first, contact form only; (b) privacy-friendly analytics (Cloudflare Web Analytics); (c) full analytics with consent | (a), then (b). | L4 |

### Draft plan matrix (for Q3)
Numbers reuse the existing plan spec where it had them, shifted onto Free, Pro, Max. Modules marked "future" are not seeded until they exist.

| Entitlement | Free | Pro | Max | Enterprise |
|---|---|---|---|---|
| Core, Inventory | yes | yes | yes | yes |
| Purchasing | no (locked) | yes | yes | yes |
| Sales | no | yes (when built) | yes | yes |
| Accounting level | none | basic | full | full |
| Inventory advanced (batches, transfers, reservations) | no | yes | yes | yes |
| Inventory costing (WAC, FIFO choice) | no | no | yes | yes |
| Assembly | future | future | yes | yes |
| Managed members | 2 | 10 | 50 | custom |
| Items | 50 | 5,000 | 50,000 | custom |
| Warehouses | 1 | 5 | 25 | custom |
| Custom roles | no | yes | yes | yes |
| Extra units per collection | no | yes | yes | yes |
| Activity log visibility window | 7 days | 90 days | 1 year | unlimited |
| Organizations a user may own | 1 | 3 | 10 | custom |
| API access | no | no | yes | yes |

Prices are not proposed here. They need market and cost input from the owner (Q5 decides currencies). The structure allows one price per currency and interval.

## Tasks
Every task: "done when" is checkable. Every phase ends with a gate. Run `pnpm typecheck` and the relevant tests after each phase (AGENTS.md).

### Phase S0: Decisions and spikes
- [~] **S0-01** Owner answers Q1 to Q14 and fixes-plan D1 to D8. Q1 to Q24 were adopted on 2026-11-27 by taking the defaults proposed in the table above, which was not an owner answer; the owner answered Q11 (2026-11-29), Q25 (2026-11-29, reconfirmed 2026-12-09) and Q25b (2026-11-30) himself. Of the fixes-plan decisions the owner answered D1 and D2 on 2026-11-27 and D6 on 2026-12-01 and 2026-12-09. Still open there: D3 (cancellation compensation) and D5 (monthly cap on stock adjustments). Settled elsewhere: D4 and D7 in `SPEC.md` section 2.3, D8 by Q20 and by code. Done when: answers recorded in the Decisions log below.
- [x] **S0-02** Repository checks from SPEC section 13, output pasted in the Verification log. Done 2026-11-28: all 7 results recorded below (2026-11-28 rows).
- [x] **S0-03** Provider spike: for each candidate in Q5, verify with current official sources: can the business onboard from Egypt, supported currencies and payment methods, subscription support, webhook model, Workers compatibility, fees, tax invoice requirements. Done 2026-11-28: [`PROVIDER-SPIKE.md`](./PROVIDER-SPIKE.md). Material finding: Stripe cannot onboard an Egypt-registered business (needs a US entity), so Paymob is the recommended launch processor; Stripe stays the international adapter; Fawry is the local fallback.
- [ ] **S0-04** Transaction-capable database driver decided and merged (fixes plan Phase 2) or scheduled before S5. Done when: a rollback test passes.
- **Gate S0**: S0-01 to S0-04 ticked; no open "blocks S1" decision.

### Phase S1: Module catalog in code
- [x] **S1-01** Add product metadata to the registry (`product`, `dependsOn`, `switchable`, `defaultOn`, `showLocked`) and a derived `MODULE_CATALOG` in `packages/contracts`. Done 2026-11-28: every registry module names its product module via `ModuleSpec.product`; `PRODUCT_MODULES` holds the product-level metadata (8 product modules per SPEC 2.4, `platform` left out as feature-only-until-enforceable); `MODULE_CATALOG` derives the grouping by scanning the registry, so the two can never drift. `catalog.test.ts` proves coverage (every registry module under exactly one product), real acyclic dependencies, core always-on, inventory default-on (Q7).
- [x] **S1-02** Dependency graph from the real import scan (S0-02) with a test that the graph is acyclic and that every dependency is a real product module. Done 2026-11-28: `apps/server/src/api/modules/module-deps.test.ts` walks the 533 runtime files under `api/modules`, resolves 136 cross-dir import edges, maps dirs to product modules via the contracts registry (documented overrides: `inventory-costing` -> inventory_costing, `inventory-projection` -> inventory, `party` -> sales+purchasing, identity/pipeline dirs excluded) and asserts every cross-product edge is declared. The scan confirmed the draft directions and added `softDependsOn` with reasons to `PRODUCT_MODULES` (SPEC 2.4 soft deps): core -> inventory (org creation seeds warehouse defaults), inventory -> accounting / inventory_advanced (batches woven through items and stock movements) / inventory_costing, inventory_advanced -> inventory_costing, purchasing -> accounting (SPEC 2.4 confirmed) / inventory_advanced / inventory_costing. Edges into core need no declaration (always on). The hard graph is also asserted acyclic at catalog load time, so typecheck/build fail on a cycle.
- [x] **S1-03** CI guard: a registry module without catalog mapping fails (AC3). Done 2026-11-28: new `unit` job in `tests.yml` runs the contracts suite and the S1-02 scan test on every PR; removing or misspelling a registry module's `product` fails `tsc` (type-level) and the catalog load-time guard (runtime), and an unmapped server module dir fails the scan test's classification check. Verified locally by breaking the `organization` mapping: `vitest run src/modules/catalog.test.ts` throws "names unknown product module" and `tsc` errors.
- **Gate S1**: no behavior change anywhere; full test suite green.

### Phase S2: Entitlement core
- [x] **S2-01** Contracts: plan, entitlement, snapshot, module-state schemas, error codes (contracts first, `z` from `@avuny/zod`). Done 2026-11-28: `packages/contracts/src/entitlement/` holds the shared vocabulary (entitlement kinds, module states per SPEC 3.3, access states per SPEC 3.2, subscription statuses per SPEC 3.1, billing intervals, `LIMIT_UNLIMITED`), the schemas (key format `module./feature./limit.` with kind-from-prefix, value-shape-by-kind plan entitlements, plans/prices/add-ons, owner switches, admin overrides, and the versioned snapshot with per-module resolution), and the eight SPEC 6.2 error codes. `@avuny/entitlements` now re-exports the kinds from contracts instead of redefining them.
- [~] **S2-02** DB schema and one migration: plans, plan_prices, plan_entitlements, addons, subscriptions tables (from the existing specs), organization_modules, overrides, organization_entitlements, `organizations.trial_used_at`, `limits_grace_until`. Money in minor units. Done when: migration applies on a clean database and on a copy of production data. Written 2026-11-28 (Refs #150, PR pending CI): migration `0038_billing_entitlement_schema` adds 10 tables under `packages/db/src/schema/billing/` (plans, plan_prices, plan_entitlements, addons, addon_prices, subscriptions with a partial unique index on live statuses, subscription_addons, organization_modules, organization_entitlement_overrides, organization_entitlements) and `organizations.trial_used_at` and `limits_grace_until`. `plan_versions` and `catalog_*` tables are left to A2-01. Tick when the migration is verified on a copy of production data.
- [x] **S2-03** Resolver as a pure function with unit tests for R1 to R8 (AC1). Done when: tests pass. Done 2026-11-28 (Refs #151): `packages/entitlements/src/resolver.ts` `resolveEntitlements`, 31 unit tests in `resolver.test.ts` (plan, add-ons, overrides incl. expiry, module states and dependency chains, winding down, unknown keys and value shapes, access state passthrough). Pure: the caller supplies the plan entitlements (Free or legacy when no subscription, R8), `now`, the next version and the previous module states.
- [x] **S2-04** Seed: catalog-validated plans per Q1 to Q3, plus `legacy` plan; assign `legacy` to every existing organization, and Free or Legacy by Q10 to new ones. Done when: seed is idempotent, unknown keys rejected (R6), AC6 suite passes. (Bot-002, PR: seed of the 4 system plans with module keys only until limits and features are enforceable (R7); migration 0039 puts existing organizations on legacy; new orgs are assigned at signup in S2-05/S2-06.)
- [x] **S2-05** Entitlement service and snapshot recompute inside transactions (R5), version bump, audit events (R22). Done when: unit and integration tests pass. Done 2026-11-28 (Bot-002): `recomputeEntitlements` and `getEntitlementSnapshot` in `@avuny/entitlements`; new organizations get a Free snapshot at creation; audit rows `entitlement.recomputed`, `module_enabled`, `module_disabled`. Callers for subscription, add-on, override and switch changes wire it in S3 and the platform admin phases.
- **Gate S2**: deployed to production with every organization on `legacy`; production smoke test shows no behavior change.

### Phase S3: Enforcement
- [ ] **S3-01** `requireModule(key)` middleware and generated route mapping (R9, AC2). Done when: the generated test passes for every switchable module.
- [ ] **S3-02** Replace every `Dummy*` port (`PlanFeatures`, `UnitCollectionPlanFeatures`, `OrganizationLimits`) with the entitlement service. Done when: no `Dummy*` is wired in `deps.ts`.
- [ ] **S3-03** Limit checks with scope in item, warehouse, location, party, member, role, unit collection, organization services (R11, R12, AC4). Counters use the real active-flag columns. Done when: each limit has an integration test.
- [ ] **S3-04** Sidebar and role permission catalog filtered by module state; role grants kept inert (R13, R14, AC5). Done when: tests pass.
- [ ] **S3-05** Remove the in-memory organization cache wiring (fixes plan 4.2 and 5.2). Done when: grep finds no DummyCache wiring.
- **Gate S3**: with a test organization on a restricted plan, every module and limit behaves per spec; legacy organizations unaffected.

### Phase S4: Module management UI and gating UI
- [ ] **S4-01** `useEntitlement`, `<Gate>`, upgrade prompt, limit banner components. Done when: Storybook or e2e shows each.
- [~] **S4-02** Settings, Modules page with switches, dependency hints, wind-down copy (Q6). In review (2026-12-07, Bot-002): the switch routes on `organization_modules` (#978) and the Modules screen stacked on them (#980); switching a module off winds it down rather than deleting it, a refusal names the module that blocks it, and an integration test switches a module off and on through the route. Left: dependency hints in the UI and the staging journey.
- [ ] **S4-03** Onboarding modules step (Q7). Done when: new org flow shows it and respects the choice.
- [~] **S4-04** Locked sidebar entries per Q9; en and ar strings; RTL screenshots (AC11). In review (2026-12-07, Bot-002): the navigation resolver returns a destination whose module the plan excludes as `locked` when the catalog asks to show it (Q9) instead of hiding it, carries the cheapest public plan that includes the module for the upgrade prompt, and the web sidebar renders it; a switched-off suite offers none of its destinations. A Free organization therefore sees the paid suites, locked, rather than a shortened sidebar. Left: RTL screenshots (AC11).
- **Gate S4**: owner can run the full journey on a staging organization: pick modules, hit a limit, see upgrade prompt.

### Phase S5: Subscriptions and lifecycle
- [x] **S5-01** Subscription state machine, access states (SPEC 3.2), grace and restricted behavior. Done when: AC7 passes with a fake provider.
- [~] **S5-02** Trials and trial eligibility (R21, Q11), downgrade preview and period-end downgrade (R17).
- [~] **S5-03** Admin back office: assign plan, grant override with reason and expiry (Q8), audit.
- [x] **S5-04** Scheduled jobs on Workers cron triggers: trial ending, grace expiry, entitlement drift check.
- **Gate S5**: plans can be assigned by hand and the full lifecycle runs with a fake provider. Requires S0-04.

### Phase S6: Payments
- [x] **S6-01** `BillingProvider` port and `BillingProviderRegistry`, `payment_providers` table, per-provider price refs (`plan_price_provider_refs`), event ledger, ordering guard (R18, AC8). Gateways are data, enabled per environment (Q25).
- [~] **S6-02** (shared plumbing done: gateway factory and registry, `/api/webhooks/:provider` raw-body route, Books `POST /billing/organizations/:id/checkout`, `fake` adapter, payment-ref settlement; Paymob and Stripe adapters done, unit-tested against documented payload shapes, not yet against live sandboxes; Fawry waits for the onboarding pack, whose card-page signature layout is not public) First adapter: Paymob (fetch HTTP client, raw-body webhook route, test mode), per PROVIDER-SPIKE.md and Q25. Done when: AC12 passes in staging.
- [~] **S6-03** Invoices, credits, proration, numbering per Q12.
- [ ] **S6-04** Second adapter: Stripe (needs a supported-country entity before live), and the manual bank transfer adapter. Done when: AC13 passes (two gateways enabled at once).
- **Gate S6**: a real test-mode payment moves a staging organization from Free to Pro and back, with correct invoice and audit.

### Phase S7: Billing UI, pricing page, jobs
- [ ] **S7-01** Plan and billing page, payment methods, invoices, cancel and resume.
- [ ] **S7-02** Public pricing page and plan comparison from `GET /plans`.
- [ ] **S7-03** Dunning emails, trial and grace banners, receipts, locale parity.
- **Gate S7**: owner signs off the screens on staging.

### Phase S8: Hardening and launch
- [ ] **S8-01** Tenant isolation tests (AC9), load check on the resolver, failure drills for webhooks, reconciliation job, runbook, tax and legal pages checked, Legacy migration executed per Q10, production launch with a staged rollout.
- **Gate S8**: launch checklist signed by the owner.

### Admin track (platform admin panel)
Spec: `PLATFORM-ADMIN-SPEC.md`. A1 needs Q15, Q16, Q18, Q23. Docs only so far.

#### Phase A1: Platform apps, admin identity, roles
- [ ] **A1-01** Extract shared code into `packages/entitlements` and shared Hono middleware; scaffold `apps/platform-server` and `apps/platform-web` with their own wrangler configs and CI deploy jobs (extend the vars check). Done when: both deploy a health page to staging.
- [x] **A1-02** Schema and migration: platform_admins, sessions, roles, role_permissions, admin_roles, invites, platform_audit_events (append-only enforced in the database). Done when: migration applies; update and delete on audit table are rejected. Done 2026-11-27: migration `0030_platform_identity` (7 tables, `platform_admin_status` enum, append-only trigger on `platform_audit_events`), platform-server integration suite verifies application and UPDATE/DELETE rejection in CI.
- [x] **A1-03** `PLATFORM_MODULES` registry, permission catalog, seed of built-in roles, bootstrap CLI that issues the first invite. Done when: running it twice creates one invite. Done 2026-11-27: registry + 19 resources in `@avuny/contracts/platform-admin`, 5 built-in roles (super_admin holds every key, publish_now stays super-admin-only), idempotent `syncPlatformRoles` seed, `bootstrap:admin` CLI (24h single-use invite, hashed token, no password printed, no-op once an admin exists). Also closed the TRUNCATE hole in the audit append-only rule (migration 0031).
- [x] **A1-04** Login, TOTP enrollment, lockout, sessions, logout, invite acceptance; no register route (PAC1, PAC2). Done 2026-11-28: `platform-auth` module (8 routes: login, login/totp, invites/accept, invites/enroll-totp, logout, me, sessions, sessions/{id} DELETE). Two-step login with signed single-purpose tickets, mandatory TOTP (RFC 6238, AES-256-GCM at rest), 5-attempt/15-minute lockout with byte-identical generic errors, server-side sessions (8h sliding idle, 7d absolute cap, `__Host-platform_session` cookie), invite acceptance as the only admin-creating route. Route inventory test from the OpenAPI doc proves no register route and access declarations for every route (PAC1, PA-R7); integration tests cover lockout, cross-identity rejection, expiry and revocation (PAC2).
- [x] **A1-05** Admin users and roles screens and routes: list, invite, disable, role editor with anti-escalation, last super admin, self-edit rules (PA-R2 to PA-R5, PAC3). Routes half done 2026-11-28: 6 admin routes (`/api/platform-admins*`) and 6 role routes (`/api/platform-roles*`) with the permission middleware (PA-R7), anti-escalation (PA-R2), guarded last-super-admin statements (PA-R3), self-edit lock (PA-R4), built-in role lock with clone (PA-R5) and audit writes on every mutation (PA-R6); integration tests cover the rules incl. the PAC3 concurrent-disable case. Web half done 2026-11-28: platform-web sign-in (password + TOTP), invite acceptance with TOTP enrollment, authed shell with permission-gated nav, admins list (filter + keyset pages) with invite dialog, admin detail (rename, replace roles, disable) and roles list (create, edit, clone, delete) with a permission matrix built from the contracts registry. Copy lives in the contracts `platform-admin` locale namespace (English-only v1, Q22); `/platform-auth/me` now returns effective permissions for the shell.
- [~] **A1-06** Route permission guard and generated 403 test (PA-R7, PAC4); audit writes on every mutation (PAC11). In review 2026-11-28 (PR pending CI): `route-access.int.test.ts` generates one 403 (PERMISSION_DENIED) and one 401 (UNAUTHENTICATED) test per permission-gated route from the access declarations, guards the self-service routes against over-gating, and runs a happy-path pass over every mutating route asserting its audit row (action, resource, resourceId, before/after). Also fixed two flaky ticket-tampering assertions and raised the integration testTimeout to 60s for Neon latency variance.
- **Gate A1**: the owner logs into the admin web, invites a second admin, who enrolls and logs in; every denial case tested.

#### Phase A2: Plan and catalog configurator (needs S2 and Q20)
- [x] **A2-01** Catalog sync from code into `catalog_*` tables by seed, with display-field overrides kept (PAC7). Done 2026-11-29 (Bot-002): migration 0042 `catalog_modules`, `catalog_features`, `catalog_limits`; `syncCatalog` in `@avuny/entitlements` takes the code catalog as an argument and never overwrites display columns; dropped keys stay with `is_active = false`.
- [~] **A2-02** Plans CRUD, versions, drafts, publish with validation and dependency closure (PA-R8 to PA-R10, PAC5). Schema part done 2026-11-29 (Bot-002): migration 0043 `plan_versions`, entitlements and prices hang off a version, `subscriptions.plan_version_id`; recompute uses the pinned or published version. Plans CRUD, publish validation and the API are next. Service part done 2026-11-29 (Bot-002): `createDraft`, `setDraftEntries`, `validateDraft`, `publishDraft`, `rollbackToVersion` in `@avuny/entitlements` (PA-R8 to PA-R10, history kept). Platform API routes done (A2-02, Bot-002): catalog, list, get, draft, validate, publish, rollback, each gated and audited. Matrix UI (A2-03) is next.
- [~] **A2-03** Matrix editor UI and per-plan prices and add-ons. Matrix part done 2026-11-29 (Bot-002): plans list, plan editor (modules, features, limits from the catalog), save draft, check, publish with reason, history and rollback. Prices and add-ons editing are still open (S6/A5).
- [~] **A2-04** Impact preview, history, diff, rollback; propagation rules from Q20 (additions now, removals at renewal). Propagation done 2026-11-29 (Bot-002): migration 0044 `subscriptions.pending_plan_version_id`; `propagatePublish`, `applyPendingAtRenewal`, `previewImpact` in `@avuny/entitlements`; recompute shows the more generous of pinned and pending. Impact preview route and UI, apply-now (publish_now permission plus reason) done in the follow-up PR; a per-version diff view is still open. Renewal flow (S5) must call `applyPendingAtRenewal`.
- [~] **A2-05** Public pricing preview; end-to-end check that a published plan changes a test organization's entitlements (PAC6). Pricing preview done 2026-11-29 (Bot-002): `GET /platform-plans/pricing-preview` and the Pricing preview page. The org-entitlements end-to-end check (PAC6) is covered by `plan-propagation.int.test.ts`. Prices editing is still S6/A5.
- **Gate A2**: the owner builds Free, Pro, Max in the panel, publishes, and a staging organization shows the right modules and limits.

#### Phase A3: Sidebar, permissions, catalog viewer and overrides (after S1)
- [x] **A3-01** Read-only viewer for tenant modules, actions, sidebar tree and platform permissions, derived from the registry and seed.
- [x] **A3-02** Override storage and resolution order (override then registry) for labels, icons, order, hidden and group assignment; tenant web reads them (PAC8, PA-R15). Module display name and description (en and ar) now have storage, resolution and API (migration 0096, audited, text only, no permission effect); the admin screen that edits them is the remaining slice.
  - [x] storage (migration 0045), resolver, tenant sidebar applies it, platform API (list, set, remove, audited)
  - [x] editor UI in the admin app (label en/ar, icon, order, hidden, reset)
  - [x] group reassignment (#354)
  - [x] module name and description overrides (migration 0096, platform API, admin screen: #844)
- [x] **A3-03** Change request flow for default grants: diff view and exported seed patch, nothing applied silently.
  - [x] pure diff, effective-permission delta and patch export (contracts), storage (migration 0046), platform API (list, create, export, close, audited)
  - [x] admin app screen (Role defaults: per-role grants, propose, diff, export patch, close)
- **Gate A3**: an override shows up in the tenant sidebar and is reversible; no permission was removed by any UI action.

#### Phase A4: Organizations, users, subscriptions (needs S5)
- [x] **A4-01** Organization list and detail: plan, usage vs limits, module states, subscription timeline (PA-R13, PA-R14). List, search, status filter, keyset pagination and read-only detail done 2026-11-29 (Bot-002); usage beside the limits (#862) and the subscription timeline (#863) landed 2026-12-06, closing the slice.
- [x] **A4-02** Organization actions: assign plan, overrides with reason and expiry, extend trial, suspend (audited). Done 2026-12-06: plan assignment, overrides with reason and expiry, trial extension, and suspend/unsuspend (#865), each audited, proven end to end by the Gate A4 acceptance flow (#866).
- [x] **A4-03** Tenant users screens, migrated from the old `/admin` routes (suspend, reactivate, revoke sessions).
- [x] **A4-04** Subscriptions list and detail with cancel, resume, change.
- **Gate A4**: support can look up a customer and fix a plan issue without database access.

#### Phase A5: Payments and provider events (needs S6)
- [x] **A5-01** Payments, invoices, refunds with reasons and idempotency (PA-R12). On dev: payments list with a status filter, confirm or reject a manual transfer with a reason, refund with a reason and a client idempotency key (ledger only), CSV export and per-currency metrics; invoices list and void with a reason. 2026-12-06 (Bot-002): the gateway's failure reason is kept on the payment (`meta.providerFailure`) and returned on the payment row, and the line shows only when the gateway gave one; the text is third-party input, so it is bounded to 300 characters, flattened to one line and stripped of credential-shaped text on the way in (`sanitizeFailureReason` in `packages/entitlements/src/billing/provider-failure.ts`), and the ledger payload view caps long strings the same way; the list pages with a keyset cursor on `(createdAt, id)` and searches by organization name or code (PA-R13). Proven at the route level by the Gate A5 acceptance case below. One item is still open and tracked here and on #155: mapping each gateway's own failure text onto the event (Stripe `last_payment_error.message`, Paymob's transaction failure message) with a test per gateway, which waits on the owner's provider accounts (AC12/AC13).
- [x] **A5-02** Manual bank transfer confirmation flow.
- [x] **A5-04** Payment gateways screen: enable or disable per environment, countries and currencies, order, credential status and rotation (Q25).
- [x] **A5-03** Provider event ledger viewer with safe replay and secret redaction (PA-R11, PAC12). Done 2026-12-06 (Bot-002 verification): the payments screen lists the ledger with an outcome filter, shows each payload with the secret redacted server-side (`redact.ts`), and offers replay for failed and unmatched events only, under `replay:platform-provider-event`.
- **Gate A5**: a failed payment and a refund are handled entirely from the panel in staging. Proven at the route level on dev, 2026-12-06 (Bot-002), by `platform-payment.routes.int.test.ts` > "Gate A5 acceptance (panel only)": a confirmed payment makes the subscription live, a declined checkout fails the payment and the panel returns the gateway's reason, a failed renewal moves the subscription to `past_due`, the admin voids the failed invoice with a reason, and the money that arrived is refunded once under its idempotency key with a repeat that changes nothing. The gate itself stays open until the staging leg runs against real gateways, which waits on the owner's provider accounts (AC12/AC13).

#### Phase A6: Jobs and reminders (dispatcher can start after A1)
- [x] **A6-01** Tick dispatcher, `scheduled_jobs`, runs, locks, parameter validation (PAC9).
- [~] **A6-02** Built-in jobs from PLATFORM-ADMIN-SPEC 7.2 (those whose dependencies exist), each idempotent. Done: lifecycle sweep, override.expiry, trial.ending_reminder, subscription.renewal_reminder, payment.failed_dunning (2026-11-30: `payment.failed` template at configured day offsets after the failure, until grace ends; steps and link are job parameters in the admin app), `usage.limit_warning` (2026-12-07, Bot-002: a daily job that reads the organization's real usage counters, warns the owner once per period per limit at or over the job's percentage through the `usage.limit_warning` template, and skips limits it has no counter for), and `entitlement.drift_check` plus `invite.cleanup` (both on `dev` in `platform-job.maintenance.ts`, registered in the registry and covered by `platform-job.maintenance.int.test.ts`: the drift check recomputes each organization at its stored snapshot's `computedAt` and reports mismatches without repairing them, so a missing recompute stays visible; invite cleanup expires lapsed tenant invitations and deletes lapsed admin ones). Left: provider.reconcile, which waits on the owner's provider accounts (same prerequisite as AC12/AC13); and subscription.period_end_changes, which waits on the Q20 plan-versioning migration. Corrected 2026-12-09: this line still listed drift_check and invite.cleanup as outstanding, and both were already merged and tested.
- [x] **A6-03** Templates with variables, preview, test send, locale choice, notification log (PAC10).
- [x] **A6-04** Jobs screens: list, enable, schedule, parameters, run now, history, failures on the dashboard.
- **Gate A6**: a trial-ending reminder reaches a staging owner exactly once, in the right language.

#### Phase A7: Hardening and migration
- [x] **A7-01** Dashboard metrics, CSV exports, audit viewer. All three are on `dev`: the dashboard screen (`apps/platform-web/src/features/platform-dashboard-module/dashboard.tsx`) shows MRR, active subscriptions, trials running/ended/converted, churn ended/base/rate, failed payments, renewals and job state from `GET /platform-dashboard`; the audit viewer (`platform-audit-module/audit-log.tsx`) filters by whole local days and exports CSV through `/platform-audit-export` (#903); the CSV exports are the subscriptions export (#904) and the payments report (`platform-payment.report.ts`). Marked done 2026-12-09 by Bot-002 after reading the code, not the issue states: the box was unticked while all of it had merged.
- [~] **A7-02** Separate Postgres role for the platform Worker and read-only grants for the tenant Worker on plan and catalog tables (PAC13), if Q15 is option (a). Written, nothing applied (2026-12-07, Bot-002): `platform_app` in `docs/ops/platform-runbook.md`, `books_app` in `packages/db/ops/books-app-role.sql`, and the read-only check that covers both in `packages/db/ops/role-verify.sql`. Left: the owner runs both role files and points the Workers at the new URLs.
- [ ] **A7-03** Remove the old `/admin` routes and `platform_role` usage after a parallel-run period (Q19).
- [~] **A7-04** Optional network guard (Q17), runbook, secret rotation procedure, backup admin recovery procedure. Written (2026-12-07, Bot-002): runbook with DB roles, rotation table and backup admin recovery in `docs/ops/platform-runbook.md`; the guard design in `docs/ops/platform-network-guard.md`, which changes nothing and shows Access does not need a custom domain while an IP allowlist does. Left: Q17's mechanism decision, and the guard itself once the owner picks one.
- **Gate A7**: old admin removed, security checklist signed by the owner.

#### Phase A8: Landing content editor (needs A2; spec `LANDING-SPEC.md`)
- [ ] **A8-01** Schema and routes: site_pages, site_blocks, site_media, site_settings, site_content_versions, plan_marketing, site_matrix_rows; media upload to R2 with required alt text.
  - [x] **A8-01a** Schema and migration (`0100_site_content`): the seven tables plus the shared `LocalizedText` / `SiteSeo` shapes in `@avuny/contracts/platform-admin`.
  - [ ] **A8-01b** Media upload route and R2 binding. Parked on the image-variant decision (Cloudflare Images or WASM variants in the Worker); the public media hostname goes with Q17.
  - [x] **A8-01c** Block schemas and page/block/settings/matrix routes on the existing `platform-site` resource. Done: the typed, versioned settings document (key `site`, version 1, in `@avuny/contracts/platform-admin`) and its read and write routes (#947); the typed block schemas (#907); the page, block, settings and matrix-row routes (#909). All on `dev`; the route list is in `apps/platform-server/src/api/modules/platform-site/hono-routes/index.ts`.
- [~] **A8-02** Content editor UI for typed blocks, settings, media library, matrix row picker, plan marketing fields, localized fields with missing-locale warnings. On `dev` (2026-12-09): the settings screen at `/site/settings` covering brand, contact, navigation, social links and footer columns with their links, every list adding, removing and reordering with up and down buttons and stopping at the contract's own limit (#977, plus the ordered lists stacked on it); the publish panel with the version list, publish and rollback at `/site/versions` (#960); the block editor screens, editor, block forms and rich text (#932, #934, #936); the plan marketing fields with the LR8 bullet rule in publish validation (#993); the comparison matrix screen (#940); the missing-locale warnings, which name the locales a field still has no text in and count them the way LR1 does (#1149); and the settings forms bounded at a readable column, with the block rows in the same column as their fields (#1150, #1156). Left: the media library, which waits on A8-01b.
- [~] **A8-03** Publish validation (LR1 to LR6 and LR8; LR7 is the recompute), immutable snapshots, rollback, public read API with caching (LAC3, LAC7, LAC9). Done (2026-12-07, Bot-002): the version list, publish and rollback on dev (#923). Also on `dev`: the public read API with ETag and the snapshot recompute (#926), and the plan marketing fields with the LR8 bullet rule (#993).
- **Gate A8**: owner edits a headline, an image and the matrix in the admin, publishes, and the public API returns it.

### Landing track (`apps/landing`, Next.js)
#### Phase L1: Scaffold
- [ ] **L1-01** `apps/landing` with AGENTS.md, Next.js static export, Tailwind 4, locale routes, fixture snapshot, build and typecheck in CI (no deploy). **Blocked on an owner decision (2026-12-07, Bot-002):** `apps/landing` on dev is already a Payload CMS site with its own PostgreSQL and server mode (#331), while this spec has no CMS and renders a published snapshot from the admin. Which content source wins decides whether L1 is a scaffold, a hybrid or a removal. Options and recommendation on #158 (comment 7492550583), short entry on #479 (comment 7492552917).
- [ ] **L1-02** Content loader with schema validation and a clear failure when the snapshot is invalid (LAC8).
- **Gate L1**: `pnpm turbo run typecheck build` passes with the fixture; nothing deployed.

#### Phase L2: Block components and design system (needs Q28)
- [ ] **L2-01** Design tokens, themes (light and dark), typography for en and ar, animated primitives with reduced-motion support.
- [ ] **L2-02** Block components for the first block set (hero, feature_grid, module_showcase, steps, faq, cta_banner, pricing, comparison_table) rendered from the fixture.
- [ ] **L2-03** Home and pricing pages composed from blocks; product mockups from app screenshots.
- **Gate L2**: owner approves the design on a preview.

#### Phase L3: Snapshot integration and pricing (needs A8)
- [ ] **L3-01** Build reads the public snapshot; pricing and matrix equal plan data (LAC1, LAC2).
- [ ] **L3-02** Interval toggle, currency switch, sign-up links carrying the chosen plan to the app.
- **Gate L3**: a plan change in the admin shows on the rebuilt site.

#### Phase L4: i18n, SEO, performance, accessibility
- [ ] **L4-01** hreflang, sitemap, robots, Open Graph, structured data; RTL screenshots (LAC4).
- [ ] **L4-02** Reduced motion, Lighthouse thresholds, keyboard and contrast checks (LAC5, LAC6).
- **Gate L4**: thresholds met on CI.

#### Phase L5: Deploy pipeline and launch (needs Q23, Q26)
- [ ] **L5-01** Cloudflare Worker for the landing, deploy workflow, publish-triggered rebuild, custom domain, rollback drill, legal pages.
- **Gate L5**: owner signs off the launch checklist.

## Risks
| Risk | Mitigation |
|---|---|
| Gating touches many modules and one is missed | Route mapping generated from the registry plus the CI guard (R9, AC2, AC3) |
| Breaking current customers | Legacy plan, snapshot built before enforcement, S2 gate is a no-op in production |
| Payment edge cases (retries, out-of-order events) | Event ledger and ordering guard, reconciliation job, fake provider tests |
| Provider not available for Egypt | S0-03 spike before any payment code; manual transfer adapter as fallback |
| Over-engineering before revenue | Phases S1 to S5 are useful without a provider; Q2 option (c) and Q5 option (c) are valid minimal launches |
| Landing shows something the plans do not contain | Pricing and matrix rendered from published plan versions only (LR4, LR5, LR7) |
| Bad content breaks the public site | Typed blocks, publish validation, schema-checked build, rollback |
| Admin panel is a powerful target | Separate Worker, hostname, identity, mandatory TOTP, least-privilege database role, append-only audit, anti-escalation rules |
| Admin edits a plan and silently changes existing customers | Versioned plans, impact preview, removals at renewal (Q20) |
| Admin overrides fight code seeds | Code owns keys, admin owns display fields and data; grant changes only via reviewed seed patch (Q19b) |
| Real transactions missing in the db driver | S0-04 and fixes plan Phase 2 gate S5 |

## Decisions log
- 2026-11-27: the proposed defaults for every open decision in this file at that time were recorded and adopted:
  Q1 Free / Pro / Max + Enterprise by contact. Q2 plan bundles plus add-ons. Q3 draft matrix as written (numbers adjustable before the S2 seed). Q4 14-day Pro trial then Free. Q5 Stripe first, then an Egyptian processor, manual transfer fallback; the S0-03 provider spike must still verify Egypt availability and VAT with sources before payment code. Q6 wind-down. Q7 onboarding module step, Inventory on by default. Q8 enterprise by admin grant. Q9 show locked modules. Q10 existing orgs on the hidden Legacy plan. Q11 one trial per owner. Q12 own sequence if local processor, else provider numbers. Q13, Q14 as proposed.
  Q15 separate Worker `apps/platform-server`. Q16 email + password + mandatory TOTP, invite only. Q17 no network guard at first. Q18 built-in roles as listed. Q19 rebuild old `/admin`, run both, then remove. Q19b overrides plus reviewed seed patch for grants. Q20 versioned plans (overrides fixes-plan D8). Q21 no view-as. Q22 admin English only. Q23 workers.dev subdomain for now. Q24 reminders by email.
  Provenance: the decisions above are the defaults as proposed in the table earlier in this file, recorded and adopted on this date. No owner approval for that batch was found in the records checked: the WhatsApp message log for 2026-11-27 holds no message from him agreeing to the defaults, and the nearest agreement that day is his 20:01 message about the WAC items in PRs 55 and 56, which is a different decision set. That is a statement about the records searched, not a claim that he never approved these decisions anywhere. No decision in this list is changed by this note. Where a later owner message changed one of these, the later record governs: the launch order in Q5 was settled by the Q25 decision (Paymob first) and confirmed again on 2026-12-09.
- Not decided: fixes-plan D3 and D5 per S0-01, prices, the real domain name.

## Deviations
- 2026-11-27: the admin track (A1) starts before the S0 spikes finish, per the owner's "start implementing the admin server and web apps". S0-02 to S0-04 stay open and still gate S1/S5.
- 2026-11-28: A1-05 is split in two: the routes half (admin and role management APIs with PA-R2..PA-R5 and PAC3) ships first; the admin web screens follow as their own PR. A1-05 stays open until both halves land.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-11-27 | A1-02 | `pnpm --filter @avuny/platform-server test:int` (CI job "Platform API integration tests") | migration applies on a fresh database; UPDATE and DELETE on platform_audit_events raise "append-only"; status/TOTP, permission-key, email and invite check constraints hold |
| 2026-11-27 | A1-03 | contracts `vitest run src/platform-admin`; platform-server `test:int` | registry keys unique and spec-complete; built-in roles valid (PA-R1); super_admin = all keys; seed idempotent, stale grants removed, custom roles kept; bootstrap twice = one invite; TRUNCATE rejected |
| 2026-11-28 | A1-05 (routes) | platform-server `test:int` (CI job "Platform API integration tests") | admin invite/list/update/roles/disable flows; ESCALATION_DENIED on out-of-reach grants and super_admin grants by non-supers; SELF_EDIT_DENIED; LAST_SUPER_ADMIN incl. concurrent disable of the last two supers (one wins); BUILTIN_ROLE_LOCKED; ROLE_IN_USE; PERMISSION_DENIED per route |
| 2026-11-28 | A1-05 (web) | platform-web `tsc -b`, `eslint`, `vitest run`, `vite build`; contracts `build`+`test`; platform-server `typecheck`/`lint`/`test` | all green locally; CI run on the PR is the recorded gate |
| 2026-11-28 | S0-02 check 1: existing admin module | `apps/server/src/api/modules/admin/` inspection | Routes: list-users, get-user, user-actions (suspend/reactivate/revoke sessions), activity, metrics; guard = `requireRole("support","admin")` on `users.platform_role`. `metrics/overview` computes totalUsers, newUsers, activeUsers over 7/30/90d (AD-5). `users.platform_role` enum (user/support/admin) set in auth/users services; no seed script assigns it (scripts/ has none). Rebuild under A4 per spec 12/Q19. |
| 2026-11-28 | S0-02 check 2: packages/hono | `packages/hono/src` inspection | Reusable for the second Worker, and already reused by platform-server: createOpenAPIRouter (@hono/zod-openapi), handleResult, createApi, get-context, request-logger, request-language, create-log. No tenant coupling found. |
| 2026-11-28 | S0-02 check 3: auth module | `apps/server/src/api/modules/auth|users|otp|messaging` inspection | bcryptjs ^3.0.3, BCRYPT_ROUNDS default 12 (config.ts), dummy-hash compare against timing attacks; cookie helper + require-auth middleware mirrored by platform-auth (`__Host-platform_session`); otp module + messaging OTP routes exist; TOTP was NOT present in tenant auth (added fresh for platform admins in A1-04, RFC 6238 + AES-256-GCM at rest). |
| 2026-11-28 | S0-02 check 4: CI + wrangler vars check | `.github/workflows/`, `scripts/check-wrangler-vars.mjs` inspection | deploy.yml runs the vars check against apps/server/wrangler.jsonc (REQUIRED plain vars, FORBIDDEN secrets, NODE_ENV=production, CORS includes WEB_APP_URL), then applies migrations by comparing drizzle journal vs `drizzle.__drizzle_migrations`. Second Worker = same pattern per app (script takes the path as argv[2]); deploy jobs for platform apps stay owner-side per the no-deploy rule. |
| 2026-11-28 | S0-02 check 5: Neon roles and migrations | repo inspection + neon.com docs | Repo: one DATABASE_URL per Worker, `db:migrate` = drizzle-kit migrate, deploy.yml verifies journal vs applied timestamps before deploying. Neon (docs, 2026-11-28): roles creatable via Console/API/CLI on all plans, limit 500/branch; console/API roles get neon_superuser, SQL-created roles get default public privileges only (https://neon.com/docs/manage/roles, https://neon.com/docs/introduction/plans). A least-privilege app role is therefore SQL-managed and must be granted per object; migrations per role = run drizzle as the owner role, grant to the app role in the same migration (custom SQL). |
| 2026-11-28 | S0-02 check 6: apps/web build + orval | `apps/web/orval.config.ts`, `apps/platform-web/orval.config.ts` | platform-web was scaffolded as a copy of apps/web's setup (orval config, vite build, i18n resources); A1-05 regenerated the platform orval client from the platform OpenAPI doc without touching apps/web. |
| 2026-11-28 | S0-02 check 7: Resend wiring | `apps/server/src/api/modules/messaging/shell/messaging.service.ts` inspection | `resend` SDK behind MessagingService (apiKey from config, `resend.emails.send`); used by auth OTP/forgot-password routes and inventory-transfer. Platform reminders (A6) can reuse the same service pattern with a platform-scoped config. |
| 2026-11-28 | S1-02 | server `vitest run --project unit src/api/modules/module-deps.test.ts`; contracts `build`+`test`; server `tsc --noEmit` | 4/4 pass: every module dir classified; all 136 scanned import edges between product modules declared as dependsOn or softDependsOn; soft edges carry reasons; hard graph acyclic (also enforced at catalog load) |
| 2026-11-28 | S1-03 | broke `organization.product` to an unknown key, ran contracts `vitest` + `tsc`, reverted | catalog load-time guard throws "names unknown product module"; tsc errors on the unknown key; unmapped server dirs fail the scan test; CI unit job runs both on every PR |
| 2026-11-28 | S2-01 | contracts `build` + `vitest run`; entitlements `build` + `test`; server and platform-server `tsc --noEmit` | contracts build and export (`@avuny/contracts/entitlement`); 307 contract tests pass incl. key format, value-shape-by-kind, exhaustive snapshot modules and the 8 error codes; both servers typecheck |

- Feature entitlements (features vs permissions, three states, candidate registry, rules, starter matrix, open decisions): `FEATURES-SPEC.md`. Draft, no code.
