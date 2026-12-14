# Test plan — HR 04 Leave management

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

## Acceptance criteria to tests
| AC / rule | Layer | Test file > name | Status |
|---|---|---|---|
| AC1 Balance always equals ledger sum and every change has a row | Unit + integration | leave.service.spec.ts > "AC1: balance equals the sum of the ledger rows (R1)"; leave.routes.int.test.ts > "AC1: balance endpoint returns the ledger sum and every change appends a row" | [ ] |
| AC2 Overlap and insufficient balance are refused with stable codes | Unit + integration | leave.service.spec.ts > "AC2: refuses an overlapping approved request (409)" / "AC2: refuses a request over the remaining balance (422)"; leave.routes.int.test.ts > same names | [ ] |
| AC3 Self-approval is refused | Unit + integration | leave.service.spec.ts > "AC3: an approver cannot approve their own request (403)"; leave.routes.int.test.ts > "AC3: self-approval is refused (403)" | [ ] |
| AC4 Accrual job re-run creates no duplicates | Unit | leave.service.spec.ts > "AC4: accrual re-run for the same employee, type and period creates no duplicate ledger rows (R6)" — scaffold semantics (D-LVE-11): the first run creates 0 rows (`created: 0`); a re-run with a seeded ACCRUAL row still finds 1 row and skips it; malformed period → `HR_LEAVE_ACCRUAL_INVALID_PERIOD` | [ ] |
| AC5 Day count skips weekly off days and holidays in the organization time zone | Unit | leave.rules.spec.ts > day count: "AC5: a request spanning a weekly-off day skips it" / "AC5: a request spanning a holiday skips it" / "AC5: the count is computed in the organization time zone, never UTC" (via the imported attendance R6 resolver, D-LVE-2) | [ ] |
| R1 Balance equals the sum of the ledger. Adjustments are new rows with a reason | Unit | leave.service.spec.ts > "R1: an adjustment appends a ledger row with a reason and never edits the balance" | [ ] |
| R2 Days are counted with the shared holiday and weekly-off function (attendance R6) | Unit | leave.rules.spec.ts > "R2: day count imports the attendance holiday resolver and never re-implements it" | [ ] |
| R3 Overlapping approved requests for one employee are refused | Unit + integration | See AC2 rows above | [ ] |
| R4 Approval is by the manager chain defined in module 01. An approver cannot approve their own request | Unit + integration | See AC3 rows above; leave.service.spec.ts > "R4: approval follows the manager chain (D-HR-7: manager then optional HR)" | [ ] |
| R5 Approved leave marks attendance as excused leave for those dates without editing attendance records | Unit | leave.service.spec.ts > "R5: an approved request is visible as excused leave to attendance day-type resolution and no attendance row is written (D-LVE-7)" | [ ] |
| R6 Accrual runs as an idempotent job per employee and period; a re-run produces no duplicate ledger rows | Unit | See AC4 row above — v1 scaffold: the job validates the period, bounds the batch and skips already-accrued employee/types, but creates NO rows (no accrual rate exists in the surface, D-LVE-11) | [ ] |
| H14 Cross-tenant isolation per resource | Integration | leave.routes.int.test.ts > tenant isolation "keeps Org A's leave types, policies, ledger and requests out of Org B (H14)" | [ ] |
| Security R5 Activity-log event per state change, no sensitive values | Integration | leave.routes.int.test.ts > audit log "writes hr_leave_request.created/updated/approved (H13)" — the event name for a REJECTED decision is not listed in REGISTRY.md §4 (only `approved` is named for `hr_leave_request`); the build records the chosen name (a `rejected` event or the `updated` event) in PROGRESS before it is coded; same for the ledger `adjust` action's event name | [ ] |
| Feature switch: writes refused while hr_leave off; reads open; data retained on re-enable | Integration + unit | leave.routes.int.test.ts > entitlement "blocks writes while hr_leave is disabled but leaves reads open" / "retains data while disabled and restores writes on re-enable (H11)"; leave.service.spec.ts > "still allows reads while hr_leave is disabled, writes refuse" | [ ] |
| Scope: own / direct reports / all applied in service | Integration + unit | leave.routes.int.test.ts > scope "owner (all scope) sees every request in the org (D-EMP-8)" / "a manager sees direct reports only" / "other roles see only themselves"; leave.service.spec.ts > scope "own" / "direct reports" / "read_all:hr_leave_request bypasses the resolver" | [ ] |
| Sensitive-field matrix: no sensitive values in leave responses or audit metadata | Integration | leave.routes.int.test.ts > sensitive fields "leave responses and audit metadata carry no national ID, salary or other sensitive value" — no `read_sensitive` permission exists for leave resources (REGISTRY.md §4 lists none for `hr_leave`); D-EMP-3/D-HR-21 (read_sensitive has no activity-log event) stays OPEN with Khaled and is flagged in the PR body | [ ] |
| D-EMP-5 Permission checked before the module gate on writes | Unit | leave.service.spec.ts > "checks the permission before the module gate (D-EMP-5 pattern, D-LVE-3)" / "checks the right permission key with the org as resource" | [ ] |
| Leave types lifecycle: create/read/list/options/update/delete, duplicate code 409, referenced delete 409 | Integration + unit | leave.routes.int.test.ts > leave types (its); leave.service.spec.ts > leave type its (duplicate code, referenced delete, unreferenced delete, 404) | [ ] |
| Leave policies lifecycle: create/read/list/update, effective-dated overlap 409 | Integration + unit | leave.routes.int.test.ts > leave policies (its); leave.service.spec.ts > policy its | [ ] |
| Leave requests lifecycle: create/read/list/update/cancel, approve/reject, status transitions, invalid state 409 | Integration + unit | leave.routes.int.test.ts > leave requests (its); leave.service.spec.ts > request its (DRAFT → PENDING → APPROVED/REJECTED, CANCELLED only — no delete, D-LVE-1); a REJECTED decision logs `hr_leave_request.updated` (D-LVE-8) | [ ] |
| Ledger: adjust appends a row with a reason; balance is never written directly | Integration + unit | leave.routes.int.test.ts > ledger "adjust appends an ADJUSTMENT row with a reason"; leave.service.spec.ts > same name | [ ] |
| Half-day requests: days are integer half-units, 1 = half day, 2 = one day (D-LVE-5, resolved by reconciliation 2026-12-03) | Unit | leave.rules.spec.ts > countLeaveDays returns `daysHalfUnits` ints; `daysStringFromHalfUnits` / `halfUnitsFromDaysString` round-trip | [ ] |
| canDisable: unresolved drafts and pending approvals block; dependent modules on block | Unit | leave.service.spec.ts > "canDisable allows disabling when nothing blocks it" / "canDisable refuses with an unresolved draft" / "canDisable refuses with a pending approval" / "canDisable refuses while a dependent module (hr_payroll) is enabled" | [ ] |
| AC-H6 Locales en/ar parity, no raw keys | Contract | packages/contracts/src/leave/locales.test.ts (en/ar leaf parity, error-code coverage, placeholder parity); web copy en/ar parity (phase 4 note) | [ ] |
| e2e main journey + permission-denied journey | e2e | apps/web/e2e/specs/hr-leave.e2e.ts — request → approve → balance statement; Arabic RTL; viewer scope; screenshots INSPECTED before merge (D-LVE-9, Khaled decision 2026-12-03) | [ ] |

No statutory figure appears anywhere in code or tests as truth. Statutory leave types are seeded DRAFT only (D-HR-8, D-LVE-4).

HTTP coverage gaps (unit-tested only, same fixture gap as employee/attendance): pending — filled by the build; approve happy paths and scoped-grant codes are expected to need a second org member / scoped grants (#464 fixture); `canDisable` has no route of its own.

## Checklist
- [ ] Unit: each service rule and state transition (by SPEC rule id)
- [ ] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry
- [ ] Posting documents: idempotency, reversal, concurrency, reconciliation (stock, journal) — [-] not applicable: leave posts nothing to accounting (D-HR-26: liability journal not posted in v1, report only)
- [ ] Test builders added to test-support (through real endpoints)
- [ ] e2e main journey + permission-denied journey
- [ ] Locales en/ar parity, no raw keys
- [ ] a11y scan on list and form
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint
