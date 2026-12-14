# Test plan — HR 03 Attendance, shifts and holidays

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

## Acceptance criteria to tests
| AC / rule | Layer | Test file > name | Status |
|---|---|---|---|
| AC1 Clock in and out produce one record with lateness and overtime computed from the shift | Integration + unit | attendance.routes.int.test.ts > "AC1: clock in/out computes late / worked / overtime from the shift in force"; attendance.service.spec.ts > "AC1: clock-out stores late / worked / overtime from the shift in force (R2, R4)"; attendance.rules.spec.ts > "AC1: late / early / worked / overtime from the shift in force" | [ ] |
| AC2 Work date follows the organization time zone around midnight | Integration + unit | attendance.routes.int.test.ts > "AC2: a 23:30 UTC check-in lands on the next business day in Africa/Cairo"; attendance.service.spec.ts > same name; attendance.rules.spec.ts > holiday resolver "AC2: workDateInTimezone derives the business date in the org time zone" | [ ] |
| AC3 A correction needs approval and keeps the original values | Integration + unit | attendance.routes.int.test.ts > corrections "requests a correction for a closed record, refuses one for an open record, and refuses self-approval"; attendance.service.spec.ts > "AC3: approving a correction applies the proposed values, recomputes the minutes and keeps the originals in the audit metadata" | [ ] |
| AC4 A manager sees direct reports only, an HR role sees all, other roles see only themselves | Integration + unit | attendance.routes.int.test.ts > scope "owner (all scope) sees every record in the org (D-EMP-8)"; attendance.service.spec.ts > AC4 "own" / "direct reports" / "read_all:hr-attendance bypasses the resolver" / "no linked employee row sees nothing" | [ ] |
| AC5 Disabling the feature is refused while PENDING corrections exist (canDisable blockers) | Unit | attendance.service.spec.ts > "AC5: canDisable allows disabling when nothing blocks it" / "AC5: canDisable refuses with a PENDING correction" / "canDisable refuses while a dependent module (hr_leave) is enabled" | [ ] |
| R1 The organization time zone decides the work date. Never UTC | Unit + integration | attendance.service.spec.ts > "clocks in with the derived work date and an OPEN status (R1)"; int test AC2 | [ ] |
| R2 A record is computed from times and the shift in force on that date. Computed fields are stored so later shift edits do not change history | Unit | attendance.service.spec.ts > AC1 clock-out; attendance.rules.spec.ts > "without a shift in force, worked is the elapsed minutes and overtime is 0" / "a midnight-crossing shift counts the end as the next day" | [ ] |
| R3 A closed record changes only through an approved correction, and the original values are kept | Unit | attendance.service.spec.ts > AC3 approve / "refuses a correction for an OPEN record (409) and accepts one for a CLOSED record" / "rejecting a correction leaves the record untouched" / "refuses a second decision (409) and self-approval (403)" | [ ] |
| R4 Overtime uses the rule set in force on the work date. Rates and caps are data, not constants | Unit | attendance.service.spec.ts > "caps overtime at the rule's daily cap (R4)" / "creates an overtime rule with the multiplier as data and refuses an overlap (409)" / "a holiday in force changes the day type used for the overtime rule (R6)"; attendance.rules.spec.ts > "caps overtime at the daily cap and at what is left of the monthly cap" | [ ] |
| R5 Two open check-ins for one employee and date are refused | Integration + unit | attendance.routes.int.test.ts > "R5: refuses a second open check-in for one employee and date (409)"; attendance.service.spec.ts > same name | [ ] |
| R6 Holiday and weekly-off handling is resolved by one function used by attendance, leave and payroll | Unit | attendance.rules.spec.ts > holiday resolver: "a holiday wins over a weekly-off day" / "a weekly-off day with no holiday is WEEKLY_OFF" / "any other day is a WORKDAY" / "minutesSinceDateStart counts past midnight for a next-day instant" | [ ] |
| H14 Cross-tenant isolation per resource | Integration | attendance.routes.int.test.ts > tenant isolation "keeps Org A's shift and record out of Org B (H14)" | [ ] |
| Security R5 Activity-log event per state change, no sensitive values | Integration | attendance.routes.int.test.ts > audit log "writes hr_attendance.created/updated and correction rows (H13)" | [ ] |
| Feature switch: writes refused while hr_attendance off; reads open; data retained on re-enable | Integration + unit | attendance.routes.int.test.ts > entitlement "blocks writes while hr_attendance is disabled but leaves reads open" / "retains data while disabled and restores writes on re-enable (H11)"; attendance.service.spec.ts > "still allows reads while hr_attendance is disabled, writes refuse" | [ ] |
| Scope: own / direct reports / all applied in service | Integration + unit | See AC4 rows above | [ ] |
| D-EMP-5 Permission checked before the module gate on writes | Unit | attendance.service.spec.ts > "checks the permission before the module gate (D-EMP-5 pattern)" / "checks the right permission key with the org as resource" | [ ] |
| Shift lifecycle: create/read/list/options/update/delete, duplicate code 409, referenced delete 409 | Integration + unit | attendance.routes.int.test.ts > shifts (3 its); attendance.service.spec.ts > shift its (duplicate code, update code conflict, referenced delete, unreferenced delete, 404) | [ ] |
| Shift assignments: create/list/get/update/delete, overlap 409, unknown employee/shift 404 | Integration + unit | attendance.routes.int.test.ts > shift assignments (2 its); attendance.service.spec.ts > assignment its | [ ] |
| Holiday calendars, holidays, overtime rules: lifecycle, duplicate code/date 409, referenced delete 409, missing calendar 404 | Integration + unit | attendance.routes.int.test.ts > "holiday calendars, holidays and overtime rules" (3 its); attendance.service.spec.ts > calendar/holiday/overtime its | [ ] |
| Clock-out errors: closed record 409, check-out at/before check-in 422, unknown record 404 | Integration + unit | attendance.routes.int.test.ts > "refuses to clock out a closed record (409) and a check-out at or before check-in (422)" / "returns 404 for an unknown record"; attendance.service.spec.ts > same | [ ] |
| Correction validation: no proposed value 422, second decision 409, self-approval 403 | Integration + unit | attendance.routes.int.test.ts > "rejects a correction with no proposed value (422)"; attendance.service.spec.ts > "refuses a second decision (409) and self-approval (403)" | [ ] |
| AC-H6 Locales en/ar parity, no raw keys | Contract | packages/contracts/src/attendance/locales.test.ts (en/ar leaf parity, error-code coverage, placeholder parity); web copy 390 leaf keys en/ar (phase 4 note) | [ ] |
| canDisable: OPEN records are NOT a blocker | Unit | attendance.service.spec.ts > "an OPEN record is not a canDisable blocker (disabling strands clock-out until re-enable)" | [ ] |
| e2e main journey + permission-denied journey | e2e | apps/web/e2e/specs/hr-attendance.e2e.ts — 1 live module-disabled journey; 7 journeys `test.fixme` pending entitlement wiring (clock in/out, shift, correction, holiday calendar, Arabic RTL, viewer scope, a11y) | [ ] |

No statutory figure appears anywhere in code or tests as truth.

HTTP coverage gaps (unit-tested only, same fixture gap as employee): correction approve/reject happy paths, `HR_ATTENDANCE_RECORD_NOT_OPEN`, `HR_ATTENDANCE_CORRECTION_ALREADY_DECIDED` and `HR_ATTENDANCE_FORBIDDEN` need a second org member / scoped grants (#464 fixture); `canDisable` (AC5) has no route of its own.

## Checklist
- [ ] Unit: each service rule and state transition (by SPEC rule id)
- [ ] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry
- [ ] Posting documents: idempotency, reversal, concurrency, reconciliation (stock, journal) — [-] not applicable: attendance posts nothing to accounting
- [ ] Test builders added to test-support (through real endpoints)
- [ ] e2e main journey + permission-denied journey
- [ ] Locales en/ar parity, no raw keys
- [ ] a11y scan on list and form
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint
