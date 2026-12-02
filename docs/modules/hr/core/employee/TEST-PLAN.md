# Test plan — HR 01 Employee master

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

## Acceptance criteria to tests
| AC / rule | Layer | Test file > name | Status |
|---|---|---|---|
| AC1 Create/read/update/soft-delete a DRAFT employee; other org cannot read or list it | Integration | employee.routes.int.test.ts > lifecycle + tenant isolation | [ ] |
| AC2 Caller without read_sensitive:employee never receives national id, birth date or bank data in any response or audit log | Integration | employee.routes.int.test.ts > sensitive-field matrix | [ ] |
| AC3 manager_id cycle refused with a stable error code | Integration + unit | employee.routes.int.test.ts > conflicts and validation; employee.service.spec.ts > manager cycle | [ ] |
| AC4 Terminate keeps all history and refuses a second terminate | Integration | employee.routes.int.test.ts > lifecycle (terminate) | [ ] |
| AC5 Job history has one row per tracked change and cannot be edited through any route | Integration + unit | employee.routes.int.test.ts > lifecycle; employee.service.spec.ts > job history | [ ] |
| R1 Employee code generated per org, never reused or edited | Unit | employee.service.spec.ts > code generation | [ ] |
| R2 Termination sets TERMINATED + termination_date; nothing deleted | Integration | employee.routes.int.test.ts > lifecycle (terminate) | [ ] |
| R3 Sensitive fields masked without read_sensitive; never in logs | Integration | employee.routes.int.test.ts > sensitive-field matrix | [ ] |
| R4 At most one member link per employee and vice versa | Unit | employee.service.spec.ts > member link | [ ] |
| R5 manager_id cycle check in service inside the write transaction | Unit | employee.service.spec.ts > manager cycle | [ ] |
| R6 Job history row per tracked change, same transaction | Unit | employee.service.spec.ts > job history | [ ] |
| H14 Cross-tenant isolation per resource | Integration | employee.routes.int.test.ts > tenant isolation | [ ] |
| Security R2/R3 Scope: own / direct reports / all applied in service | Integration + unit | employee.routes.int.test.ts > scope; employee.service.spec.ts > scope | [ ] |
| Security R5 Activity-log event per state change, no sensitive values | Integration | employee.routes.int.test.ts > audit entries | [ ] |
| Feature switch: writes refused while hr_core off; reads open; data retained on re-enable | Integration | employee.routes.int.test.ts > entitlement | [ ] |
| canDisable: DRAFT employees block disabling (blockers as data) | Unit | employee.service.spec.ts > canDisable | [ ] |
| Delete only DRAFT with no history | Integration | employee.routes.int.test.ts > conflicts and validation | [ ] |

## Checklist
- [ ] Unit: each service rule and state transition (by SPEC rule id)
- [ ] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry
- [ ] Posting documents: idempotency, reversal, concurrency, reconciliation (stock, journal) — [-] not applicable: employee posts nothing
- [ ] Test builders added to test-support (through real endpoints)
- [ ] e2e main journey + permission-denied journey
- [ ] Locales en/ar parity, no raw keys
- [ ] a11y scan on list and form
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint
