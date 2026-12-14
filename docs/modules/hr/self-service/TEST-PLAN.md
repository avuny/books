# Test plan — HR 12 Employee self-service

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

## Acceptance criteria to tests
| AC / rule | Layer | Test file > name | Status |
|---|---|---|---|
| AC1 no /me route accepts another employee id; tests probe id guessing | unit | self-service service spec > resolves the employee id only from the member link (findByUserId); no method accepts an employee id parameter | [ ] |
| AC1 id guessing | int | self-service.routes.int.test.ts > returns only the caller's own data when another employee id is guessed (never another employee's data, including in error messages — R4) | [ ] |
| AC1 id guessing | e2e | apps/web/e2e/specs/hr-self-service.e2e.ts > id-guessing probes (a signed-in member cannot reach another employee's /me data) | [ ] |
| AC2 sections vanish when the owning feature is off | unit | self-service service spec > omits a section from GET /me when its owning module is not effective (leave / attendance / expenses), without an error | [ ] |
| AC2 sections vanish | int | self-service.routes.int.test.ts > GET /me with hr_leave off returns no leave section (200, not an error); same for hr_attendance and hr_expenses off | [ ] |
| AC2 sections vanish | e2e | apps/web/e2e/specs/hr-self-service.e2e.ts > sections vanish when the owning feature is off (cards disappear, no error state) | [ ] |
| AC3 a member without an employee link gets a clear empty state | unit | self-service service spec > unlinked member gets the 200 empty state (`employee: null`, `sections: []`, `linked: false`); writes without a link fail 404 HR_SELF_EMPLOYEE_NOT_LINKED | [ ] |
| AC3 unlinked empty state | int | self-service.routes.int.test.ts > GET /me unlinked returns the 200 empty state; POST /me/profile-change-requests, POST /me/attendance/clock-in and POST /me/leave/requests unlinked return 404 HR_SELF_EMPLOYEE_NOT_LINKED | [ ] |
| AC3 unlinked empty state | e2e | apps/web/e2e/specs/hr-self-service.e2e.ts > unlinked member empty state (clear empty state, no other employee's data, no error) | [ ] |
| AC4 profile change requests need HR approval | unit | self-service service spec > requester cannot decide their own request (H12, 403); HR approver decides; decide twice refuses (invalid state); events hr_self.change_requested + hr_self.change_decided logged (H13) | [ ] |
| AC4 HR approval | int | self-service.routes.int.test.ts > runs the full profile-change-request lifecycle (create → HR approve → decided; requester decide refused; second decide refused; audit entries asserted in organizationActivityLogs) | [ ] |
| AC4 HR approval | e2e | apps/web/e2e/specs/hr-self-service.e2e.ts > profile-change-request approval (employee requests, HR approves in the UI, status becomes APPROVED) | [ ] |
| R1 employee id comes only from the authenticated member link | unit | self-service service spec > unlinked scoped actor sees nothing, never falls through to "all" (ZERO_EMPLOYEE_ID lesson) | [ ] |
| R2 each section appears only when its owning feature is enabled and entitled | int | self-service.routes.int.test.ts > GET /me with an owning module locked / frozen omits that section (200, not an error) | [ ] |
| R3 sensitive own data uses the own-record permission, not read_sensitive (profile part) | unit | self-service service spec > profile read masks nationalId / birthDate without read_sensitive:employee (D-EMP-3); own record visible via read:hr_self | [ ] |
| R3 sensitive own data uses the own-record permission (payslip part) | — | BLOCKED until payroll (#469) merges; the payslip card is hidden in v1 (no payroll logic, no fake data, no stub data) | [!] |
| R4 responses never include other employees' data, including in error messages | int | self-service.routes.int.test.ts > error responses for guessed ids carry no other employee's data (404, no leakage) | [ ] |
| H13 every state change writes an activity-log event | int | self-service.routes.int.test.ts > profile-change-request lifecycle asserts hr_self.change_requested + hr_self.change_decided in organizationActivityLogs; unit spec asserts the events per transition | [ ] |
| H14 tenant isolation per resource | int | self-service.routes.int.test.ts > returns 404 when another organization guesses a profile-change-request id (tenant isolation); rejects a user outside the organization on every read and write; refuses a profile-change request whose employee belongs to another organization; never serves leave / attendance / expense data for an employee from another organization through /me — the soft-reference paths (profile-change-request employee_id has no FK; only the service keeps tenants apart, Bot-001 review pattern from #754) | [ ] |
| H7 no-PII matrix | int | self-service.routes.int.test.ts > lists exclude sensitive fields (national id, birth date, bank data, compensation, payslips); masked without read_sensitive; never logged, never in activity metadata | [ ] |
| Locales en/ar parity | unit | self-service/locales.test.ts > identical keys, every code translated, placeholders match | [ ] |
| Enums + audit events | unit | self-service/constants.test.ts > lifecycles, HR_SELF_* codes, audit maps | [ ] |

## Checklist
- [ ] Unit: each service rule and state transition (by SPEC rule id) — R1–R4, H12 (requester ≠ decider), H13 (events per state change), profile-change-request lifecycle DRAFT/PENDING → APPROVED/REJECTED, canDisable blockers
- [ ] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry
- [ ] Posting documents: idempotency, reversal, concurrency, reconciliation (stock, journal) — [-] not applicable: the module posts no journals and never reads accounting tables; claims/balances are read through the owning expenses service
- [ ] Test builders added to test-support (through real endpoints) — enableHrSelfService / disableHrSelfService in factories.ts, used by the int test; enable-hr-modules.ts extended to six modules
- [ ] e2e main journey + permission-denied journey — hr-self-service.e2e.ts: AC1 id guessing, AC2 sections vanish, AC3 unlinked empty state, AC4 approval, viewer sees no write actions; zero test.fixme
- [ ] Locales en/ar parity, no raw keys
- [ ] a11y scan on list and form — axe wcag2a+wcag2aa in the e2e layout test (/me home + profile + change-request dialog, across narrow / Arabic RTL / dark / Arabic-RTL-mobile-dark)
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint
