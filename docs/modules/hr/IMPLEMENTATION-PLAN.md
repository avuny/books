# HR suite: implementation plan

Source spec: [`SPEC.md`](SPEC.md) v0.1 · Status Proposed. The spec wins over this plan. Log deviations in [`PROGRESS.md`](PROGRESS.md).

## 1. How an agent executes
1. Read `AGENTS.md`, `.agents/workflows/new-module.md`, `SPEC.md`, your module SPEC, `PROGRESS.md`.
2. Run Phase 0 of your module first: answer the repository checks in `SPEC.md` section 10 by reading code. Record answers in PROGRESS.
3. Stop if any decision in your module SPEC section 9 is still OPEN in `DECISIONS.md`.
4. Build in order: contracts, db migration, server service and repository, RBAC, routes, route integration tests, codegen, web, copy, routes, e2e, product module gate wiring, verify.
5. One commit per task. Branch off `dev`. PR into `dev`. Never `main`.
6. Update PROGRESS in the same commit as the work. Tick nothing without evidence.

## 2. Phases and gates
| Phase | Modules | Gate to start | Gate to finish |
|---|---|---|---|
| P0 | none | HR owner assigned by Khaled, decisions D-HR-1 to D-HR-4 answered | Product module `hr` registered, repository checks answered |
| 1 | 01, 13, 02, 03, 04 | P0 gate | Isolation, sensitive-field matrix, scope tests green. Screens inspected en and ar. Feature switch on and off proven |
| 2 | 06, 05, 07, 12 | Phase 1 gate, rule sign-off owner named (D-HR-12), accounting accounts decided (D-HR-11) | Payroll reproducibility test, journal balance test, idempotent posting test |
| 3 | 08, 09, 10, 11, 14 | Phase 2 gate | Retention, visibility and report scope tests |
| 4 | 15 | Khaled asks for it | Module acceptance criteria |

## 3. Order inside Phase 1
01 employee with 13 security rules first (they share the registry work), then 02, then 03, then 04. Attendance and leave share the holiday function, built once in 03.

## 4. Risks
- Sensitive data leaks through list endpoints, logs or exports. Mitigation: H7 matrix test.
- Payroll rounding drift. Mitigation: integer minor units, half up, reproducibility test.
- Statutory figures baked into code. Mitigation: H9 and the forbidden-literal test in module 06.
- Worker request limits on payroll. Mitigation: H10 batching and idempotency.
- Migration number collisions with other PRs. Mitigation: H4 check at branch time and again before merge.
- Scope creep into accounting or party. Mitigation: services only.
