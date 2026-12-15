# Test plan — HR 14 Reports

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

Status 2026-12-11: all layers below are written and on branch `bot-007/hr-reports` — `reports.int.test.ts` (35 fake-backed tests over the 10 endpoints) and `hr-reports.e2e.ts` (AC1/AC2/AC3 + module gate journeys, en/ar screenshot pair per criterion, scope-404 `test.fixme` naming #464) — CI fix rounds 2-3 have run on PR #1374, but the PR is mergeable-dirty against dev `8044676` and no CI has run on the integrated head, so every row stays unticked until CI green on that exact head proves it. Dev integration 2 (migration renumbered to provisional 0116 after #997 took 0115) changes no test; the int-shard plan now carries both the reports entry and dev's email-delivery-events tenant entry.

## Acceptance criteria to tests
| AC / rule | Layer | Test file > name | Status |
|---|---|---|---|
| AC1 Headcount at a past month end matches the snapshot | Integration + e2e | reports.int.test.ts > snapshot capture then employee change leaves past month-end headcount unchanged (latest version wins, re-capture writes a new version); hr-reports.e2e.ts > "AC1: past month-end headcount matches the snapshot" | [ ] |
| AC2 A caller without the payroll sensitive grant cannot open payroll cost | Integration + e2e | reports.int.test.ts > payroll cost refused without read_payroll_cost, refused without read_sensitive, and with both returns HR_REPORT_SOURCE_UNAVAILABLE while #469 is unmerged (no cost fields in any payload); hr-reports.e2e.ts > "AC2: payroll cost stays closed without the sensitive grant" | [ ] |
| AC3 Widgets distinguish loading, failure and real zero | Web unit + e2e | dashboard widget schema/card tests > malformed data is an error, never zero; hr-reports.e2e.ts > "AC3: widgets distinguish loading, failure and real zero" | [ ] |
| AC4 Reports never read another module's tables directly (review check) | Review + unit | module-deps import scan (reports edges declared as soft dependencies); PR review states the port/import list — no foreign table imports in the reports module | [ ] |
| Catalog: six reports, availability per source module, permitted flags | Integration | reports.int.test.ts > catalog (source off = SOURCE_MODULE_DISABLED, payroll = SOURCE_UNAVAILABLE, Viewer plain read gets no report data) | [ ] |
| Headcount/turnover definitions (D-REP-8/9) | Integration | reports.int.test.ts > counted statuses, movement by hire/termination date, turnover basis points + numerator/denominator, zero denominator null rate | [ ] |
| Absence/lateness derivation (D-REP-10) | Integration | reports.int.test.ts > expected employee-days, absent vs approved-leave days, lateness aggregates, 92-day bound HR_REPORT_PERIOD_TOO_LONG | [ ] |
| Leave liability exact days (D-REP-11) | Integration | reports.int.test.ts > positive balances only by leave type/department in halfUnits, no money fields, no journal | [ ] |
| Certificates expiring + mandatory gap (D-REP-12) | Integration + e2e | reports.int.test.ts > org-timezone expiry boundary, active-employee gap denominator, report permission only | [ ] |
| Export (D-REP-15) | Integration | reports.int.test.ts > CSV needs export + per-report permission, same bounded rows, no sensitive fields, hr_report.exported event | [ ] |
| Snapshot capture/list (D-REP-2) | Integration | reports.int.test.ts > capture creates version 1 then 2, invalid month HR_REPORT_SNAPSHOT_INVALID_MONTH, hr_report.snapshot_captured event, list pagination | [ ] |
| H7/AC-H2 Sensitive-field matrix | Integration | reports.int.test.ts > no national id, birth date, bank, compensation or payslip field on any report, catalog, snapshot or export payload or log metadata | [ ] |
| H14/AC-H3 Cross-tenant isolation | Integration | reports.int.test.ts > cross-org department/branch/snapshot ids read nothing on every endpoint | [ ] |
| Scope own / direct-reports / all (D-REP-5) | Integration + e2e | reports.int.test.ts > scope (fake-covered own/direct legs); e2e scope-404 leg test.fixme while #464 scoped grants are dormant | [ ] |
| Feature switch on/off (D-REP-14, AC-H1) | Integration + e2e | reports.int.test.ts > entitlement (routes refuse while hr_reports off, permission checked first); hr-reports.e2e.ts > module-gate journey (sidebar/widgets gone, re-enable restores data and grants) | [ ] |
| Soft-dependency enforcement (D-REP-7) | Integration | reports.int.test.ts > absence/leave/certificates refused HR_REPORT_SOURCE_MODULE_DISABLED when the owning module is off, headcount unaffected | [ ] |
| canDisable always allows; MODULE_FACTS wiring (D-REP-14) | Unit (int-test fakes) + e2e | reports.int.test.ts > canDisableReports allowed with snapshot history present; e2e module-gate journey through the real switch endpoint | [ ] |
| Bounds (D-REP-16, R5) | Integration | reports.int.test.ts > period over 366 days refused, page size capped at 100, from after to HR_REPORT_INVALID_PERIOD | [ ] |
| Contracts constants/schemas/locales | Unit | packages/contracts/src/reports/{constants,schemas,locales}.test.ts | [~] written in R1, not yet run in CI |

## Checklist
- [ ] Unit: each service rule and state transition (by SPEC rule id) — service rules covered by the int test's fake-backed cases (training/performance precedent)
- [ ] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry — reports.int.test.ts written (35 tests, 10 routes + every reachable error code), not yet executed
- [ ] Posting documents: idempotency, reversal, concurrency, reconciliation (stock, journal) — [-] not applicable: reports posts nothing and moves no money (D-REP-11/16); snapshot capture versioning is AC1 above
- [ ] Test builders added to test-support (through real endpoints) — `enableHrReports` factory + e2e arrange helper
- [ ] e2e main journey + permission-denied journey — hr-reports.e2e.ts written (AC1/AC2/AC3 + module gate, en/ar screenshot pair per criterion), not yet executed or inspected
- [~] Locales en/ar parity, no raw keys — R1 contracts locales staged with parity + error-coverage tests; CI locales test is the proof, not yet run
- [ ] a11y scan on list and form
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint — CI is the proof (R1 staging runs no build)
