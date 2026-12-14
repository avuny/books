# Test plan — HR 11 Training and certifications

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

## Acceptance criteria to tests
| AC / rule | Layer | Test file > name | Status |
|---|---|---|---|
| AC1 Capacity is never exceeded under concurrent enrollment | Integration + e2e | training.int.test.ts > concurrent enrollment at capacity 1 (exactly one succeeds, the other 409 HR_TRAINING_SESSION_FULL; seat-consuming = ENROLLED + ATTENDED, CANCELLED frees the seat); hr-training.e2e.ts > "AC1: capacity is never exceeded" | [ ] |
| AC2 Expiring list matches dates in the organization time zone | Integration + e2e | training.int.test.ts > expiring list org timezone (a date that differs between UTC and org TZ, boundary inclusive, already-expired flagged EXPIRED); hr-training.e2e.ts > "AC2: expiring list matches organization time zone dates" | [ ] |
| AC3 Reminder job creates one notification per certification and lead time | Integration + e2e | training.int.test.ts > reminder run idempotent (re-run creates nothing new, expiry-date change creates new-key reminders, revoked stops pending, no firing while module off); hr-training.e2e.ts > "AC3: one reminder per certification and lead time" | [ ] |
| R1 Expiry dates are dates in the organization time zone; reminder lead times are settings | Integration | training.int.test.ts > expiry derivation (issued_on + validity_months stored, course edit does not rewrite; settings port null = unset default [30, 7]) | [ ] |
| R2 Mandatory course gap report lists employees without a valid certification | Integration + e2e | training.int.test.ts > mandatory gaps (all active employees denominator, no-expiry counts valid, revoked/expired are gaps); e2e gaps tab | [ ] |
| R3 Capacity is enforced inside the enrollment transaction | Integration | training.int.test.ts > AC1 concurrency case above (row-lock `for no key update`) | [ ] |
| R4 Reminders are a scheduled job, idempotent per certification and lead time | Integration | training.int.test.ts > AC3 cases above (unique org + certification + lead_days + expires_on) | [ ] |
| Course CRUD; code unique per org case-insensitive; delete refused while referenced, archive instead | Integration + e2e | training.int.test.ts > course lifecycle (HR_COURSE_CODE_TAKEN, HR_COURSE_REFERENCED) | [ ] |
| Session CRUD; delete only DRAFT with no enrollments; capacity cannot shrink below seat-consuming enrollments | Integration | training.int.test.ts > session lifecycle | [ ] |
| Enrollment CRUD; duplicate active refused; inactive employee refused; result only with ATTENDED | Integration | training.int.test.ts > enrollment rules (HR_ENROLLMENT_DUPLICATE, HR_ENROLLMENT_EMPLOYEE_INACTIVE) | [ ] |
| Certification CRUD; course-or-name; renewal is a new row; revoke soft-void; certificate number detail-only | Integration + e2e | training.int.test.ts > certification lifecycle + list DTO omits certificateNumber | [ ] |
| My certificates derives the employee from the linked member | Integration + e2e | training.int.test.ts > my-certificates (no client employee id) | [ ] |
| Attachments: hr_certification target, read/update permission mapping, panel hidden when unavailable | Integration + e2e | training.int.test.ts > attachment target; e2e document panel | [ ] |
| H7 Sensitive: certificates are not H7 sensitive, no read_sensitive | — | [-] not applicable: no `read_sensitive` action (D-TRN-14); certificate number is detail-only by DTO shape, asserted above | [-] |
| H13 Activity-log event per state change, no sensitive values | Integration | training.int.test.ts > audit entries (incl. session/enrollment cancelled, certification revoked, reminder_created) | [ ] |
| H14 Cross-tenant isolation per resource | Integration | training.int.test.ts > tenant isolation | [ ] |
| Scope: catalog org-wide; enrollments/certifications own / direct reports / all in service | Integration | training.int.test.ts > scope (fake-covered own/direct legs; 404 visibility leg test.fixme while #464 scoped grants are dormant) | [ ] |
| Feature switch: writes refused while hr_training off (403 HR_TRAINING_MODULE_DISABLED); reads open; data retained on re-enable | Integration + e2e | training.int.test.ts > entitlement; hr-training.e2e.ts > module-gate journey | [ ] |
| canDisable: future DRAFT/SCHEDULED sessions, ENROLLED enrollments on future sessions, pending reminders block disabling (blockers as data); closed/history never blocks | Unit (int-test fakes) + e2e | training.int.test.ts > canDisable; e2e module-gate journey through the real module-switch endpoint (409 MODULE_IN_USE with the three blocker codes, then clean switch-off and restore) | [ ] |
| ModuleFactsProvider wiring: hr_training registered in MODULE_FACTS | E2E (through the switch endpoint) | hr-training.e2e.ts > module-gate journey | [ ] |

## Checklist
- [ ] Unit: each service rule and state transition (by SPEC rule id) — service rules covered by the int test's fake-backed cases (performance/onboarding precedent)
- [ ] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry — training.int.test.ts (25 routes + every reachable error code)
- [ ] Posting documents: idempotency, reversal, concurrency, reconciliation (stock, journal) — [-] not applicable: training posts nothing and moves no money (D-TRN-2); enrollment concurrency is AC1 above
- [ ] Test builders added to test-support (through real endpoints) — `enableHrTraining` / `disableHrTraining` factory + e2e arrange helper
- [ ] e2e main journey + permission-denied journey — AC1/AC2/AC3 + module gate, en/ar, one inspected screenshot per acceptance criterion
- [x] Locales en/ar parity, no raw keys — R1: 304 leaves identical keys, 37 error codes translated, 0 placeholder mismatches (script-verified; CI locales test is the proof)
- [ ] a11y scan on list and form
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint — CI is the proof (API-only environment runs no build)
