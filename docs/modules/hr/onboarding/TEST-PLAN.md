# Test plan — HR 09 Onboarding and offboarding

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

## Acceptance criteria to tests
| AC / rule | Layer | Test file > name | Status |
|---|---|---|---|
| AC1 template creates instance with right due dates | Service unit + route int | onboarding service spec + route int tests | [ ] |
| AC2 settlement matches a hand-calculated example using TEST rule data | Service unit (TEST data only, no statutory figures) | onboarding service spec | [ ] |
| AC3 unrecovered balances surfaced + approval note | Service unit + route int | onboarding service spec + route int tests | [ ] |
| AC4 completing checklist does not change employee status | Service unit + route int | onboarding service spec + route int tests | [ ] |
| R1 instance follows module 01 status rules | Service unit | onboarding service spec | [ ] |
| R3 settlement never writes off a balance silently | Service unit | onboarding service spec | [ ] |
| R4 offboarding checklist does not terminate the employee | Service unit | onboarding service spec | [ ] |
| R5 leaving employees keep read access to own payslips (payroll follow-up, D-ONB-5) | — | Deferred to payroll; not in this PR | [-] |
| D-ONB-2 posting refused until accounting lands | Service unit + route int | onboarding service spec + route int tests | [ ] |
| D-ONB-3 leave value never auto-computed | Service unit | onboarding service spec | [ ] |
| D-ONB-4 recovery capped at outstanding balance | Service unit | onboarding service spec | [ ] |
| H12 no self-approval (settlement approve) | Service unit + route int | onboarding service spec + route int tests | [ ] |
| H14 cross-tenant isolation per resource | Route int | onboarding route int tests | [ ] |
| H7 sensitive amounts masked without read_sensitive | Route int | onboarding route int tests | [ ] |
| H11 disable never deletes data, refuses writes | Service unit + route int | onboarding service spec + route int tests | [ ] |
| Locales en/ar parity, no raw keys | Contracts unit | onboarding locales.test.ts | [x] |
| Contracts enums and schema rules | Contracts unit | onboarding constants.test.ts, schemas.test.ts | [x] |
| e2e main journey (template → instance → complete) + permission-denied journey | Web e2e | hr-onboarding.e2e.ts | [ ] |
| e2e settlement journey (draft → lines → review → approve → post refused) | Web e2e | hr-onboarding.e2e.ts | [ ] |

## Checklist
- [x] Contracts unit: constants, schemas, locales parity (R1; CI to confirm)
- [ ] Unit: each service rule and state transition (by SPEC rule id)
- [ ] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry
- [ ] Posting documents: idempotency, reversal, concurrency, reconciliation (stock, journal) — N/A for posting (refused until accounting lands); idempotency of instance creation covered
- [ ] Test builders added to test-support (through real endpoints)
- [ ] e2e main journey + permission-denied journey
- [ ] Locales en/ar parity, no raw keys
- [ ] a11y scan on list and form
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint
