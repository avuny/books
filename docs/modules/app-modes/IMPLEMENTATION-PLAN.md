# App Modes & Workspace Navigation — Implementation Plan

> Companion: SPEC.md v1.0  
> Status: Planned; documentation baseline only  
> Delivery: small, independently reviewable slices

> **AMENDMENT A (2026-12-05, Proposed): re-scope for modes as data.** See ADR-2026-12-05. Until the owner accepts, do not start work that imports `APP_MODES` for mode lists.
>
> | Phase | Change |
> |---|---|
> | P1 | Merged registry is split. New task set: catalog split (destinations stay in code), mode tables and seed migration, `manage:app-mode` permission, loader, slug id schema. Bot-002. |
> | P2 | Role editor Mode Access rows read modes from the API. Backfill reads seeded modes. #724 strings stay valid. |
> | P3 | Navigation service reads modes through the loader. Response shape unchanged. Bot-008. |
> | P3b (new) | Mode and widget admin API plus admin settings page, with screenshots. Bot-002/003 for API, Bot-004 for web. |
> | P4 | Web shell consumes the navigation API only. Paused until P1 re-scope merges. Bot-004. |
> | P5, P6 | Mobile shell and POS workspace consume the API only. Paused until P1 re-scope merges. Bot-009. |
> | Dashboard (new) | Widget catalog with permission keys, `app_mode_widget` assignment, per-mode layout on `/layout`. After P1. |
> | P7 | Adds delete-mode with grants, hidden system mode, unauthorized widget, reset-to-defaults regression. |

## 1. Execution rules

This plan converts the SPEC into repository tasks. Contracts and tests come first; then RBAC/backfill, backend navigation, web shell, mobile shell, POS specialization and release hardening.

Before each slice, read the relevant root/package/app AGENTS.md, SPEC sections and PROGRESS.md. Resume only at Next action. Do not mark work complete without evidence.

**Do not implement all modes in one PR.** Keep each slice reviewable. Never make business API authorization depend on the active mode.

## 2. Dependency map

~~~text
P0 Repository / destination audit
 |
 +--> P1 Contracts + APP_MODES registry
 |      |
 |      +--> P2 RBAC + role editor + custom-role backfill
 |              |
 +--------------+--> P3 Backend navigation resolver/API
 |                         |
 |                         +--> P4 Web shell
 |                         |
 |                         +--> P5 Mobile shell
 |
 +--> Existing SaaS entitlement enforcement for every released destination
                                  |
                                  +--> Operational Branches B1-B3 + Treasury T1-T3 + POS P1-P3
                                  |
                                  +--> P6 POS specialized layout (see docs/modules/pos/IMPLEMENTATION-PLAN.md)
                                               |
                                               +--> P7 Regression and release
~~~

P4 and P5 may proceed in parallel only after contract/API shapes are stable. Do not parallelize writes to the same permission catalog or generated files.

## 3. Repository-specific constraints

- Contracts live in packages/contracts; read packages/contracts/AGENTS.md.
- Business resources/actions remain in packages/contracts/src/modules/registry.ts.
- Suite metadata remains in product-modules.ts/catalog.ts.
- Pure RBAC remains in role/rbac.ts; virtual resource belongs in role/permission-catalog.ts and role locale labels.
- role_permissions.resource/action are text in packages/db/src/schema/access-control/role.ts; effect is the PG enum. Verify schema diff before deciding whether a migration is needed.
- System roles are in packages/contracts/src/role/system-roles.ts; sync is apps/server/src/api/modules/role/role.seed.ts.
- Legacy sidebar is MODULES.sidebar -> SIDEBAR_TREE -> apps/server sidebar.service.ts. Current product gating is conditional and must not be mistaken for full entitlement enforcement.
- Web: follow apps/web/AGENTS.md (TanStack Router, generated API, feature/container/view separation).
- Mobile: apps/mobile/AGENTS.md and docs/modules/mobile/SPEC.md; scaffold-only means no destination is mobile-ready until implemented and tested.
- Offline: preserve docs/modules/mobile/OFFLINE-SYNC-PLAN.md, sync module specs, durable outbox and server replay validation.
- Platform readiness is independent; web completion does not imply mobile completion.

## 4. P0 destination matrix

Before implementing the registry, create DESTINATIONS.md in this folder with one row per existing/planned destination and evidence:

| Field | Required evidence |
|---|---|
| Destination ID | Stable proposed ID |
| Mode | Primary mode |
| Business resource | Exact ModuleKey |
| Product suite | Derived from MODULES[resource].product |
| Current route | Existing canonical route or explicitly new route |
| Navigation permission | Existing page-opening key(s) verified from route/UI |
| Entitlement | Snapshot module key and enforceable feature keys |
| Web status | shipped / partial / absent with route evidence |
| Mobile status | shipped / partial / absent with route evidence |
| API enforcement | Entitlement + resource permission evidence |
| Offline behavior | online-only / offline read / offline queued write |
| Owner | Module SPEC/PROGRESS to coordinate |

Do not infer route/resource relationships from labels. Verify route, list/detail API and service permission. Compare current sidebar visibility with new rules. Identify APIs missing suite entitlement enforcement.

Initial grouping direction:
- Inventory: items, categories, units, warehouses/locations, stock movements, adjustments, batches, transfers, costing, BOM and assembly orders as implementations/suites ship.
- Sales: customers, sales orders, deliveries, invoices, credit notes, customer payments and reports.
- POS: terminal workflow only; do not duplicate ordinary Sales lists without reason.
- Purchasing: vendors, purchase orders, shipments, receipts, returns, bills, supplier payments and supplier credit notes.
- Accounting: pages only when actually implemented.
- CRM: leads, opportunities, activities and campaigns as they ship.
- People: HR Core/Attendance first, future HR domains as suites ship.
- Global: Overview, settings, members, roles, invitations, plan/suite controls, activity, sync.
- Tax: global setup plus contextual links in workflows; no Tax mode.

## 5. Phases, tasks and gates

### P0 — Repository and destination audit

**Goal:** establish a complete, accurate destination inventory.

- [ ] P0-01 Read root and relevant package/app guidance and existing specs.
- [ ] P0-02 Audit MODULES, PRODUCT_MODULES, MODULE_CATALOG, permission catalog, RBAC, system roles and role seed.
- [ ] P0-03 Audit role editor, sidebar response/service, web shell/routes and mobile scaffold/routes.
- [ ] P0-04 Create and review DESTINATIONS.md with route/API/permission/entitlement/platform/offline evidence.
- [ ] P0-05 Map legacy sidebar behavior and list API suite-gate gaps.
- [ ] P0-06 Confirm role statement cap/backfill behavior and verify Drizzle schema migration diff.
- [ ] P0-07 Confirm initial release scope separately for web and mobile; keep unimplemented destinations planned.

**Gate P0:** destination mapping reviewed; no invented routes; resource/permission/suite owners identified; API entitlement gaps and rollout dependencies documented.

### P1 — Contracts and central registry

**Goal:** publish pure, typed definitions shared by server, web and mobile.

- [ ] P1-01 Add packages/contracts/src/modes/ with constants, types, registry, derive logic, schemas, barrel and tests.
- [ ] P1-02 Define stable IDs: inventory, sales, pos, purchasing, accounting, crm, people.
- [ ] P1-03 Define explicit per-platform readiness, default false until route and tests exist.
- [ ] P1-04 Define destinations from P0 matrix referencing existing ModuleKey.
- [ ] P1-05 Derive suite ownership from MODULES, never duplicate product key.
- [ ] P1-06 Validate navigation permission key against its destination resource.
- [ ] P1-07 Define global Settings/Overview destinations outside operational modes.
- [ ] P1-08 Define viewerDefaultAccess in registry; POS defaults false.
- [ ] P1-09 Add English/Arabic mode, destination and section labels with key parity.
- [ ] P1-10 Wire package exports/root exports and tests.
- [ ] P1-11 Add temporary legacy sidebar adapter if needed and document removal condition.

**Gate P1:** pure registry/resolver tests pass; duplicate IDs, invalid resources, missing locales, invalid mobile tabs and unsupported readiness fail tests; no runtime/DB imports.

### P2 — RBAC and role management

**Goal:** add access:mode through current role model without changing business authorization.

- [ ] P2-01 Extend permission union/catalog with virtual mode resource and access action.
- [ ] P2-02 Validate non-wildcard resourceId against registered mode IDs.
- [ ] P2-03 Verify hasPermission(snapshot, "access:mode", modeId) and grantsAll for scoped/wildcard IDs.
- [ ] P2-04 Add en/ar role labels for resource mode and action access.
- [ ] P2-05 Add Mode Access role editor section with Inherit/Allow/Deny states.
- [ ] P2-06 Preserve wildcard, deny, scoped and non-editable statements.
- [ ] P2-07 Warn for mode access without destination permissions; hint for permissions without mode access.
- [ ] P2-08 Update Administrator/Team manager/Viewer tests; derive Viewer grants from registry; exclude POS.
- [ ] P2-09 Implement read-only custom-role backfill preflight.
- [ ] P2-10 Implement idempotent backfill; respect denies and ROLE_MAX_STATEMENTS; preserve business statements.
- [ ] P2-11 Test multiple roles and existing permission-cache invalidation.
- [ ] P2-12 Verify database schema/migration remains unchanged or document the generated diff.

**Gate P2:** role API tests prove valid IDs, per-mode scope, wildcard/deny, escalation protection, system-role defaults and idempotent custom-role backfill. No business permissions change.

### P3 — Backend navigation resolver/API

**Goal:** one authoritative navigation response for both clients.

- [ ] P3-01 Define navigation DTO/query schemas in contracts.
- [ ] P3-02 Add pure resolver for modes, platform, entitlement snapshot and effective permissions.
- [ ] P3-03 Add server orchestration loading membership, permissions and snapshot through existing services/ports.
- [ ] P3-04 Require enabled suite and required features for every business destination.
- [ ] P3-05 Require access:mode for a mode and resource navigation permission for a destination.
- [ ] P3-06 Resolve global Settings/Overview separately.
- [ ] P3-07 Add authenticated GET /organizations/{orgId}/navigation.
- [ ] P3-08 Keep old sidebar contract as adapter until all consumers migrate.
- [ ] P3-09 Keep personalized response private/no-store; do not cache member decisions publicly.
- [ ] P3-10 Integration tests for owner, nonmember, entitlement states, roles, platform filters and empty modes.
- [ ] P3-11 Audit every returned destination's API for suite entitlement; coordinate missing service gates with SaaS SPEC/PROGRESS.
- [ ] P3-12 Regenerate clients from OpenAPI using repository scripts.

**Gate P3:** correct unified response for both clients/security combinations; APIs independently protected; legacy adapter removal plan exists.

### P4 — Web workspace shell

- [ ] P4-01 Audit organization layout, sidebar, organization switcher, search, notifications and settings.
- [ ] P4-02 Add labelled App Mode Switcher separate from organization switcher.
- [ ] P4-03 Render active mode sections/destinations from navigation response.
- [ ] P4-04 Add mode landing routes/empty states without changing canonical business routes.
- [ ] P4-05 Add launcher, one-mode shortcut and per-org/member local preference.
- [ ] P4-06 Implement deep-link mode resolution and authorized focus-view fallback where supported.
- [ ] P4-07 Preserve browser history, refresh, bookmarks and org switching.
- [ ] P4-08 Keep Settings, Overview, Search, Notifications and Sync global.
- [ ] P4-09 Refresh navigation after role, membership, organization and entitlement changes.
- [ ] P4-10 Add component/e2e, keyboard, screen-reader, English/Arabic and RTL tests.

**Gate P4:** web shows only valid destinations; direct routes retain API security; history, refresh and RTL pass.

### P5 — Mobile workspace shell

- [ ] P5-01 Audit scaffold routes/tabs/providers/sync; do not assume scaffold screens are shipped.
- [ ] P5-02 Add labelled header selector and bottom-sheet launcher.
- [ ] P5-03 Generate mode-specific phone navigation (up to five real destinations) and More screen.
- [ ] P5-04 Add adaptive tablet/expanded navigation rail.
- [ ] P5-05 Persist last mode per member/org/device locally.
- [ ] P5-06 Keep global Settings, Overview and sync status available.
- [ ] P5-07 Preserve route state, local SQLite, PowerSync state and outbox.
- [ ] P5-08 Refresh authorization/navigation on reconnect; surface replay rejection without dropping work.
- [ ] P5-09 Add Expo route/UI tests, dev-build smoke, RTL and device-size coverage.

