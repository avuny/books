# <Initiative / Module> — Implementation Plan

| | |
|---|---|
| Version | 1.0 · YYYY-MM-DD |
| Status | proposed / approved / in-progress / complete |
| Owner | product owner / team |
| Specification | [SPEC.md](./SPEC.md) |
| Progress | [PROGRESS.md](./PROGRESS.md) |
| Test plan | [TEST-PLAN.md](./TEST-PLAN.md) |
| Architecture | linked ADR / architecture document |

## 0. Reading order and authority

List the exact root/nested AGENTS.md files, architecture decisions, module specs, source modules and required skills/workflows.

State which document is authoritative for:
- business requirements;
- shared architecture/domain ownership;
- implementation sequence;
- progress/evidence;
- test requirements;
- owner decisions.

## 1. Existing implementation and prerequisites

Summarize evidence-backed current behavior. Link exact source paths, merged PRs, issues, migrations and tests.

| Capability | Current state | Evidence | Gap / constraint |
|---|---|---|---|
| ... | implemented / partial / planned / in progress / blocked / unknown | ... | ... |

Record reusable components and existing issues/PRs. Identify what must not be duplicated.

## 2. Scope and boundaries

### In scope
- ...

### Out of scope
- ...

### Domain ownership
| Domain | Owns | Consumes | Must not duplicate |
|---|---|---|---|
| ... | ... | ... | ... |

## 3. Open decisions and risks

| ID | Decision / risk | Recommended default | Owner | Blocks | Status |
|---|---|---|---|---|---|
| D1 | ... | ... | product / accounting / security | ... | open / decided |

Never treat a recommendation as approval.

## 4. Dependency graph

Insert a Mermaid dependency graph or equivalent text diagram. The graph must be acyclic.

## 5. Phases and gates

| Phase | Outcome | Depends on | Issue(s) | Gate / evidence | Status |
|---|---|---|---|---|---|
| P0 | audit / decisions | none | #... | owner-reviewed evidence | [ ] |
| P1 | foundation | P0 | #... | tests + migration evidence | [ ] |

### Phase P0 — <name>

| Task ID | Task | Scope | Done when | Tests / evidence | Issue | Status |
|---|---|---|---|---|---|---|
| P0-01 | ... | ... | ... | ... | #... | [ ] |

Repeat per phase. Each acceptance criterion in SPEC must map to a task and test.

## 6. Issue and PR boundaries

List the overall tracker, concept trackers and one bounded task issue per deliverable. Split work by source-domain owner, shared contract, risky migration or separate approval gate.

| Issue | Phase/task | Goal | Dependencies | Expected PR |
|---|---|---|---|---|
| #... | P0-01 | ... | none | one PR |

## 7. Verification strategy

List commands and test layers by phase. Include:
- unit/service rules;
- API/tenant/RBAC/entitlement tests;
- DB constraints and fresh/legacy migration fixtures;
- idempotency, concurrency, retry, reversal;
- accounting/stock/subledger reconciliation;
- UI/e2e, locales, RTL and accessibility;
- provider/webhook/import recovery;
- production-like smoke/release checks.

Do not state tests have passed until they have run.

## 8. Rollout and rollback

Document feature gates, migration preflight, backfill strategy, monitoring, rollback/forward-fix strategy and owner-controlled release steps.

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
