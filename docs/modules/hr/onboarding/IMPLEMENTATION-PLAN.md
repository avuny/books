# HR 09 Onboarding and offboarding — Implementation Plan

| | |
|---|---|
| Version | 1.0 · 2026-12-10 |
| Status | in-progress |
| Owner | Avuny-Bot-007 |
| Specification | [SPEC.md](./SPEC.md) |
| Progress | [PROGRESS.md](./PROGRESS.md) |
| Test plan | [TEST-PLAN.md](./TEST-PLAN.md) |
| Architecture | docs/modules/hr/KICKOFF.md, docs/modules/hr/SHARED-SPEC.md |

## 0. Reading order and authority

Read in order: repo `AGENTS.md` and `.agents/` docs; `docs/modules/hr/KICKOFF.md`; `docs/modules/hr/onboarding/SPEC.md`; `docs/modules/hr/SHARED-SPEC.md`; `docs/modules/hr/REGISTRY.md`, `NAV.md`, `PROGRESS.md`; the recruitment module (`docs/modules/hr/recruitment/`, PR #1209) as the template; `.agents/workflows/new-module.md`.

Authoritative for: business requirements — SPEC.md; shared architecture — SHARED-SPEC.md and KICKOFF.md; implementation sequence — this plan and PROGRESS.md; progress/evidence — PROGRESS.md; test requirements — TEST-PLAN.md; owner decisions — issue #473 and #1206 (live board).

## 1. Existing implementation and prerequisites

| Capability | Current state | Evidence | Gap / constraint |
|---|---|---|---|
| Employee master (hard dep) | implemented | PR #513, migration 0076 | none |
| Recruitment (template, sequence) | implemented | PR #1209 merged 2026-12-10, migration 0108 | D-REC-6 retention unset (owner's); #1220 journey follow-up |
| Payroll (soft dep, settlement) | not merged | #469 blocked by D-18 + D-HR-11 | D-ONB-6: no rule engine; settlement is proposals only |
| Leave (soft dep, balances) | implemented | PR #573, migration 0088 | Balance is days, no daily-rate source (D-ONB-3) |
| Expenses (soft dep, recoveries) | implemented | PR #754, migration 0095 | Full-loan recovery needs expenses-side logic (D-ONB-4) |
| Accounting posting | not available for settlements | `SALARIES_PAYABLE` not a mapping key; no `final_settlement` event | D-ONB-2: post refused until accounting owner lands it |
| Employee hired event | does not exist | No `employee.hired` in audit events | D-ONB-13: no auto-start |
| canDisable machinery (#979) | landed | `ModuleFactsProvider`, `MODULE_IN_USE` in `packages/entitlements/src/module-switch.ts` | Wire `canDisableOnboarding` in R2 |

Reusable: recruitment's contracts/registry/schema/server/web/e2e patterns; leave `sumLedgerHalfUnitsByKind` + `computeBalance`; expenses `sumOpenAdvancesForEmployee`, `sumOpenLoanOutstandingForEmployee`, `markAdvanceRecovered`; attendance holiday resolver (`resolveDayType`, `weekdayOf`, `workDateInTimezone`).

Must not duplicate: holiday resolver, leave balance computation, expense totals, accounting posting (accounting service only).

## 2. Scope and boundaries

### In scope
- Checklist templates (ONBOARDING/OFFBOARDING) + nested template items.
- Checklist instances + nested instance items, my-tasks, asset handovers.
- Final settlements + lines (proposals with cited sources), review/approve/post (post refused until accounting lands).
- Registry, product module, locales en/ar, module gate + canDisable, docs.

### Out of scope
- Automatic payout (settlement is always a reviewed proposal).
- Auto-valuation of leave, salary derivation, loan recovery application (payroll/expenses owners).
- R5 payslip access (payroll follow-up).
- Hire→onboarding auto-start (no event exists).
- Statutory figures of any kind (DRAFT only, never activated).

### Domain ownership
| Domain | Owns | Consumes | Must not duplicate |
|---|---|---|---|
| hr_onboarding | Templates, instances, handovers, settlements | Employee read, leave balances, expense totals, holiday resolver | Leave/expense/accounting logic |
| accounting | Mapping keys, posting templates, `final_settlement` event | Settlement approval (future) | — |
| hr_payroll | Settlement application to payroll | Approved settlement lines (future) | — |

## 3. Open decisions and risks

| ID | Decision / risk | Recommended default | Owner | Blocks | Status |
|---|---|---|---|---|---|
| D-ONB-1–16 | See PROGRESS.md decision log | As recorded there | Rotation review | R2 service design | proposal |
| D-HR-17 | Notice/end-of-service rule data | Owner's to set; no invented figures | Owner | Settlement rule data only | open |
| Server intl | Recruitment locale files exist but `i18next.ts` has zero recruitment matches | Resolve registration gap before copying pattern in R2 | Rotation review | R2 server locales | open |

Never treat a recommendation as approval.

## 4. Dependency graph

```
hr_core (employee) ──hard──> hr_onboarding
hr_payroll ──soft (settlement)──> hr_onboarding
hr_leave ──soft (leave payout)──> hr_onboarding
hr_expenses ──soft (recoveries)──> hr_onboarding
accounting ──soft (posting)──> hr_onboarding
attachments ──soft (no bytes in HR tables)──> hr_onboarding
```

Acyclic: onboarding depends on payroll/leave/expenses; none depend on onboarding.

## 5. Phases and gates

| Phase | Outcome | Depends on | Issue | Gate / evidence | Status |
|---|---|---|---|---|---|
| R1 | Contracts, registry, schema, migration | #472 merged | #473 | CI green on exact head; snapshot flagged for agent-001 | done (unmerged) |
| R2 | Server, web, e2e, gate | R1 | #473 | CI green + screenshots inspected | in progress |
| R3 | PR, review, merge | R2 | #473 | Review record on exact head + Merge gate green | todo |

### Phase R1 — Contracts, registry, schema, migration
| Task ID | Task | Scope | Done when | Tests / evidence | Issue | Status |
|---|---|---|---|---|---|---|
| R1-01 | Contracts | `packages/contracts/src/onboarding/` | Locales parity + schema tests | Constants/schemas/locales tests | #473 | [x] |
| R1-02 | Registry | product-modules, registry, role locales, modes, app-catalog | Catalog + module-deps tests pass | CI | #473 | [x] |
| R1-03 | Schema + migration | 7 tables, relations, 0109 + snapshot + journal | Migrations match schema | CI; agent-001 verifies snapshot | #473 | [x] |
| R1-04 | Docs | PROGRESS, TEST-PLAN, IMPLEMENTATION-PLAN, NAV/REGISTRY, HR PROGRESS, CHANGELOG | Committed in R1 | This file | #473 | [x] |

### Phase R2 — Server, web, e2e, gate
| Task ID | Task | Scope | Done when | Tests / evidence | Issue | Status |
|---|---|---|---|---|---|---|
| R2-01 | Server module | Repositories, services, rules, mapper, errors, permissions, deps, canDisable, fakes | Service spec + int tests pass | CI | #473 | [ ] |
| R2-02 | API routes | One file per endpoint, `routes.ts` mount, gate + deps tests | Route int tests cover every route + error | CI | #473 | [ ] |
| R2-03 | Web feature | `onboarding-module`, routes, en/ar | routeTree regenerated by agent-001; typecheck green | CI | #473 | [ ] |
| R2-04 | e2e + screenshots | Journeys + one screenshot per AC | Screenshots from exact head, inspected | PR | #473 | [ ] |
| R2-05 | Gate + canDisable | #979 machinery wiring | Disable/refuse covered by tests | CI | #473 | [ ] |

## 6. Issue and PR boundaries

| Issue | Phase/task | Goal | Dependencies | Expected PR |
|---|---|---|---|---|
| #473 | R1–R3 | Onboarding + offboarding module | #472 merged | One PR `bot-007/hr-onboarding` → dev |

## 7. Verification strategy

- Contracts unit tests (done in R1; CI to confirm).
- Service unit tests per SPEC rule; route int tests per endpoint (401, 403, tenant isolation, 422, domain errors, happy path, audit entry).
- DB constraints via migration + `Migrations match the schema`; snapshot verified by agent-001 with `drizzle-kit generate`.
- e2e main + permission-denied journeys; screenshots inspected from the exact head.
- Locales parity, typecheck, lint, codegen clean.
- Do not state tests have passed until they have run.

## 8. Rollout and rollback

Feature-gated by product module `hr_onboarding` (`defaultOn: true` for Pro/Max, Free locked). Migration 0109 is additive only (7 new tables, no ALTER of existing tables). Rollback: disable the module (data and grants stay, H11); the migration is append-only and is never reverted in place.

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
