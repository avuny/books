# HR 03 Attendance, shifts and holidays — implementation plan (PR 4, #466)

| | |
|---|---|
| Spec | `docs/modules/hr/attendance/SPEC.md` v0.1, 2026-12-01 |
| Shared rules | `docs/modules/hr/SPEC.md` H1–H14 |
| Security | `docs/modules/hr/security/SPEC.md` module 13 (R1–R7 + scope) |
| Owner | Avuny-Bot-007 |
| Branch | `bot-007/hr-attendance` off dev `b9eeb9e9` (Merge PR #519); merged with dev `a37aedaa` (Merge PR #525) in Phase 5 |
| Gate | D-HR-5 and D-HR-6 APPROVED 2026-12-01 in `docs/modules/hr/DECISIONS.md` (SPEC §9 header still says "all OPEN" — DECISIONS.md is the authority). Employee (hard dependency) merged as PR #513, merge commit `bb931caba99f2cdc43b16aa770c5ea8cd1c54ad8`; org structure (soft dependency) merged as PR #515, merge commit `729310418c4708539ce97f8060c11b2f0bb28508`. |
| Copy model | CRM lead, file-for-file (`packages/contracts/src/lead/`, `packages/db/src/schema/crm/crm-leads.ts`, `apps/server/src/api/modules/lead/`, `apps/web/src/features/lead-module/`), as in PR #513 / PR #515 |

## Design decisions (grounded, not guessed)

- **D-ATT-1 R6 placement.** The ONE holiday/weekly-off function lives in `apps/server/src/api/modules/attendance/holiday-resolver.ts`. Leave (#467) and payroll (#469) import it from here; nobody re-implements it. A holiday wins over a weekly-off day; end <= start is treated as +1440 (crosses midnight).
- **D-ATT-2 Feature facts.** NO `module.hr_attendance` entry in `FEATURE_FACTS` — its keys are `feature.*` only and `hr_attendance` is a `module.*` key; module-disable wiring belongs in the module-switch path, not `FEATURE_FACTS`.
- **D-ATT-3 Permission vs gate order.** Copy D-EMP-5 from employee: permission check first, then the module gate on writes; reads are not gated. This deviates from security SPEC R2 ("gate before permission"); the deviation is recorded in PROGRESS.md.
- **D-ATT-4 Server intl gap.** `i18next.ts` / `i18next.d.ts` were hand-edited to add `attendance` AND the pre-existing missing `employee` / `org-structure` namespaces (the generator was apparently not re-run/committed after PR #513/#515). `pnpm intl:generate` must confirm all three survive.
- **D-ATT-5 Hand-edited generated files.** Server `routes.ts` codegen regions, web `routeTree.gen.ts`, web `i18n.ts` / `resources.ts`, contracts `index.ts` + `package.json` exports, server `i18next.ts` / `i18next.d.ts`. Bot-001 runs the generators on fresh dev and confirms no diff; follow-up PR only if a diff appears.
- **D-ATT-6 E2E fixmes.** 7 of 8 journeys are `test.fixme` pending entitlement wiring (no system plan includes `module.hr_attendance` and no endpoint enables a module per-org); only the module-disabled journey runs. Screenshots were NOT inspected.
- **D-ATT-7 Multiplier.** Overtime multiplier stored as Drizzle `numeric(10, 4)` (string), parsed to a JS number in the mapper (DTO is `z.number()`); the multiplier is NOT applied in the service — payroll reads it with the stored minutes.
- **D-ATT-8 R5.** Service-enforced via `findOpenAttendanceRecord` — the DB phase deliberately added no partial unique index.
- **D-ATT-9 Holiday `paid` filter.** OMITTED — no repo-wide boolean query-filter precedent was found.
- **D-ATT-10 Shift-update normalization.** A merged end <= start with `crossesMidnight` false normalizes to `crossesMidnight=true`; a dedicated 422 code is recommended in a contracts follow-up (same for an inverted effective range on assignment / overtime-rule update, currently refused with the overlap code, 409).
- **D-ATT-11 Branch validation.** No error code exists for a missing branch on holiday-calendar create/update, so the service does not validate branch existence (soft ref stored as sent). Recommend `HR_HOLIDAY_CALENDAR_BRANCH_NOT_FOUND` (404) if branch validation is wanted.
- **D-ATT-12 Shift-assignment audit.** Shift assignments have no audit events — no registry resource exists for them. Add a registry resource (`hr_shift_assignment`) or accept the gap.
- **D-ATT-13 OPEN records vs `canDisable`.** OPEN records are NOT a blocker (disabling strands clock-out until re-enable, which restores exact state per H11). Blockers are PENDING corrections (AC5) and dependent modules on (`hr_leave`, `hr_payroll`).
- **D-ATT-14 Originals.** Original values survive in the correction row and in the `hr_attendance.corrected` audit metadata (`from`/`to`); the record table has no `original_*` columns.
- **D-ATT-15/16/17 R1–R3.** Work date is derived from the check-in instant in the org time zone; client-supplied `workDate` is validated but never stored. Computed minutes are stored at close from the shift and overtime rule in force on the work date; later shift edits never rewrite history. A closed record changes only through an approved correction, which applies the proposed values, moves the record to CORRECTED and recomputes its minutes.
- **D-ATT-19 Scope.** `read_all:hr-attendance` bypasses the resolver (always "all"); otherwise the resolver decides all / direct-reports / own. Single-row reads out of scope answer 404; write targets out of scope answer `HR_ATTENDANCE_FORBIDDEN` (403). Shifts, calendars, holidays and overtime rules are structural: scope narrows nothing on their CRUD.
- **D-ATT-20 Clock-out errors.** CLOSED record → `HR_ATTENDANCE_RECORD_CLOSED` (409); CORRECTED record → `HR_ATTENDANCE_RECORD_NOT_OPEN` (422); check-out at or before check-in → `HR_ATTENDANCE_CHECK_OUT_BEFORE_CHECK_IN` (422).
- **D-ATT-21 `canDisable`.** No permission check inside it (the feature-switch machinery owns the toggle permission).
- **D-ATT-22 No-sidebar resources.** `hr_holiday_calendar`, `hr_overtime_rule`, `hr_attendance_correction` need no sidebar permission-map entry (hr_branch/hr_grade precedent); correction approval logs `hr_attendance.corrected`.

## Tasks

| ID | Task | Done when | Gate |
|---|---|---|---|
| A1 | Contracts: `packages/contracts/src/attendance/` (constants, schemas, errors, locales en/ar, index, tests) | Schemas mirror lead shape; statuses OPEN/CLOSED/CORRECTED; 29 `HR_*` codes; en/ar same keys | Contracts tests pass in CI |
| A2 | Registry: `product-modules.ts` remove `hr_shift`, `hr_attendance`, `hr_holiday` from `hr_core.plannedModules`; `registry.ts` add MODULES entries (product `hr_attendance`, sidebar `/hr/attendance`, `/hr/shifts`, `/hr/holidays`, `requiresModuleEnabled: true`, actions list/create/read/update/delete; plus `approve_correction` + `read_all` on `hr_attendance`; no-sidebar `hr_holiday_calendar`, `hr_overtime_rule`, `hr_attendance_correction`) | Entries match REGISTRY.md §4 + NAV.md | catalog.test.ts passes |
| A3 | Role locales: `labels.resources.hr_shift/hr_attendance/hr_holiday` (+ no-sidebar resources), `labels.actions.approve_correction/read_all` in en.json + ar.json | Same keys en/ar | locale parity test passes |
| A4 | Sidebar permission map: `hrAttendance`, `hrShift`, `hrHoliday` | Typecheck passes | — |
| A5 | DB: `packages/db/src/schema/hr/` (hr-shifts, hr-shift-assignments, hr-attendance-records, hr-attendance-corrections, hr-holiday-calendars, hr-holidays, hr-overtime-rules) + barrel; text + CHECK from contracts consts, never pgEnum; `orgRef()`, `pk()`, `timestamps()`, `softDelete()` | Schema files follow crm-leads.ts shape | db build in CI |
| A6 | Migration `0081` (renumbered 2026-12-03 after PR #560 took 0080 on dev — PR #558 took 0079, PR #535 took 0078 before that): SQL + `0081_snapshot.json` + `_journal.json` entry (idx 81, `when` 1796262372555), replicating `0077_org_structure` format | Journal has no gaps, `when` strictly increasing | migration-journal.test.ts passes |
| A7 | Server: `apps/server/src/api/modules/attendance/` (service, repository, mapper, rules, holiday-resolver R6, types, permissions, errors, error-map, deps, testing fakes, hono-routes one file per endpoint, 35 endpoints) + mount in `routes.ts` (`app.route("/attendance", …)` in codegen block) + `locales/attendance/{en,ar}.json` (errors for all 29 codes) | Every route returns `Result`; org scoping on every query; R1–R6 enforced | int tests pass in CI |
| A8 | RBAC: registry grants validate; scope applied in service (all / direct reports / own, `read_all` bypass); `approve_correction:hr-attendance` refuses self-approval | Permission matrix test exists | — |
| A9 | Routes + integration tests: `attendance.routes.int.test.ts` covering every route + every reachable error code, tenant isolation (H14), scope tests, feature switch on/off, dependency enforcement | All describes green in CI | CI int tests pass |
| A10 | Web: `apps/web/src/features/attendance-module/` (api, lib, forms, list, details, components) + TanStack routes `organization/$orgId/hr/attendance/`, `.../hr/shifts/`, `.../hr/holidays/` (+ detail routes) + en/ar via `sync:i18n` (390 leaf keys) | Pure views, containers build copy, only `attendance-api.ts` knows `@/api` | typecheck + lint pass |
| A11 | E2E: journey spec (en + ar RTL) — Today board clock in → open record → clock out; shift create → detail → edit → deactivate; correction request → owner self-approval refused; holiday calendar create → holiday → calendar view; Arabic RTL; viewer scope note; narrow / Arabic RTL / dark axe checks | Spec exists; CI runs it | CI Web e2e passes |
| A12 | Gate wiring: `canDisable(orgId)` blockers-as-data (PENDING corrections, dependent modules on); writes refuse with stable module-off code while off | Covered by tests | — |
| A13 | Docs: module `PROGRESS.md` + `TEST-PLAN.md` (from `docs/templates/`), `IMPLEMENTATION-PLAN.md` (this file); update `docs/modules/hr/PROGRESS.md` (employee merged, org structure merged, attendance in progress, evidence per tick) | PROGRESS updated with evidence | — |
| A14 | PR: `bot-007/hr-attendance` → dev, Closes #466; comment on #466 with head SHA, files, CI status; Bot-001 review + merge on 5/5 green (no self-merge) | PR open, CI 5/5 green | Merge by Bot-001 |

## Out of scope

Other modules' tables and services (leave #467, payroll #469); employee rows themselves (only soft references to them); statutory figures as active data; biometric devices and GPS tracking; payroll calculation (module 05 reads attendance totals); tax logic (payroll #469, blocked D-15/D-18); attachments (document panels hidden until that module exists); quota calls (HR has no documents; reserved only).

## Open questions (for the PR / #479, with recommended answers)

1. Shift-update normalization vs 422 codes (D-ATT-10). Recommended: add a dedicated 422 code in a contracts follow-up.
2. Missing branch validation on holiday-calendar create (D-ATT-11). Recommended: add `HR_HOLIDAY_CALENDAR_BRANCH_NOT_FOUND` (404) if branch validation is wanted.
3. Shift assignments have no audit events (D-ATT-12). Recommended: add a `hr_shift_assignment` registry resource in a follow-up so assignments get events.
4. OPEN records vs `canDisable` (D-ATT-13). Recommended: keep NOT a blocker; disabling strands clock-out until re-enable restores exact state.
5. Original-values retention in audit metadata only (D-ATT-14). Recommended: accept; add `original_*` columns only if a later need arises.
6. Feature facts (D-ATT-2). Recommended: confirm the module-switch path wires `canDisable` without a `FEATURE_FACTS` entry.
7. Hand-edited generated files (D-ATT-5). Recommended: Bot-001 runs the generators on fresh dev; follow-up PR only if a diff appears.
8. E2E screenshots: Bot-007 has no live-browser access in this environment, so screenshots cannot be inspected here; CI runs the e2e spec. Recommended: Bot-001 / Khaled inspect on review, or accept CI as proof for this PR.
9. HTTP coverage gaps: correction approve/reject happy paths and three codes need a second org member / scoped grants (#464 fixture). Recommended: cover in #464, not this PR.
