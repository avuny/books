# Test plan — HR 09 Onboarding and offboarding

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

## Acceptance criteria to tests
| AC / rule | Layer | Test file > name | Status |
|---|---|---|---|
| AC1 Template creates an instance with the right due dates | Integration + e2e | onboarding.int.test.ts > instance due dates; hr-onboarding.e2e.ts > onboarding journey (start 2026-12-01, offsets 0/5 → instance due 2026-12-06, item dues 2026-12-01/2026-12-06) | [~] |
| AC2 Settlement matches a hand-calculated example using TEST rule data | Integration + e2e | onboarding.int.test.ts > settlement totals; hr-onboarding.e2e.ts > settlement journey (earnings 50000 + 30000, recoveries 90000 → net -10000, unrecovered 10000) | [~] |
| AC3 Unrecovered balances are surfaced and need an approval note | Integration + e2e | onboarding.int.test.ts > approval note required; hr-onboarding.e2e.ts > settlement journey (approve without note → 422 HR_FINAL_SETTLEMENT_APPROVAL_NOTE_REQUIRED; with note → APPROVED) | [~] |
| AC4 Completing the checklist does not change employee status | Integration + e2e | onboarding.int.test.ts > completion keeps employee status; hr-onboarding.e2e.ts > onboarding journey (employee still ACTIVE after instance COMPLETED) | [~] |
| R1 Starting an instance for a terminated/draft employee follows module 01 status rules | Integration | onboarding.int.test.ts > instance create refuses TERMINATED employee | [~] |
| R2 Settlement lines computed with the same rule engine as payroll; approved settlement posts through accounting as final_settlement | — | [-] not applicable in v1: no rule engine exists (D-ONB-6 deviation); posting refuses HR_FINAL_SETTLEMENT_POSTING_UNAVAILABLE until the accounting owner lands SALARIES_PAYABLE + the event (D-ONB-2), covered by onboarding.int.test.ts > post refuses + hr-onboarding.e2e.ts > settlement journey | [~] |
| R3 Settlement never writes off a balance silently; unrecovered amounts need an explicit approval note | Integration + e2e | onboarding.int.test.ts > approval note required; hr-onboarding.e2e.ts > settlement journey | [~] |
| R4 Completing an offboarding checklist does not terminate the employee | Integration + e2e | onboarding.int.test.ts > completion keeps employee status; hr-onboarding.e2e.ts > onboarding journey | [~] |
| R5 Leaving employees keep read access to their own payslips for the period set in data | — | [-] not applicable in v1: payslips are payroll (#469, unmerged) — model the period setting, actual access is a payroll follow-up (D-ONB-5) | [-] |
| Template CRUD: create/read/update/delete; delete refused while instances exist | Integration + e2e | onboarding.int.test.ts > template conflicts; hr-onboarding.e2e.ts > onboarding journey (update shows on templates tab; delete → 409 HR_CHECKLIST_TEMPLATE_REFERENCED; template-item delete keeps the instance snapshot) | [~] |
| Instance lifecycle: create → complete/skip items → COMPLETED with completedBy/completedAt → reopen to IN_PROGRESS | Integration + e2e | onboarding.int.test.ts > item complete/skip/reopen; hr-onboarding.e2e.ts > onboarding journey | [~] |
| Required items cannot be skipped | Integration + e2e | onboarding.int.test.ts > refuses to skip a required item; hr-onboarding.e2e.ts > onboarding journey (skip required → 409 HR_CHECKLIST_INSTANCE_ITEM_INVALID_STATE) | [~] |
| Asset handover create/complete (assetId is a plain uuid soft reference, D-ONB-12) | Integration + e2e | onboarding.int.test.ts > handovers; hr-onboarding.e2e.ts > onboarding journey | [~] |
| Settlement lines: add/update/delete only while DRAFT; sign rule; recovery capped at outstanding | Integration + e2e | onboarding.int.test.ts > lines (sign rule, freeze after review); hr-onboarding.e2e.ts > settlement journey (add/update/delete + totals recompute; update after REVIEWED → 409) | [~] |
| H7 Sensitive: settlement totals masked without read_sensitive:hr-final-settlement on list and detail; lines stay visible; line amountMinor not masked | Integration + e2e | onboarding.int.test.ts > sensitive-field matrix; hr-onboarding.e2e.ts > amounts are masked without read_sensitive | [~] |
| H12 Approver cannot be the settlement creator | Integration + e2e | onboarding.int.test.ts > self-approval refused; hr-onboarding.e2e.ts > settlement journey (owner approve → 403 HR_FINAL_SETTLEMENT_FORBIDDEN) | [~] |
| H13 Activity-log event per state change, no sensitive values | Integration | onboarding.int.test.ts > audit entries | [~] |
| H14 Cross-tenant isolation per resource | Integration | onboarding.int.test.ts > tenant isolation | [~] |
| Scope: own / direct reports / all applied in service | Integration | onboarding.int.test.ts > scope | [~] |
| Feature switch: writes refused while hr_onboarding off (403 HR_ONBOARDING_MODULE_DISABLED); reads open; data retained on re-enable | Integration + e2e | onboarding.int.test.ts > entitlement; hr-onboarding.e2e.ts > with hr_onboarding disabled (UI list empty + sidebar absent + dialog refusal + API refusal + re-enable restores) | [~] |
| canDisable: open instances and draft/reviewed settlements block disabling (blockers as data); COMPLETED instances and APPROVED settlements do not | Unit (int-test fakes) + e2e | onboarding.int.test.ts > canDisable (fake-backed); hr-onboarding.e2e.ts > onboarding journey + settlement journey (switch-off via the real module-switch endpoint refuses 409 MODULE_IN_USE with the blocker code, then succeeds) | [~] |
| ModuleFactsProvider wiring: hr_onboarding registered in MODULE_FACTS | E2E (through the switch endpoint) | hr-onboarding.e2e.ts > onboarding journey + settlement journey (the 409 MODULE_IN_USE refusals above go through `moduleFactsProvider`) | [~] |
| My-tasks list (`listMyChecklistTasks`) | Integration | onboarding.int.test.ts > my-tasks | [~] |
| My-tasks UI tab | E2E | — not covered by a journey in this PR (tab renders on the checklists page; arrange needs an item assigned to the caller) | [ ] |

## Checklist
- [~] Unit: each service rule and state transition (by SPEC rule id) — service rules covered by the int test's fake-backed cases; no standalone service spec (recruitment pattern: service spec exists — follow-up if Bot-001 asks for one)
- [~] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry — onboarding.int.test.ts (38 routes + every reachable error code)
- [ ] Posting documents: idempotency, reversal, concurrency, reconciliation (stock, journal) — [-] not applicable: onboarding posts nothing (post always refuses, D-ONB-2)
- [x] Test builders added to test-support (through real endpoints) — `enableHrOnboarding` / `disableHrOnboarding` in test-support/factories.ts
- [~] e2e main journey + permission-denied journey — main journeys (checklists, settlements) written; the denied journey is the module-disabled test; a viewer permission-denied journey is not written (member masking journey covers the no-read_sensitive case)
- [x] Locales en/ar parity, no raw keys — R1: 328 leaves identical keys, 41 codes translated; web keys: 339 leaves en/ar parity; server intl en/ar identical keys covering all 41 R1 codes
- [ ] a11y scan on list and form
- [ ] Regression tests for bugs found during build
- [~] codegen clean, typecheck, lint — Orval shim verified against operationIds (S3); full typecheck/lint is CI's proof (API-only environment runs no build)
