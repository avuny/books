# HR 13 security: test plan

Issue #464. Each acceptance criterion in `SPEC.md` section 8 maps to a
named test below. Audit emission is screen-less: there is no UI surface
for a sensitive-read entry, so the proof is integration assertions on
the activity-log rows plus e2e API assertions on the exact head
(screen-less exception, named here). The UI-visible legs — role-editor
scope labels and masked-field locks — are screenshot evidence on the PR.

| Criterion | Test | Proves |
|---|---|---|
| AC1 | Employee, grade, offer, final-settlement (including standalone lines) and self-service proposal masking tests in the owning modules' service/integration tests | No sensitive field without `read_sensitive`, in detail, list or write responses; line amounts and proposed national id / birth date included |
| AC1 / D-SEC-2/3/4 | `hr-security/__tests__/sensitive-read-audit.spec.ts` plus the emit assertions in the employee, org-structure, recruitment, onboarding and self-service tests | Exactly one `*.sensitive_read` entry per unmasked disclosure, none when masked/denied/404, metadata exactly `{ grant, surface }`, seeded sensitive values never in the entries, and a failing required entry masks the response while the write stands |
| AC2 / D-SEC-7 | `hr-security/__tests__/hr-scope-resolver.spec.ts` | Owner/Administrator all; widest scope wins; deny beats allow per action; no grant resolves to own; explicit deny of `scope_own` suppresses the linked row and the user ids; unlinked own/direct-reports see nothing; direct-reports user ids include report user ids |
| AC2 | Scope describes in the employee, attendance, leave, expenses, recruitment, onboarding, performance, training and reports integration tests, including the denied-own-scope legs (onboarding instances/settlements/my-tasks, performance my-goals, training my-certificates) | Own / direct-reports / all narrowing per scoped resource, scope-404 instead of existence leaks, and a present resolver's null `employeeId` never falls back to the user link |
| AC2 / D-SEC-10 | Reports integration scope tests and `hr-reports.e2e.ts` scope 404 leg | Unlinked narrowed actor gets `HR_REPORT_NOT_FOUND` on data, export and widgets; linked narrowed actor gets narrowed aggregates |
| AC2 | `hr-performance.e2e.ts` AC4 journey and 404 leg; `hr-training.e2e.ts` scope 404 leg | End to end: reviewee own, manager direct-reports, HR all, grant-holding outsider 404; enrollment/certification outsider 404 |
| AC3 | Module-gate journeys in the HR e2e specs; seed sync keeps statements whose resource/action stays in the registry | Disabling `hr_core` (or a module) keeps role grants, including `hr_scope` actions; re-enabling restores them |
| AC4 | Activity-log assertions in the owning modules' integration tests (state-change rows plus sensitive-read rows, exact action lists) | Every state change and every unmasked sensitive disclosure writes a row with actor, resource id and no sensitive values |
| D-SEC-9 | `packages/contracts/src/role/system-roles.test.ts` | The five D-HR-22 roles carry exactly the derived HR statements, scope action and labels; HR Officer has no `read_sensitive` |
