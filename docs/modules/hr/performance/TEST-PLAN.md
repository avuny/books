# Test plan — HR 10 Performance management

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

## Acceptance criteria to tests
| AC / rule | Layer | Test file > name | Status |
|---|---|---|---|
| AC1 Weights must total 10000 bps to close | Integration + e2e | performance.int.test.ts > close refuses until weights total 10000; hr-performance.e2e.ts > goals + weights journey (goals 6000 + 4000 → close succeeds; 6000 + 3000 → 409 HR_REVIEW_WEIGHTS_INCOMPLETE) | [~] |
| AC2 Closed cycle refuses edits | Integration + e2e | performance.int.test.ts > closed cycle refuses edits; hr-performance.e2e.ts > closed-cycle journey (PATCH after close → 409 HR_REVIEW_CYCLE_INVALID_STATE; correction writes a revision entry) | [~] |
| AC3 Anonymous feedback below the minimum responder count is not shown | Integration + e2e | performance.int.test.ts > feedback hidden below threshold; hr-performance.e2e.ts > anonymous feedback journey (2 of 3 responders → neither aggregate nor count shown) | [~] |
| AC4 Visibility follows the manager chain | Integration + e2e | performance.int.test.ts > visibility matrix; hr-performance.e2e.ts > visibility journey (employee sees own, manager sees direct reports', other employee → 404, HR with read_all sees all) | [~] |
| R1 Goal weights in one cycle sum to 10000 bps before a review can close; goals with no cycle count toward no close | Integration | performance.int.test.ts > close weights (cycle goals only; personal drafts ignored) | [~] |
| R2 Closed cycle read-only; corrections are a new revision entry with reason | Integration | performance.int.test.ts > revisions (correction writes a row with reason; no update/delete route for revisions) | [~] |
| R3 360 feedback shown aggregated when anonymous, minimum responder count is a setting (default unset = not shown) | Integration | performance.int.test.ts > feedback aggregation (setting unset → not shown; setting 3, 2 responders → not shown; 3 responders → aggregate shown) | [~] |
| R4 Review content visible to the employee, the manager chain and HR only | Integration | performance.int.test.ts > scope (D-PERF-9: direct manager only in v1) | [~] |
| Goal CRUD: create/read/update/delete; delete refused unless DRAFT | Integration + e2e | performance.int.test.ts > goal lifecycle; hr-performance.e2e.ts > goals journey | [~] |
| Cycle CRUD + close: close refused while reviews are open | Integration + e2e | performance.int.test.ts > cycle close; hr-performance.e2e.ts > cycle admin journey | [~] |
| Template CRUD nested under cycles; review snapshots template sections + rating scale at creation | Integration | performance.int.test.ts > template snapshot (template edit after review creation leaves the review unchanged) | [~] |
| Review CRUD + close; delete refused when CLOSED or in a CLOSED cycle | Integration + e2e | performance.int.test.ts > review lifecycle; hr-performance.e2e.ts > review journey | [~] |
| Review starts only for an ACTIVE employee | Integration | performance.int.test.ts > review create refuses non-ACTIVE employee (D-PERF-10) | [~] |
| Feedback requests nested under reviews; only the respondent submits | Integration | performance.int.test.ts > feedback submit (non-respondent → 403 HR_FEEDBACK_FORBIDDEN) | [~] |
| My-goals list (`listMyGoals`) | Integration | performance.int.test.ts > my-goals | [~] |
| H7 Sensitive: no money and no read_sensitive in this module | — | [-] not applicable: performance has no money and no `read_sensitive` action (D-PERF-14); review text is protected by scope (D-PERF-9), covered by the visibility matrix above | [-] |
| H12 Nobody decides their own review (H12 analogue) | — | — open decision for R2: whether the reviewee may close their own review; record it before writing the case | [ ] |
| H13 Activity-log event per state change, no sensitive values | Integration | performance.int.test.ts > audit entries | [~] |
| H14 Cross-tenant isolation per resource | Integration | performance.int.test.ts > tenant isolation | [~] |
| Scope: own / direct reports / all applied in service | Integration | performance.int.test.ts > scope | [~] |
| Feature switch: writes refused while hr_performance off (403 HR_PERFORMANCE_MODULE_DISABLED); reads open; data retained on re-enable | Integration + e2e | performance.int.test.ts > entitlement; hr-performance.e2e.ts > with hr_performance disabled (UI list empty + sidebar absent + dialog refusal + API refusal + re-enable restores) | [~] |
| canDisable: DRAFT goals, DRAFT/OPEN cycles, non-CLOSED reviews, INVITED feedback block disabling (blockers as data); CLOSED cycles and CLOSED reviews do not | Unit (int-test fakes) + e2e | performance.int.test.ts > canDisable (fake-backed); hr-performance.e2e.ts > review journey (switch-off via the real module-switch endpoint refuses 409 MODULE_IN_USE with the blocker code, then succeeds) | [~] |
| ModuleFactsProvider wiring: hr_performance registered in MODULE_FACTS | E2E (through the switch endpoint) | hr-performance.e2e.ts > review journey (the 409 MODULE_IN_USE refusals above go through `moduleFactsProvider`) | [~] |
| My-goals UI tab | E2E | — not covered by a journey in this PR (tab renders on the goals page; arrange needs a goal for the caller) | [ ] |

## Checklist
- [~] Unit: each service rule and state transition (by SPEC rule id) — service rules covered by the int test's fake-backed cases; no standalone service spec (recruitment pattern: service spec exists — follow-up if Bot-001 asks for one)
- [~] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry — performance.int.test.ts (28 routes + every reachable error code)
- [ ] Posting documents: idempotency, reversal, concurrency, reconciliation (stock, journal) — [-] not applicable: performance posts nothing (D-HR-18, no pay linkage)
- [ ] Test builders added to test-support (through real endpoints) — `enableHrPerformance` / `disableHrPerformance` in test-support/factories.ts
- [ ] e2e main journey + permission-denied journey — main journeys (goals + weights, closed cycle, anonymous feedback, visibility) written in R2; the denied journey is the module-disabled test
- [x] Locales en/ar parity, no raw keys — R1: 289 leaves identical keys, 30 codes translated, 0 placeholder mismatches
- [ ] a11y scan on list and form
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint — Orval shim verified against operationIds (R2); full typecheck/lint is CI's proof (API-only environment runs no build)