**Gate P5:** real tested screens exist for every advertised mobile destination; switching never discards local records/outbox; mode state does not change sync authorization.

### P6 — POS specialized workspace

**Prerequisite:** [POS P0-P5](../pos/IMPLEMENTATION-PLAN.md), [Operational Branches B1-B3](../operational-branches/IMPLEMENTATION-PLAN.md), [Treasury T1-T3](../treasury/IMPLEMENTATION-PLAN.md), POS-specific business authorization, and register/shift scope are ready. Existing pos-sale orchestration is reused; the mode project does not implement a second checkout engine.

- [ ] P6-01 Confirm the existing pos-sale state machine, retries, compensation and receipt behavior; record the current online-only boundary.
- [ ] P6-02 Add the specialized POS shell/layout selected by APP_MODES.
- [ ] P6-03 Preserve/park/cancel active cart safely on exit; never imply offline sale support.
- [ ] P6-04 Keep register, branch, cashier, shift and payment status visible.
- [ ] P6-05 Ensure access:mode does not replace POS sale/shift permissions or branch/register scope.
- [ ] P6-06 Test cart, payment, receipt, retry, register/shift, branch scope and exit behavior.

**Gate P6:** the cashier journey passes end to end; no transaction is silently lost; existing Sales/Inventory/Accounting source documents are canonical; register/branch/tender authorization is independently tested; no offline capability is advertised unless separately implemented.

### P7 — Regression, cleanup and release

- [ ] P7-01 Migrate consumers from MODULES.sidebar/SIDEBAR_TREE duplication.
- [ ] P7-02 Remove legacy adapter only after web/mobile/admin/seed migration.
- [ ] P7-03 Verify destination registry coverage against all shipped routes.
- [ ] P7-04 Run role, entitlement, API, deep-link, history, offline and POS matrices.
- [ ] P7-05 Run typecheck, lint, contracts, server unit/integration, web unit/e2e, mobile tests/dev-build.
- [ ] P7-06 Verify en/ar parity, RTL and accessibility on both platforms.
- [ ] P7-07 Update affected specs/PROGRESS/TODOs and docs/features/REGISTRY.md.
- [ ] P7-08 Record rollout order, backfill evidence, compatibility and rollback procedure.

**Gate P7:** all V1 Definition of Done items in SPEC.md have test evidence. No destination is advertised on an unverified platform.

## 6. Release and migration order

1. Merge P1 contracts/registry with no UI behavior change.
2. Merge P2 permission catalog and role editor; run custom-role preflight.
3. Execute idempotent custom-role backfill and verify report before enforcing mode access.
4. Merge P3 navigation API in compatibility mode while legacy sidebar remains.
5. Roll out P4 web shell.
6. Roll out P5 mobile shell independently when real screens/tests exist.
7. Roll out P6 POS after transaction and register/branch prerequisites.
8. Remove legacy sidebar adapter in P7.

Keep rollout reversible. Do not delete resource permissions or old routes during migration.

## 7. Rollback

- Revert web/mobile shell to legacy sidebar consumer while keeping additive access:mode grants.
- Keep mode permission resource/action recognized; do not delete grants or rename permission identifiers.
- Disable new navigation endpoint use through client compatibility path; business APIs retain existing entitlement/resource checks.
- Never remove offline data, outbox entries or pending captures.
- POS rollback must not cancel or discard durable transactions.

## 8. Agent kickoff prompt

~~~text
Implement only the next unchecked task in docs/modules/app-modes/IMPLEMENTATION-PLAN.md.
Read root and relevant AGENTS.md files, then the SPEC sections referenced by that task,
PROGRESS.md and TEST-PLAN.md. Inspect current implementation before editing.
Do not implement later phases. Preserve RBAC, entitlement, canonical-route and offline
invariants. Run focused tests, update affected package TODO.md files, then update
PROGRESS.md with evidence and the next action. Stop at the phase gate and report blockers.
~~~
