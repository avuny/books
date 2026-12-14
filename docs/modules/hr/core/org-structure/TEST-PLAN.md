# Test plan — HR 02 Organization structure

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

## Acceptance criteria to tests
| AC / rule | Layer | Test file > name | Status |
|---|---|---|---|
| AC1 CRUD per resource (department, branch, position, grade), isolated by organization | Integration | org-structure.routes.int.test.ts > lifecycle + tenant isolation | [ ] |
| AC2 Cycle in department parents is refused with a stable error code | Integration + unit | org-structure.routes.int.test.ts > conflicts and validation; org-structure.service.spec.ts > department cycle | [ ] |
| AC3 Deleting a referenced department, position or grade is refused and the item can be made INACTIVE | Integration | org-structure.routes.int.test.ts > conflicts and validation (referenced delete) | [ ] |
| AC4 Org chart returns only employees the caller may see and never includes sensitive fields | Integration | org-structure.routes.int.test.ts > org chart (scope + sensitive) | [ ] |
| R1 Department parent links must not create a cycle (checked in service inside the write transaction) | Unit | org-structure.service.spec.ts > department cycle | [ ] |
| R2 Referenced department / position / grade cannot be deleted; can be marked INACTIVE | Unit + integration | org-structure.service.spec.ts > referenced delete; routes int test > conflicts and validation | [ ] |
| R3 Planned headcount is advice only; exceeding it warns, does not block hiring | Unit | org-structure.service.spec.ts > vacancy / headcount warning | [ ] |
| R4 Org chart built from employee.manager_id + department.parent_id, read-only, one query per level, depth cap 10 with truncated flag | Integration + unit | org-structure.routes.int.test.ts > org chart; org-structure.service.spec.ts > org chart depth | [ ] |
| H14 Cross-tenant isolation per resource | Integration | org-structure.routes.int.test.ts > tenant isolation | [ ] |
| AC-H2 Sensitive-field matrix: grade band min/max never without read_sensitive:hr-grade, in any list, detail, export or log | Integration | org-structure.routes.int.test.ts > sensitive-field matrix | [ ] |
| Scope: own / direct reports / all applied in service (org chart visibility follows scope) | Integration + unit | org-structure.routes.int.test.ts > scope; org-structure.service.spec.ts > scope | [ ] |
| Security R5 Activity-log event per state change, no sensitive values | Integration | org-structure.routes.int.test.ts > audit entries | [ ] |
| Feature switch: writes refused while hr_core off; reads open; data retained on re-enable | Integration | org-structure.routes.int.test.ts > entitlement | [ ] |
| canDisable: unresolved drafts / pending approvals / dependent modules on / orphans block disabling (blockers as data) | Unit | org-structure.service.spec.ts > canDisable | [ ] |
| Vacancy = headcount_planned minus ACTIVE employees in the position, floored at 0 | Unit | org-structure.service.spec.ts > vacancy | [ ] |
| Head cleared on termination: head_employee_id set null when the head employee is terminated | Integration + unit | org-structure.routes.int.test.ts > head cleared; org-structure.service.spec.ts > head cleared | [ ] |
| Delete only unreferenced items; referenced delete refused with a stable code | Integration | org-structure.routes.int.test.ts > conflicts and validation | [ ] |
| AC-H6 Locales en/ar parity, no raw keys | Contract | locale parity test | [ ] |

No statutory figure appears anywhere in code or tests as truth.

## Checklist
- [ ] Unit: each service rule and state transition (by SPEC rule id)
- [ ] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry
- [ ] Posting documents: idempotency, reversal, concurrency, reconciliation (stock, journal) — [-] not applicable: org structure posts nothing
- [ ] Test builders added to test-support (through real endpoints)
- [ ] e2e main journey + permission-denied journey
- [ ] Locales en/ar parity, no raw keys
- [ ] a11y scan on list and form
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint
