# HR 10 Performance management — Implementation Plan

| | |
|---|---|
| Version | 1.0 · 2026-12-11 |
| Status | in-progress |
| Owner | Avuny-Bot-007 |
| Specification | [SPEC.md](./SPEC.md) |
| Progress | [PROGRESS.md](./PROGRESS.md) |
| Test plan | [TEST-PLAN.md](./TEST-PLAN.md) |
| Architecture | docs/modules/hr/KICKOFF.md, docs/modules/hr/SHARED-SPEC.md |

## 0. Reading order and authority

Read in order: repo `AGENTS.md` and `.agents/` docs; `docs/modules/hr/KICKOFF.md`; `docs/modules/hr/performance/SPEC.md`; `docs/modules/hr/SHARED-SPEC.md`; `docs/modules/hr/REGISTRY.md`, `NAV.md`, `PROGRESS.md`; the onboarding module (`docs/modules/hr/onboarding/`, PR #1287) as the template; `.agents/workflows/new-module.md`.

Authoritative for: business requirements — SPEC.md; shared architecture — SHARED-SPEC.md and KICKOFF.md; implementation sequence — this plan and PROGRESS.md; progress/evidence — PROGRESS.md; test requirements — TEST-PLAN.md; owner decisions — issue #474 and #1206 (live board).

## 1. Existing implementation and prerequisites

| Capability | Current state | Evidence | Gap / constraint |
|---|---|---|---|
| Employee master (hard dep) | implemented | PR #513, migration 0076 | none |
| Org structure (hard dep) | implemented | PR #515, migration 0077 | none |
| Onboarding (template, sequence) | implemented | PR #1287 merged 2026-12-11, migration 0111 | D-ONB-1–15 proposals for rotation review |
| Recruitment (template) | implemented | PR #1209 merged 2026-12-10, migration 0108 | D-REC-6 retention unset (owner's) |
| Payroll (pay linkage) | not merged | #469 blocked by D-18 + D-HR-11 | D-HR-18: pay review from ratings is out of v1 — no pay linkage built |
| Leave (ON_LEAVE status) | implemented | PR #573, migration 0088 | Leave never writes ON_LEAVE today (D-PERF-10 note; flag on #467) |
| Attachments | module does not exist | docs/modules/attachments/SPEC.md, owner decisions pending | No bytes in HR tables; document panels stay hidden |
| canDisable machinery (#979) | landed | `ModuleFactsProvider`, `MODULE_IN_USE` in `packages/entitlements/src/module-switch.ts` | Wire `canDisablePerformance` in R2 (D-PERF-11) |
| Server intl registration | gap open | Committed `i18next.ts` lacks recruitment AND onboarding | D-PERF-15: ask on #1206 before copying the pattern in R2 |

Reusable: onboarding's contracts/registry/schema/server/web/e2e patterns; employee `findByIds` (display names) and `manager_id` chain-walk shape; leave `findDirectReportIds` (one-level direct reports); job-history append-only revision shape.

Must not duplicate: leave balance computation, expense totals, accounting posting (accounting service only), tax logic (Tax module owns it).

## 2. Scope and boundaries

### In scope
- Goals (CRUD + my-goals), review cycles (CRUD + close), review templates nested under cycles, reviews (CRUD + close), 360 feedback requests nested under reviews, review revisions (append-only).
- Registry, product module, locales en/ar, module gate + canDisable, docs.

### Out of scope
- Automatic pay changes from ratings (D-HR-18, out of v1).
- Auto-valuation of anything; rating scales are data, never code.
- Multi-level manager-chain scope (direct manager only in v1, D-PERF-9).
- Statutory figures of any kind (DRAFT only, never activated).

### Domain ownership
| Domain | Owns | Consumes | Must not duplicate |
|---|---|---|---|
| hr_performance | Goals, cycles, templates, reviews, feedback, revisions | Employee read, org-structure read (calibration refs) | Leave/expense/accounting logic, tax logic |
| hr_payroll | Pay review linkage (out of v1) | Closed reviews (future) | — |
| accounting | Posting (none for performance) | — | — |

## 3. Open decisions and risks

| ID | Decision / risk | Recommended default | Owner | Blocks | Status |
|---|---|---|---|---|---|
| D-PERF-1–16 | See PROGRESS.md decision log | As recorded there | Rotation review | R2 service design | proposal |
| D-PERF-17–20 | R1 build decisions (status-via-PATCH, singular names, revision codes, anonymous default) | As recorded in PROGRESS.md | Rotation review | R2 service design | proposal |
| D-HR-18 | Pay review linkage stays out of v1 | No pay linkage built | Owner | — | APPROVED 2026-12-01 |
| Server intl | Committed `i18next.ts` lacks recruitment AND onboarding | Ask on #1206; do not silently commit a 3-namespace regeneration | Rotation review | R2 server locales | open |
| H12 analogue | Whether the reviewee may close their own review | Record before writing the case | Rotation review | R2 close rule | open |

Never treat a recommendation as approval.

## 4. Dependency graph

```
hr_core (employee, org-structure) ──hard──> hr_performance
attachments ──soft (no bytes in HR tables)──> hr_performance
hr_payroll ──soft (pay linkage, out of v1)──> hr_performance
```

Acyclic: performance depends on hr_core only (hard); nothing depends on performance.

## 5. Phases and gates

| Phase | Outcome | Depends on | Issue | Gate / evidence | Status |
|---|---|---|---|---|---|
| R1 | Contracts, registry, schema, migration | #473 merged | #474 | CI green on exact head; snapshot flagged for agent-001 | done (unmerged) |
| R2 | Server, web, e2e, gate | R1 | #474 | CI green + screenshots inspected | todo |
| R3 | PR, review, merge | R2 | #474 | Review record on exact head + Merge gate green | todo |

### Phase R1 — Contracts, registry, schema, migration
| Task ID | Task | Scope | Done when | Tests / evidence | Issue | Status |
|---|---|---|---|---|---|---|
| R1-01 | Contracts | `packages/contracts/src/performance/` | Locales parity + schema tests | Constants/schemas/locales tests | #474 | [x] |
| R1-02 | Registry | product-modules, registry, role locales, modes, app-catalog | Catalog + module-deps tests pass | CI | #474 | [x] |
| R1-03 | Schema + migration | 6 tables, relations, 0112 (PROVISIONAL) + snapshot + journal | Migrations match schema | CI; agent-001 verifies snapshot | #474 | [x] |
| R1-04 | Docs | PROGRESS, TEST-PLAN, IMPLEMENTATION-PLAN, NAV/REGISTRY, HR PROGRESS, CHANGELOG | Committed in R1 | This file | #474 | [x] |

### Phase R2 — Server, web, e2e, gate
| Task ID | Task | Scope | Done when | Tests / evidence | Issue | Status |
|---|---|---|---|---|---|---|
| R2-01 | Server module | Repositories, services, rules, mapper, errors, permissions, deps, canDisable, fakes | Service spec + int tests pass | CI | #474 | [ ] |
| R2-02 | API routes | 28 endpoints, one file per endpoint, `routes.ts` mount, gate + deps tests | Route int tests cover every route + error | CI | #474 | [ ] |
| R2-03 | Web feature | `performance-module`, routes, en/ar | routeTree regenerated by agent-001; typecheck green | CI | #474 | [ ] |
| R2-04 | e2e + screenshots | Journeys + one screenshot per AC | Screenshots from exact head, inspected | PR | #474 | [ ] |
| R2-05 | Gate + canDisable | #979 machinery wiring | Disable/refuse covered by tests | CI | #474 | [ ] |

### Endpoint inventory (28, D-PERF-3)
Goals CRUD 5 + my-goals 1 (GET `/hr/goals/my-goals`, before `/{goalId}`) + cycles CRUD+close 6 + templates nested CRUD 5 + reviews CRUD+close 6 + feedback nested CRUD 5. Writes check permission before the module gate; reads are not gated; lifecycle moves are POST-only, except status moves through PATCH (D-PERF-17).

## 6. Issue and PR boundaries

| Issue | Phase/task | Goal | Dependencies | Expected PR |
|---|---|---|---|---|
| #474 | R1–R3 | Performance management module | #473 merged | One PR `bot-007/hr-performance` → dev |

## 7. Verification strategy

- Contracts unit tests (done in R1; CI to confirm).
- Service unit tests per SPEC rule; route int tests per endpoint (401, 403, tenant isolation, 422, domain errors, happy path, audit entry).
- DB constraints via migration + `Migrations match the schema`; snapshot verified by agent-001 with `drizzle-kit generate`.
- e2e main + permission-denied journeys; screenshots inspected from the exact head.
- Locales parity, typecheck, lint, codegen clean.
- Do not state tests have passed until they have run.

## 8. Rollout and rollback

Feature-gated by product module `hr_performance` (`defaultOn: true` for Pro/Max, Free locked). Migration 0112 (provisional) is additive only (6 new tables, no ALTER of existing tables). Rollback: disable the module (data and grants stay, H11); the migration is append-only and is never reverted in place.

## 9. Definition of Done

- [ ] Every SPEC acceptance criterion maps to implementation and named test evidence.
- [ ] Required phase gates pass.
- [ ] All implementation issues and PRs are linked; open PR is not Done.
- [ ] Tenant/security/domain invariants are tested.
- [ ] Migrations/data are reconciled against fresh and legacy fixtures.
- [ ] Accounting/stock/subledger totals reconcile where relevant.
- [ ] Docs, PROGRESS, TEST-PLAN, registry and package TODOs are synchronized.
- [ ] CI, typecheck, lint and generated clients are verified.
- [ ] Owner release approval exists where required.
