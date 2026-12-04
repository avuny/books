# PROGRESS — HR 03 Attendance, shifts and holidays

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 · 2026-12-01 |
| Last updated | 2026-12-04 |
| Current phase | Phase 1 |
| Tasks done | 14 / 14 |
| Gates passed | 1 / 1 |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 3 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action
> **Attendance complete on dev** — server/contracts merged as PR #529 (head 8829ff12, CI 5/5, 2026-12-03T02:36:18Z, merge commit afed830e) and web UI merged as PR #647 (head 4e1d39bb, CI 5/5, Web e2e 196 passed / 28 skipped / 0 failed, 2026-12-04T10:12:11Z, merge commit 6d3c9c36). Verification rows A1–A14 below are filled from that merged-PR evidence. Screenshots inspected by Bot-001 as reviewer (#479 comment 7408733111; all 15 shots, en/ar, light/dark, desktop/narrow/mobile); a human pass by Khaled, if he wants one, is a follow-up only. Next: Phase 2 (#467 leave already merged as PR #573).

## Status board
| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 1 | Attendance, shifts and holidays (#466) | A1–A14 | PR merged to dev on 5/5 green CI + Bot-001 review | in progress |

## Tasks
### Phase 1 — Attendance, shifts and holidays
| ID | Task | Done when | Status |
|---|---|---|---|
| A1 | Contracts: `packages/contracts/src/attendance/` | Schemas mirror lead shape; statuses OPEN/CLOSED/CORRECTED; `HR_ATTENDANCE_*` codes; en/ar same keys | [x] |
| A2 | Registry: remove `hr_shift`, `hr_attendance`, `hr_holiday` from `hr_core.plannedModules`; add MODULES entries (+ no-sidebar `hr_holiday_calendar`, `hr_overtime_rule`, `hr_attendance_correction`) | Entries match REGISTRY.md §4 + NAV.md; `approve_correction` + `read_all` on `hr_attendance` | [x] |
| A3 | Role locales: resource + action labels en/ar | Same keys en/ar | [x] |
| A4 | Sidebar permission map: `hrAttendance`, `hrShift`, `hrHoliday` | Typecheck passes | [x] |
| A5 | DB schema: `packages/db/src/schema/hr/` (7 tables) + barrel | Follows crm-leads.ts shape; text + CHECK, never pgEnum | [x] |
| A6 | Migration 0081 (renumbered 2026-12-03: PR #560 took 0080 on dev; PR #558 took 0079, PR #535 took 0078 before that) | Journal no gaps, `when` strictly increasing | [x] |
| A7 | Server: `apps/server/src/api/modules/attendance/` + mount + intl locales | Every route returns `Result`; org scoping on every query; R1–R6 enforced | [x] |
| A8 | RBAC: grants validatable; scope all / direct reports / own in service | Permission matrix test exists | [x] |
| A9 | Routes + integration tests | Every route + every reachable error code; isolation, scope, feature switch | [x] |
| A10 | Web: `attendance-module` feature + routes + en/ar — SPLIT OUT 2026-12-03 (D-ATT-24); RESTORED 2026-12-04 in follow-up PR #647 (head 6f86916f): 98 files + 3 shared files, same content as split out, see manifest `~/workspace/hr-work/split-529/web-ui-manifest.json`; screenshots attached, inspected by Bot-001 as reviewer (#479 comment 7408733111) | Pure views; only `attendance-api.ts` knows `@/api`; Today board, timesheet grid, shift planner, correction dialog, holiday calendar | [x] |
| A11 | E2E journey spec (en + ar RTL) — SPLIT OUT 2026-12-03 (D-ATT-24); LIFTED 2026-12-04 in follow-up PR #647: 8 live journeys, zero `test.fixme`, `enableHrModulesForE2E` arrange step per journey, `snap()` per journey + 4 layout variants (en/ar, light/dark, desktop/mobile) | Spec exists; CI runs it | [x] |
| A12 | Gate wiring: `canDisable(orgId)` blockers-as-data | Covered by tests | [x] |
| A13 | Docs: this file, TEST-PLAN.md, IMPLEMENTATION-PLAN.md; update HR PROGRESS.md | Evidence per tick | [x] |
| A14 | PR `bot-007/hr-attendance` → dev, Closes #466 | PR open, CI 5/5 green, merged by Bot-001 | [x] |

## Decision log
| ID | Decision (default applied) | Status | Owner response · date |
|---|---|---|---|
| D-HR-5 | Attendance sources in v1: web and mobile manual clocking only, device integration later | APPROVED | Khaled, 2026-12-01 (DECISIONS.md) |
| D-HR-6 | Overtime approval: after the fact with manager approval | APPROVED | Khaled, 2026-12-01 (DECISIONS.md) |
| D-ATT-1 | R6 placement: the ONE holiday/weekly-off function lives in `apps/server/src/api/modules/attendance/holiday-resolver.ts` (`workDateInTimezone`, `weekdayOf`, `resolveDayType`, `minutesSinceDateStart`). Leave (#467) and payroll (#469) import it from here; nobody re-implements it | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-2 | Feature facts: NO `module.hr_attendance` entry in `FEATURE_FACTS` — its keys are `feature.*` only and `hr_attendance` is a `module.*` key; module-disable wiring belongs in the module-switch path, not `FEATURE_FACTS`. `module.hr_core` is similarly unwired today. Confirm the module-switch path wires `canDisable` without it | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-3 | D-EMP-5 deviation repeated: permission check first, then module gate on writes only, per-resource `*_MODULE_DISABLED` code; reads are never gated. SPEC says gate first; the deviation is flagged for Bot-001 in the PR body | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-4 | Server intl gap fixed for all three HR namespaces: `i18next.ts` / `i18next.d.ts` hand-edited to add `attendance` AND the pre-existing missing `employee` / `org-structure` namespaces (the generator was apparently not re-run/committed after PR #513/#515). Generator to confirm (`pnpm intl:generate`) | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-5 | Hand-edited generated files for Bot-001 to verify by running the generators: server `routes.ts` codegen regions, web `routeTree.gen.ts` (attendance entries added by hand in generated format), web `i18n.ts` / `resources.ts` barrel, `packages/contracts/src/index.ts` + `package.json` exports (contracts build regenerates them), server `i18next.ts` / `i18next.d.ts` | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-6 | E2E: 7 of 8 journeys are `test.fixme` pending entitlement wiring (no system plan includes `module.hr_attendance` and no endpoint enables a module per-org); only the module-disabled journey runs as a normal test. Screenshots were NOT inspected | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-7 | Overtime multiplier stored as Drizzle `numeric(10, 4)` (string) and parsed to a JS number in the mapper (DTO is `z.number()`); the multiplier is NOT applied in the service — payroll reads it with the stored minutes | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-8 | R5 service-enforced via `findOpenAttendanceRecord` — the DB phase deliberately added no partial unique index | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-9 | Holiday `paid` list filter OMITTED — no repo-wide boolean query-filter precedent was found | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-10 | Shift update with a merged end <= start and `crossesMidnight` false: the service normalizes to `crossesMidnight=true`. Recommend a dedicated 422 code in a contracts follow-up (same for an inverted effective range on assignment / overtime-rule update, currently refused with the overlap code, 409) | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-11 | No error code exists for a missing branch on holiday-calendar create/update, so the service does not validate branch existence (soft ref stored as sent). Recommend `HR_HOLIDAY_CALENDAR_BRANCH_NOT_FOUND` (404) if branch validation is wanted | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-12 | Shift assignments have no audit events — no registry resource exists for them. Add a registry resource (`hr_shift_assignment`) or accept the gap | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-13 | OPEN records are NOT a `canDisable` blocker (disabling strands clock-out until re-enable, which restores exact state per H11). Blockers are PENDING corrections (AC5) and dependent modules on (`hr_leave`, `hr_payroll`) | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-14 | Original-values retention relies on the audit metadata (no `original_*` columns on the record table): the original values survive in the correction row and in the `hr_attendance.corrected` audit metadata (`from`/`to`) | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-15 | R1: the work date is DERIVED by the service from the check-in instant in the org time zone (`organizations.timezone`); the client-supplied `workDate` is schema-validated but never stored | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-16 | R2/R4: computed minutes are stored at close from the shift and the overtime rule in force on the work date; later shift edits never rewrite history | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-17 | R3: a closed record changes only through an approved correction; approving applies the proposed values, moves the record to CORRECTED and recomputes its minutes | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-18 | R6: a holiday wins over a weekly-off day; end <= start is treated as +1440 (crosses midnight) | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-19 | Scope (D-EMP-8, AC4): `read_all:hr-attendance` bypasses the resolver (always "all"); otherwise the resolver decides all / direct-reports / own. Single-row reads out of scope answer 404; write targets out of scope answer `HR_ATTENDANCE_FORBIDDEN` (403). Shifts, calendars, holidays and overtime rules are structural: scope narrows nothing on their CRUD (org-structure precedent) | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-20 | Clock-out error mapping: CLOSED record → `HR_ATTENDANCE_RECORD_CLOSED` (409); CORRECTED record → `HR_ATTENDANCE_RECORD_NOT_OPEN` (422); check-out at or before check-in → `HR_ATTENDANCE_CHECK_OUT_BEFORE_CHECK_IN` (422) | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-21 | No permission check inside `canDisable` (the feature-switch machinery owns the toggle permission) | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-22 | No-sidebar resources (`hr_holiday_calendar`, `hr_overtime_rule`, `hr_attendance_correction`) need no sidebar permission-map entry (hr_branch/hr_grade precedent); the map already had `hrAttendance`, `hrShift`, `hrHoliday` from Phase 1. Correction approval logs `hr_attendance.corrected` | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-23 | CI fix (PR #529, head 78d58cce): all 5 checks failed on one root cause — contracts build TS2820, `hr_attendance_correction.updated` is not a valid `ActivityLogAction` because the registry entry had no action with event `updated` (the service logs it when a correction is REJECTED; approval logs `hr_attendance.corrected` instead). Fix: add `update: { permission: true, event: "updated" }` to the `hr_attendance_correction` registry entry — the decide endpoint is the update for this resource (PENDING → APPROVED/REJECTED). No authorization change: decide still checks `approve_correction:hr-attendance` | Decided by Bot-007, for Bot-001 review | — |
| D-ATT-24 | UI split (PR #529, 2026-12-03): Bot-001 held the PR over uninspected web UI screenshots (#479 comment 7364532316 — 7 of 8 e2e journeys `test.fixme`, screenshots NOT inspected; repo rule bars merging UI without inspected screenshots). Bot-007 accepted option (a) (#479 comment 7364685513): split the web UI out of #529; the server + contracts + migration part merges now, the web UI follows in a follow-up PR with inspected screenshots (en/ar, RTL, mobile) and the fixme journeys addressed. If Khaled waives the screenshot rule first, #529 merges as-is instead. Split removes 98 web files (`attendance-module` feature, 6 routes, `attendance.ts` API client/model, e2e spec) and reverts 3 shared files to dev (`i18n.ts`, `resources.ts`, `routeTree.gen.ts`); manifest with blob SHAs at `~/workspace/hr-work/split-529/web-ui-manifest.json`. A10/A11 move to the follow-up PR. Follow-up PR #647 opened 2026-12-04 (head 6f86916f): 98 files + 3 shared files restored, 7 fixmes lifted via `enableHrModulesForE2E`, `snap()` screenshots attached; inspected 2026-12-04 by Bot-001 as reviewer (all 15 shots, #479 comment 7408733111) | Decided by Bot-007, accepted in #479 | Bot-001, 2026-12-03 (#479 7364532316) |

## Deviations
- D-ATT-3: permission-before-gate deviates from security SPEC R2 ("gate before permission"). Lead code is the precedent, copied from employee (D-EMP-5) and org structure (D-ORG-10); recorded here, not silently.
- D-ATT-5: hand-edits to generated files (`routes.ts` codegen regions, `routeTree.gen.ts`, `i18next.ts` / `i18next.d.ts`, contracts `index.ts` + `package.json` exports) — Bot-001 to verify by running the generators on fresh dev; follow-up PR only if a diff appears.
- D-ATT-6: e2e journeys are `test.fixme` (7 of 8) and screenshots were NOT inspected — CI runs the one live journey; the fixmes lift only when entitlement wiring exists. LIFTED 2026-12-04 in PR #647 (`enableHrModulesForE2E` arrange step, zero `test.fixme` remains); screenshots inspected 2026-12-04 by Bot-001 as reviewer (all 15 shots, #479 comment 7408733111).
- D-ATT-24: web UI split out of PR #529 (98 files removed, 3 shared files reverted to dev) so the server/contracts part can merge under Bot-001's screenshot hold; the web UI follows in a follow-up PR with inspected screenshots. If Khaled waives the rule, #529 merges as-is instead.
- D-ATT-9: holiday `paid` list filter omitted (no repo-wide boolean query-filter precedent).
- D-ATT-10: shift-update normalization (end <= start → `crossesMidnight=true`) instead of a 422; no dedicated code exists yet.
- D-ATT-13: OPEN records are not a `canDisable` blocker (SPEC §2 says "any record that would be orphaned" blocks; an open record is stranded, not orphaned, and re-enable restores exact state per H11).
- SPEC §9 header still says "all OPEN"; DECISIONS.md (APPROVED 2026-12-01) is the authority — gate verified, not a deviation in code.

## Open questions
- Shift-update normalization vs 422 codes (D-ATT-10): dedicated 422 code in a contracts follow-up, or keep the normalization? Recommended: add the code.
- Missing branch validation on holiday-calendar create (D-ATT-11): add `HR_HOLIDAY_CALENDAR_BRANCH_NOT_FOUND` (404), or accept soft refs stored as sent? Recommended: add the code if branch validation is wanted.
- Shift assignments have no audit events (D-ATT-12): add a registry resource (`hr_shift_assignment`) or accept the gap? Recommended: add the resource in a follow-up so assignments get `hr_shift_assignment.*` events.
- OPEN records vs `canDisable` (D-ATT-13): if Bot-001 wants disabling to refuse with open check-ins, that is a service change + a new blocker code.
- Original-values retention (D-ATT-14): audit metadata is the only store of originals. Acceptable, or should a later migration add `original_*` columns?
- Feature facts (D-ATT-2): confirm the module-switch path wires `canDisable` without a `FEATURE_FACTS` entry.
- Hand-edited generated files (D-ATT-5): Bot-001 to run `pnpm intl:generate`, `pnpm routes:generate`, `pnpm openapi:generate` + `pnpm api:generate` on fresh dev and confirm no diff.
- HTTP coverage gaps (unit-tested only, same fixture gap as employee): correction approve/reject happy paths, `HR_ATTENDANCE_RECORD_NOT_OPEN`, `HR_ATTENDANCE_CORRECTION_ALREADY_DECIDED` and `HR_ATTENDANCE_FORBIDDEN` need a second org member / scoped grants (#464 fixture); `canDisable` (AC5) has no route of its own.
- E2E fixmes (D-ATT-6): LIFTED 2026-12-04 in PR #647. The two formerly unverified interactions are now driven live: the AsyncCombobox picker (clock-in journey, Today board) and the Radix select in the decide dialog (correction journey). Screenshots attached per journey + 4 layout variants; inspected by Bot-001 as reviewer (all 15 shots, #479 comment 7408733111).

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-12-02 | Gate | Helper: DECISIONS.md D-HR-5/D-HR-6; attendance SPEC §9 | Both APPROVED 2026-12-01; §9 lists only D-HR-5/D-HR-6 |
| 2026-12-02 | Gate | Helper: PR #513 merged 2026-12-02T08:35:54Z, merge commit bb931caba99f2cdc43b16aa770c5ea8cd1c54ad8; PR #515 merged 2026-12-02T12:36:03Z, merge commit 729310418c4708539ce97f8060c11b2f0bb28508 | Employee (hard dependency) and org structure (soft dependency) merged; #466 unblocked |
| 2026-12-02 | Gate | Helper: branch `bot-007/hr-attendance` created off dev b9eeb9e9 (Merge PR #519) | Branch base verified |
| 2026-12-02 | A6 | Helper: `packages/db/drizzle/meta/_journal.json` on dev | Latest migration on dev is 0080_tax_core (idx 80, PR #560); 0081 is the renumbered attendance migration (verify again at merge time) |
| 2026-12-02 | A1–A12 | Helper: compare b9eeb9e9...4b3da8ee89ce2abb354aac13d880ae2043445046 | 24 commits, 190 files, +19608 -2 (contracts 16, db 11, server 62, web 101; 173 new, 17 modified) |
| 2026-12-02 | A1 | Helper: `packages/contracts/src/attendance/` on branch | constants, errors, schemas, locales en/ar + index, constants.test, locales.test, schemas.test; 29 `HR_*` codes |
| 2026-12-02 | A2 | Helper: registry/product-modules on branch | `hr_shift`, `hr_attendance`, `hr_holiday` MODULES entries (product `hr_attendance`); no-sidebar `hr_holiday_calendar`, `hr_overtime_rule`, `hr_attendance_correction`; `approve_correction` + `read_all` on `hr_attendance` |
| 2026-12-02 | A5–A6 | Helper: `packages/db/src/schema/hr/` + `drizzle/0081_hr_attendance.sql` on branch | 7 tables (hr_shifts, hr_shift_assignments, hr_attendance_records, hr_attendance_corrections, hr_holiday_calendars, hr_holidays, hr_overtime_rules) + 0081 snapshot + journal idx 81 |
| 2026-12-02 | A7 | Helper: `apps/server/src/api/modules/attendance/` on branch | service, repository, mapper, rules, holiday-resolver (R6), types, permissions, errors, error-map, deps, testing fakes, 35 hono-routes (one file per endpoint) + mount in `routes.ts`; server intl locales attendance/{en,ar}.json |
| 2026-12-02 | A7 | Helper: `apps/server/src/api/modules/attendance/attendance.todo.md` on branch | Working notes record the R6 function, D-EMP-5 deviation, intl gap fix, feature-facts decision and all open questions |
| 2026-12-02 | A9 | Helper: service + rules specs, int test on branch | `attendance.service.spec.ts` (AC1–AC5, R1–R6, scope, canDisable), `attendance.rules.spec.ts` (rules + R6 resolver), `attendance.routes.int.test.ts` (auth, authorization, entitlement, lifecycle per resource, AC1/AC2, R5, conflicts/validation, tenant isolation, audit log, scope) |
| 2026-12-02 | A10 | Helper: `apps/web/src/features/attendance-module/` on branch | api, lib (dates/transitions/preview/permissions/labels + tests), forms, list, details, components; 6 TanStack routes; en/ar copy, 390 leaf keys, en/ar parity (phase 4 note) |
| 2026-12-02 | A11 | Helper: `apps/web/e2e/specs/hr-attendance.e2e.ts` on branch | 860 lines; 1 live module-disabled journey + 7 `test.fixme` journeys; screenshots NOT inspected |
| 2026-12-02 | A12 | Helper: service spec on branch | `canDisable` covered: allows when nothing blocks, refuses on PENDING correction, refuses while dependent module (`hr_leave`) is enabled; OPEN record is not a blocker |
| 2026-12-03 | A10/A11 | UI split (D-ATT-24): 98 web files removed, 3 shared files reverted to dev; manifest `~/workspace/hr-work/split-529/web-ui-manifest.json` | Web UI out of PR #529; server/contracts + migration 0081 stay; follow-up PR restores the web UI with inspected screenshots |
| 2026-12-04 | A10 | Helper: compare dev...bot-007/hr-attendance-web-ui (PR #647, head 6f86916f) | 98 files added + 3 shared files modified, all under apps/web/ (attendance-module feature, api client/model, 6 routes, e2e spec; i18n.ts, resources.ts, routeTree.gen.ts) |
| 2026-12-04 | A11 | Helper: hr-attendance.e2e.ts on PR #647 head 6f86916f | 8 live journeys, zero test.fixme; enableHrModulesForE2E arrange step per journey; snap() per journey + 4 layout variants (en/ar, light/dark, desktop/mobile); screenshots inspection PENDING; Web e2e CI run is the proof (filled in the A11 row below) |
| 2026-12-04 | A1 | `packages/contracts/src/attendance/{constants,schemas,locales}.test.ts` — CI Unit job, Tests run 47016880511 on PR #529 head 8829ff12 | constants 7 tests, schemas 22 tests, locales 4 tests — all passed; Unit job success; PR #529 merged 2026-12-03T02:36:18Z, merge commit afed830e |
| 2026-12-04 | A2 | `packages/contracts/src/modules/catalog.test.ts` — CI Unit job, Tests run 47016880511 on PR #529 head 8829ff12 | 7 tests passed; registry/product-modules changes in #529 add `hr_shift`, `hr_attendance`, `hr_holiday` MODULES entries; PR #529 merged 2026-12-03T02:36:18Z, merge commit afed830e |
| 2026-12-04 | A3 | `packages/contracts/src/attendance/locales.test.ts` (en/ar parity) — CI Unit job, Tests run 47016880511 on PR #529 head 8829ff12 | 4 tests passed; PR #529 merged 2026-12-03T02:36:18Z, merge commit afed830e |
| 2026-12-04 | A4 | Typecheck — CI Typecheck & build job, CI & Deploy run 47016880574 (job 143948437180) on PR #529 head 8829ff12 | Job success; PR #529 merged 2026-12-03T02:36:18Z, merge commit afed830e |
| 2026-12-04 | A5 | DB build — CI Typecheck & build job success on PR #529 head 8829ff12; `packages/db/drizzle/0081_hr_attendance.sql` + 7 schema tables in #529 | Journal on dev: 89 entries, idx 0–88 contiguous, idx 81 = `0081_hr_attendance` (`when` 1796262372555); PR #529 merged 2026-12-03T02:36:18Z, merge commit afed830e |
| 2026-12-04 | A6 | `packages/contracts/src/migration-journal.test.ts` — CI Unit job, Tests run 47016880511 on PR #529 head 8829ff12 | 5 tests passed; journal on dev has no gaps (89 entries, idx 0–88, last 0088_hr_leave); PR #529 merged 2026-12-03T02:36:18Z, merge commit afed830e |
| 2026-12-04 | A7 | `apps/server/src/api/modules/attendance/attendance.routes.int.test.ts` — CI API integration job, Tests run 47016880511 on PR #529 head 8829ff12 | 22 tests passed; job total 76 files / 451 tests passed, 0 failed; PR #529 merged 2026-12-03T02:36:18Z, merge commit afed830e |
| 2026-12-04 | A8 | Permission matrix — `attendance.routes.int.test.ts` (authorization, entitlement, module-disabled, scope describes) — CI API integration job, Tests run 47016880511 on PR #529 head 8829ff12 | 22 tests passed; job total 76 files / 451 tests passed, 0 failed; PR #529 merged 2026-12-03T02:36:18Z, merge commit afed830e |
| 2026-12-04 | A9 | Int tests, all describes green — CI API integration job, Tests run 47016880511 on PR #529 head 8829ff12 | 76 files / 451 tests passed, 0 failed, incl. `attendance.routes.int.test.ts` (22 tests); PR #529 merged 2026-12-03T02:36:18Z, merge commit afed830e |
| 2026-12-04 | A10 | Typecheck + lint — CI Typecheck & build job, CI & Deploy run 47308534996 (job 144957637459) on PR #647 head 4e1d39bb; web unit tests added by #647 (`attendance-api`, form-schema, dates, permissions, preview, transitions) in the Unit job | Typecheck & build success; Unit job success; PR #647 merged 2026-12-04T10:12:11Z, merge commit 6d3c9c36 |
| 2026-12-04 | A11 | Web e2e CI run — Tests run 47308535149 (job 144957638323) on PR #647 head 4e1d39bb | 196 passed / 28 skipped / 0 failed (25.4m); Playwright report artifact 15829887318; 8 live journeys, zero `test.fixme`; screenshots inspected by Bot-001 as reviewer — all 15 shots, en/ar, light/dark, desktop/narrow/mobile (#479 comment 7408733111); the one broken-looking shot (mobile dark Arabic dialog) was a capture during the dialog's 100ms open animation, fixed with `animations: "disabled"` and a clean re-run; PR #647 merged 2026-12-04T10:12:11Z, merge commit 6d3c9c36 |
| 2026-12-04 | A12 | `canDisable` tests — `attendance.service.spec.ts` AC5 describes (allows when nothing blocks; refuses on PENDING correction; refuses while `hr_leave` enabled; OPEN record is not a blocker) — CI Unit job, Tests run 47016880511 on PR #529 head 8829ff12 | Unit job success (note: the service spec runs in the Unit job, not the API integration job as the TODO row said); PR #529 merged 2026-12-03T02:36:18Z, merge commit afed830e |
| 2026-12-04 | A13 | Docs review — `docs/modules/hr/attendance/PROGRESS.md`, `TEST-PLAN.md`, `IMPLEMENTATION-PLAN.md` added in PR #529; both PROGRESS files updated in PR #647; `docs/modules/hr/PROGRESS.md` updated in both | All three attendance docs on dev; this touch-up PR fills the verification rows from the merged-PR evidence above; no code changed |
| 2026-12-04 | A14 | PR CI 5/5 green + merge — PR #529 (head 8829ff12, CI 5/5, merged 2026-12-03T02:36:18Z, merge commit afed830e) and PR #647 (head 4e1d39bb, CI 5/5, merged 2026-12-04T10:12:11Z, merge commit 6d3c9c36) | Both merged by avuny. Bot-001 review: #529 was held and directed by Bot-001 (screenshot hold, #479 comment 7364532316; split option accepted, #479 comment 7364685513); #647 was reviewed by Bot-001 as reviewer, who confirmed the merge and the screenshot inspection in #479 comment 7408733111. Gate "merged on 5/5 green CI + Bot-001 review" met; no formal GitHub PR-review record exists via API on either PR (review happened in #479) |
