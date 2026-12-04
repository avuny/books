# PROGRESS — App Modes & Workspace Navigation

| | |
|---|---|
| Spec | [SPEC.md](./SPEC.md) v1.0 · 2026-12-04 |
| Plan | [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) |
| Tests | [TEST-PLAN.md](./TEST-PLAN.md) |
| Last updated | 2026-12-04 |
| Status | Planned — documentation baseline; application implementation not started |
| Current phase | P0 — repository and destination audit |
| Tasks done | 3 / 75 (read-only audit preparation only) |
| Gates passed | 0 / 8 |

## How to resume

1. Read root and relevant package/app AGENTS.md files.
2. Read SPEC.md sections 0–4 and current phase in IMPLEMENTATION-PLAN.md.
3. Read this file and continue at Next action.
4. Tick a task only when the completion condition is true and evidence is in this log.
5. Update counts, status board, Next action and Last updated in the same commit as implementation.
6. Record every deviation from SPEC.md; never silently change behavior.

Legend: [ ] todo · [~] in progress · [x] done · [!] blocked · [-] not applicable (explain)

## Next action

> **P0-04 — Build the exhaustive destination matrix.** Audit every current and planned navigation destination against its real route, API/resource permission, product entitlement, platform implementation status and offline behavior. Do not start registry implementation until the mapping is reviewed.

## Status board

| Phase | Title | Tasks | Gate | Status |
|---|---|---:|---|---|
| P0 | Repository and destination audit | 7 | Destination matrix and entitlement gaps reviewed | [~] |
| P1 | Contracts and central registry | 11 | Registry/resolver tests pass | [ ] |
| P2 | RBAC and role management | 12 | Role/backfill security tests pass | [ ] |
| P3 | Backend navigation resolver/API | 12 | Unified authorized navigation response | [ ] |
| P4 | Web workspace shell | 10 | Web navigation/deep-link/RTL tests pass | [ ] |
| P5 | Mobile workspace shell | 9 | Expo routes and offline continuity tests pass | [ ] |
| P6 | POS specialized workspace | 6 | Transaction preservation and scope tests pass | [ ] |
| P7 | Regression and release | 8 | Full V1 Definition of Done passes | [ ] |

## P0 — Repository and destination audit

- [x] P0-01 Read repository/package/app guidance and workflow conventions.  
  Evidence: read root AGENTS.md, packages/contracts/AGENTS.md, apps/server/AGENTS.md, apps/web/AGENTS.md, apps/mobile/AGENTS.md, docs/FEATURE-TRACKING.md and .agents/skills/rbac-permissions/SKILL.md on dev.
- [x] P0-02 Audit business registry, product catalog, RBAC, permission catalog, system roles and role seed.  
  Evidence: inspected packages/contracts/src/modules/registry.ts, modules/product-modules.ts, role/rbac.ts, role/permission-catalog.ts, role/system-roles.ts and apps/server/src/api/modules/role/role.seed.ts.
- [x] P0-03 Audit sidebar/entitlement and platform status.  
  Evidence: inspected packages/contracts/src/sidebar/constants.ts, apps/server/src/api/modules/sidebar/sidebar.service.ts, SaaS SPEC/PROGRESS and mobile SPEC/AGENTS.
- [ ] P0-04 Create/review exhaustive destination matrix with route/API/permission/entitlement/platform/offline evidence.
- [ ] P0-05 Map legacy sidebar behavior and API suite-entitlement gaps.
- [ ] P0-06 Confirm role statement cap/backfill behavior and verify Drizzle migration diff.
- [ ] P0-07 Confirm initial web/mobile release scope; keep unimplemented destinations planned.

### Audit findings established

1. MODULES is the source for business resource actions and product ownership. Do not put mode into MODULES.
2. Product catalog already includes Inventory, Advanced Inventory, Inventory Costing, Purchasing, Sales, Accounting, Assembly, CRM, HR and Tax product keys.
3. RBAC already provides deny-wins, wildcard, owner, member/no-member, multiple-role and resourceId behavior. hasPermission accepts resourceId; grantsAll uses conservative wildcard comparisons.
4. role_permissions.resource and action are text in Drizzle; effect is the PostgreSQL enum. This suggests no enum migration for mode/access, but P0-06 must verify schema output.
5. System roles are in system-roles.ts. Administrator wildcard covers virtual mode; Team manager remains Core-only; Viewer needs registry-derived mode grants excluding POS.
6. Sidebar service filters by entitlement only when requiresModuleEnabled is set. The new resolver must gate every destination; underlying APIs must also enforce the suite.
7. Mobile is documented scaffold-only and untested. No destination can be called mobile-ready based on web status.
8. No application code, schema, API, UI or permission seed was changed in this documentation pass. No tests, typecheck or migration commands were run.

## Decision and deviation log

| ID | Date | Decision | Status | Reason |
|---|---|---|---|---|
| D-MODE-01 | 2026-12-04 | access:mode is navigation visibility only, never a business API permission. | Baseline | Avoid duplicating resource authorization. |
| D-MODE-02 | 2026-12-04 | mode is a virtual permission resource; mode ID lives in resourceId, not MODULES. | Baseline | MODULES owns business resources and audit events. |
| D-MODE-03 | 2026-12-04 | Every destination and its underlying API must enforce product entitlement. | Baseline | Current sidebar entitlement gate is optional. |
| D-MODE-04 | 2026-12-04 | Settings and Overview are global; Tax is cross-functional. | Baseline | Keeps Core and Tax independent. |
| D-MODE-05 | 2026-12-04 | Web/mobile release readiness is independent. | Baseline | Mobile is currently scaffold-only. |
| D-MODE-06 | 2026-12-04 | No custom modes/navigation designer in V1. | Baseline | Stabilize shared registry and security first. |
| D-MODE-07 | 2026-12-04 | POS specialization is deferred until transaction preservation and register/branch scope are ready. | Baseline | Protect money/stock lifecycle. |
| D-MODE-08 | 2026-12-04 | Last mode is stored locally by member + org + device in V1. | Baseline | Preference is not authorization. |
| D-MODE-09 | 2026-12-04 | Business routes remain canonical and mode-independent. | Baseline | Preserve bookmarks and integrations. |

## Open decisions

| ID | Question | Recommended default | Blocks |
|---|---|---|---|
| O-MODE-01 | Exact initial destinations and page-opening permission | Determine from current route/service code in P0-04; do not infer from labels | P1 |
| O-MODE-02 | First web release scope for Sales/Purchasing/Inventory | Release only real routes with API entitlement/resource enforcement | P3/P4 |
| O-MODE-03 | Commercial mapping for CRM and People | Keep modes planned until suites and usable pages are approved | CRM/HR release |
| O-MODE-04 | POS multi-register prerequisites | Require branch/register scope before production multi-register release | P6 |

## Verification log

| Date | Scope | Command/evidence | Result |
|---|---|---|---|
| 2026-12-04 | Read-only audit | GitHub source inspection of files listed under P0-01 to P0-03 | Architecture facts established; no local build/test execution. |
| 2026-12-04 | Documentation | SPEC, IMPLEMENTATION-PLAN, PROGRESS and TEST-PLAN authored on docs/app-modes-workspaces | Documentation baseline only; application implementation not started. |

## Deviations

None. Any implementation deviation from SPEC.md requires a dated row here before or in the same change as code.

### Bot-004 P0 rows (global, import/export, CRM, people) — 2026-12-04

Files: `destinations/global.md`, `destinations/import-export.md`, `destinations/crm.md`, `destinations/people.md` (P0-04, Bot-004's share of #618). All rows verified from code on `origin/dev`: web routes under `apps/web/src/routes/organization/$orgId/`, contracts registry/sidebar (`packages/contracts/src/modules/registry.ts`, `sidebar/constants.ts`), server middleware and services, mobile sources under `apps/mobile/src/app`.

Deviations / decisions for review:
- D1: import/export classified as `global` shared tooling (IMPLEMENTATION-PLAN §4 grouping never names it); each operation is owned by the business resource's ModuleKey. If review places import/export inside operational modes, only the Mode column changes.
- F-D1 (corrected after Bot-001's Q-1 answer on #479, comment 2026-12-04T00:37Z): data-exchange IS gated at the route-group level (`module-gate.ts`, dataExchange = any of inventory/sales/purchasing/accounting, default on). Remaining gap: the gate is any-of-four-suites, not per entity; belongs to Bot-002's "API suite gate gaps" issue.
- F-P1: `hr_attendance`/`hr_shift`/`hr_holiday` have registry sidebar entries but no web routes and are not in `OPTIONS_WITHOUT_WEB_PAGE`; hidden today only by module state.
- F-G1: `global.activity` has `read:activity-log` grantable but no web route and no public read API.
- F-C1: CRM service gates writes on the `crm` module state; reads are permission-only (lead pattern).

Correction pass (2026-12-04, Bot-001's Q-1/Q-2 answers on #479): re-read `apps/server/src/api/module-gate.ts` and fixed F-D1 (route-group gate exists; sidebar.service comment about missing gates is stale). Navigation permission columns now name the verified page-opening key per Q-2 (`read:organization-user`, `read:role`, `read:organization-invitation`, `list:lead`, `list:opportunity`, `list:campaign`, `list:crm_activity`, `list:employee`, `list:hr_department`, `list:hr_position`); legacy any-grantable-action sidebar behavior recorded as F-G4 with the P7 release-notes pointer.

Next action: Bot-002 reviews and merges these files into DESTINATIONS.md with the other bots' files.

## GitHub delivery tracking

Epic / delivery tracker: [#626](https://github.com/avuny/books/issues/626)

| Phase | Issue | Scope |
|---|---:|---|
| P0 | [#618](https://github.com/avuny/books/issues/618) | Destination, permissions, entitlements and platform audit |
| P1 | [#619](https://github.com/avuny/books/issues/619) | Contracts and APP_MODES registry |
| P2 | [#620](https://github.com/avuny/books/issues/620) | RBAC, role editor and custom-role backfill |
| P3 | [#621](https://github.com/avuny/books/issues/621) | Backend navigation API |
| P4 | [#622](https://github.com/avuny/books/issues/622) | Web workspace shell |
| P5 | [#623](https://github.com/avuny/books/issues/623) | Mobile navigation and offline continuity |
| P6 | [#624](https://github.com/avuny/books/issues/624) | POS workspace |
| P7 | [#625](https://github.com/avuny/books/issues/625) | Regression, cleanup and release |

Documentation PR: [#617](https://github.com/avuny/books/pull/617).
