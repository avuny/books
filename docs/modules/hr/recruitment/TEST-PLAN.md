# Test plan — HR 08 Recruitment (applicant tracking)

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

## Acceptance criteria to tests
| AC / rule | Layer | Test file > name | Status |
|---|---|---|---|
| AC1 Applicant moves through stages with an audit row per move | Integration + unit | recruitment.routes.int.test.ts > stage transitions + audit entries; recruitment.service.spec.ts > stage transitions | [ ] |
| AC2 Feedback is hidden from non-interviewers | Integration + unit | recruitment.routes.int.test.ts > feedback visibility; recruitment.service.spec.ts > feedback scope | [ ] |
| AC3 Hire creates a DRAFT employee exactly once (idempotent) | Integration + unit | recruitment.routes.int.test.ts > hire (idempotent); recruitment.service.spec.ts > hire | [ ] |
| AC4 Retention setting removes personal fields after the period while keeping aggregate counts | Integration + unit | recruitment.routes.int.test.ts > retention batch; recruitment.service.spec.ts > retention | [ ] |
| R1 Candidate data is personal data; retention + deletion on request are data-driven settings | Unit | recruitment.service.spec.ts > retention; consent | [ ] |
| R2 Feedback visible only to interviewers and HR roles | Integration + unit | recruitment.routes.int.test.ts > feedback visibility; recruitment.service.spec.ts > feedback scope | [ ] |
| R3 Hire creates a DRAFT employee with a link to the application; never ACTIVE, never compensation without HR confirmation | Integration + unit | recruitment.routes.int.test.ts > hire; recruitment.service.spec.ts > hire | [ ] |
| R4 Stages fixed in v1; illegal transition refused | Unit | recruitment.service.spec.ts > stage transitions | [ ] |
| R5 Applicant never merged automatically with an existing employee or applicant | Unit | recruitment.service.spec.ts > duplicate handling | [ ] |
| H7 Sensitive: offer proposed terms omitted from lists, masked without read_sensitive:hr_offer; feedback omitted from lists; never in logs or activity metadata | Integration | recruitment.routes.int.test.ts > sensitive-field matrix | [ ] |
| H13 Activity-log event per state change, no sensitive values | Integration | recruitment.routes.int.test.ts > audit entries | [ ] |
| H14 Cross-tenant isolation per resource | Integration | recruitment.routes.int.test.ts > tenant isolation | [ ] |
| Scope: own / direct reports / all applied in service | Integration + unit | recruitment.routes.int.test.ts > scope; recruitment.service.spec.ts > scope | [ ] |
| Feature switch: writes refused while hr_recruitment off; reads open; data retained on re-enable | Integration | recruitment.routes.int.test.ts > entitlement | [ ] |
| canDisable: DRAFT openings and pending offers block disabling (blockers as data) | Unit | recruitment.service.spec.ts > canDisable | [ ] |
| Opening headcount: hiredCount / remainingCount derived, never negative | Unit | recruitment.service.spec.ts > opening counts | [ ] |
| Delete only with no dependent rows (opening with applications refused; applicant with applications refused) | Integration | recruitment.routes.int.test.ts > conflicts and validation | [ ] |

## Checklist
- [ ] Unit: each service rule and state transition (by SPEC rule id)
- [ ] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry
- [ ] Posting documents: idempotency, reversal, concurrency, reconciliation (stock, journal) — [-] not applicable: recruitment posts nothing
- [ ] Test builders added to test-support (through real endpoints)
- [ ] e2e main journey + permission-denied journey
- [ ] Locales en/ar parity, no raw keys
- [ ] a11y scan on list and form
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint
