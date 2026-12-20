
# Business Applications — Implementation Plan

> Companion: SPEC.md v1.0  
> Status: Proposed; docs-only baseline  
> Delivery tracker: #626  
> No implementation is authorized until proposal review/merge.

## 1. Execution rules

1. Read root AGENTS.md, docs/WORK-TRACKING.md, .agents/rules/70-bot-coordination.md and relevant package/app AGENTS.md.
2. Start only after docs baseline merges and assigned issue dependencies complete.
3. One issue is one bounded slice and normally one reviewable PR. Leave new issues unassigned until Khaled assigns an owner.
4. Never build new behavior against fixed APP_MODES after catalog migration starts.
5. Contracts/catalog precede DB/API; platform config precedes org assignment; org assignment/RBAC precede resolver; resolver precedes web/mobile.
6. Keep app inclusion, subscription entitlement, resource RBAC, branch/register scope and mode selection independent.
7. Preserve legacy navigation behind an adapter until all consumers migrate.
8. Update PROGRESS and TEST-PLAN with evidence.
9. Record owner decisions/dependencies on issues and Fleet Sync #479; do not guess security/migration policy.
10. Never run production seed/backfill/rollout without explicit owner approval.

## 2. Dependency graph

~~~text
P0 Repository/domain audit (#618)
 |
 v
P1 Code-owned module/widget catalog + seed snapshot (#732)
 |
 v
P2 Platform Business Application editor + immutable versions (#733)
 |
 v
P3 Organization assignments + pinned versions (#734)
 |
 v
P4 Dynamic App Mode RBAC and role editor (#735)
 |
 v
P5 Authoritative navigation + per-mode dashboard API (#736)
       |                         |
       v                         v
P6 Web shell (#622)         P7 Mobile shell (#623)
       |
       v
P8 POS specialized mode (#624) — independently gated by POS/Branches/Treasury
       |
       v
P9 Regression, migration cleanup and release (#625)
~~~

P6/P7 may proceed in parallel after P5. P8 remains independently deferred until POS prerequisites pass.

## 3. Phases and gates

### P0 — Audit (#618)
- [ ] Read current guidance and SaaS, Multi-Industry, App Modes and Dashboard specs.
- [ ] Audit merged #639/#645/#646/#648; identify reusable foundations vs fixed-mode assumptions.
- [ ] Audit MODULES, PRODUCT_MODULES, APP_MODES, SIDEBAR_TREE, widget catalog, routes and service enforcement.
- [ ] Audit platform admin registry/permissions/audit/DB patterns.
- [ ] Audit organization provisioning, current org population and multi-industry presets.
- [ ] Audit role_permissions, global system roles, custom roles, cache and statement cap.
- [ ] Produce data/API/seed/backfill/rollout/rollback evidence.
- [x] Complete owner decisions review. Owner answered all eight questions on 2026-12-05; recorded as BA-D1 to BA-D11 in the ADR.
**Gate:** every route, org-data, entitlement, role ID and seed ownership assumption verified.

### P1 — Code catalog and seed snapshots (#732)
- [ ] Define application-module contracts separately from resource/product modules.
- [ ] Define code-owned widget catalog.
- [ ] Validate resource owner, permissions, entitlement/feature, route, locale and platform readiness.
- [ ] Add immutable catalog snapshot schema/current lookup.
- [ ] Implement deterministic seed: unchanged hash idempotent; changed catalog creates snapshot; retired keys remain historical.
- [ ] Prove seed never touches admin-owned app composition.
- [ ] Add validation and upgrade/retirement tests.
**Gate:** selectable entries are real/code-owned; snapshots reproducible and seed-safe.

### P2 — Platform Business Application config (#733)
- [ ] Add application/version schema with stable app/mode identities.
- [ ] Add version allow-list, modes, sections, module and widget assignments.
- [ ] Add platform contracts/errors/permissions/locales before routes.
- [ ] Add platform services/repositories/routes for list/create/clone/draft/validate/publish/archive/retire.
- [ ] Validate references against version catalog and runtime readiness.
- [ ] Add platform admin UI editors and preview.
- [ ] Add version history and immutable publish.
- [ ] Add audit and route-access tests.
**Gate:** valid templates publish; invalid references fail; no tenant rollout yet.

### P3 — Organization assignment (#734)
- [ ] Add org-app assignment with published version pin and one-primary constraint.
- [ ] Add assignment/unassignment and rollout preview/commit.
- [ ] Define default General Business assignment for new orgs.
- [ ] Build dry-run existing-org backfill/report.
- [ ] Review affected roles/preferences/references and obtain owner approval.
- [ ] Implement reversible, idempotent apply/rollback with audit.
- [ ] Test multi-app composition and version pinning.
**Gate:** multiple apps/one primary work; existing orgs mapped safely; entitlements unchanged.

### P4 — Dynamic RBAC (#735)
- [ ] Remove fixed MODE_IDS/APP_MODES assumptions from permission validation and editor helpers.
- [ ] Validate mode IDs against target org's active assigned published applications.
- [ ] Preserve global system roles; define/test dynamic-mode defaults without tenant-specific system-role rows.
- [ ] Adapt Mode Access role API/UI to org modes.
- [ ] Preserve allow/deny/wildcard/multi-role/escalation and hidden statements.
- [ ] Add read-only preflight for old grants/preferences.
- [ ] Review mappings; apply idempotently only after approval; preserve statement cap.
- [ ] Test removed/unassigned modes, cross-org rejection and cache invalidation.
**Gate:** no cross-org grants or business access from modes; system roles remain global.

### P5 — Navigation/dashboard API (#736)
- [ ] Define DTOs/contracts for apps, modes, sections, modules, global destinations and fallback.
- [ ] Resolve assigned versions/catalog/readiness/entitlements/resource permissions/access:mode.
- [ ] Union multiple apps deterministically and deduplicate destinations.
- [ ] Resolve selected-mode validity and primary fallback.
- [ ] Resolve per-mode widget layout with entitlement/permission checks.
- [ ] Independently authorize every destination/API and widget endpoint.
- [ ] Add private/no-store and invalidation for publish, assignment, entitlement, role, member, seed.
- [ ] Retain/migrate legacy sidebar compatibility adapter.
- [ ] Add route/integration tests, OpenAPI and generated-client checks.
**Gate:** secure shared web/mobile response; client cannot expand app set; widget API independently protected.

### P6 — Web (#622)
- [ ] Add API-driven mode selector.
- [ ] Render versioned sections/modules and per-mode dashboard.
- [ ] Preserve canonical routes, deep links, history and global destinations.
- [ ] Resolve preference/fallback and refresh after assignment/role/entitlement changes.
- [ ] Add en/ar, RTL, accessibility, keyboard, light/dark and responsive E2E.
**Gate:** no fixed mode registry remains a competing shell source.

### P7 — Mobile (#623)
- [ ] Add app/mode selector, up to five primary tabs, More and tablet rail.
- [ ] Render only real mobile-ready catalog entries.
- [ ] Preserve SQLite, PowerSync, route state and outbox.
- [ ] Treat cached navigation as presentation-only and refresh on reconnect.
- [ ] Add RTL/device/accessibility and dev-build tests.
**Gate:** no scaffold screens advertised; offline work preserved.

### P8 — POS (#624)
Gate checklist: [POS-GRADUATION.md](./POS-GRADUATION.md) operationalises these
five checkboxes (code flip set, shell evidence, POS-half evidence,
revert/rollback runbook, explicit non-claims). The beta→ga flip is a separate
coordinator/owner-gated PR once every box there is evidenced.
- [ ] Add POS catalog/mode only when the real POS flow is ready.
- [ ] Reuse existing resumable sale workflow.
- [ ] Preserve/park/cancel cart safely.
- [ ] Verify register/branch/cashier/shift/tender authorization independently.
- [ ] Test transaction persistence and supported offline behavior.
**Gate:** no duplicate sale/payment lifecycle; can remain deferred.

### P9 — Release (#625)
- [ ] Complete catalog/seed/admin/version/assignment/RBAC/navigation/dashboard matrix.
- [ ] Complete tenant isolation, entitlement and permission checks.
- [ ] Migrate fixed APP_MODES/SIDEBAR_TREE consumers only after tests.
- [ ] Run repo typecheck, lint, contracts, server unit/integration, web unit/e2e, mobile/dev-build, locale parity.
- [ ] Record deployment/seed/backfill/rollout/rollback.
**Gate:** all V1 acceptance criteria evidenced; production changes remain owner-controlled.

## 4. Migration order

1. Merge docs baseline.
2. P0 audit.
3. P1 catalog snapshot while legacy navigation remains.
4. P2 platform editor without tenant rollout.
5. P3 org assignments and reviewed backfill.
6. P4 dynamic RBAC and reviewed old-grant migration.
7. P5 resolver/API in compatibility mode.
8. P6 web.
9. P7 mobile once screens exist.
10. P8 POS after separate gates.
11. P9 remove fixed definitions/adapters after consumers migrate.

## 5. Rollback

Restore legacy navigation while preserving catalog snapshots, Business Application versions, assignments, mode identities, role statements, local preferences and offline outbox. Re-pin previous versions. Never delete business data when an application/mode retires. POS rollback preserves durable transactions.

## 6. Agent kickoff

~~~text
Implement only the next unchecked task in docs/modules/business-applications/IMPLEMENTATION-PLAN.md.
Read root AGENTS.md, docs/WORK-TRACKING.md, relevant package/app AGENTS.md, SPEC,
PROGRESS and TEST-PLAN. Inspect latest dev and assigned issue. Do not implement later
phases. Preserve catalog ownership, seed snapshot immutability, app versioning, org
isolation, entitlements, RBAC, canonical routes and offline continuity. Run focused
tests, record exact evidence and stop at the phase gate.
~~~
