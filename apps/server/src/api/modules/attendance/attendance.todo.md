# Attendance module — working notes (HR 03, #466, hr_attendance)

Owner: Avuny-Bot-007. Copy model: employee (HR 01) + org-structure (HR 02),
file-for-file. Server slice only (Phase 3); web/docs/PR are later phases.

## What exists in this build (server, backend only)

- `attendance.service.ts` — `createAttendanceService(deps)`: shifts CRUD+list+
  options, shift assignments CRUD+list, clock-in / clock-out / get / list
  records, corrections create / get / list / decide, holiday calendars
  CRUD+list+options, holidays CRUD+list, overtime rules CRUD+list, plus
  `canDisable`. Every method returns `Result`; permission first, then the
  `hr_attendance` gate on writes only (D-EMP-5); reads are never gated.
- `attendance.repository.ts` — per-resource insert / findById (+lock) /
  findByCode / list / listOptions / update / softDelete, overlap lookups,
  assignment-in-force, rule-in-force, holidays-on-date, overtime sum for a
  calendar month, transaction.
- `attendance.mapper.ts` — per-resource DTO mappers; overtime multiplier
  parses from Drizzle `numeric(10, 4)` (string) to a JS number (DTO is
  `z.number()`).
- `attendance.rules.ts` — `parseTimeOfDay`, `validateShiftTimes`,
  `rangesOverlap`, `computeAttendanceMinutes` (R2+R4), `attendanceRules`.
- `holiday-resolver.ts` — R6, the ONE holiday/weekly-off function:
  `workDateInTimezone`, `weekdayOf`, `resolveDayType`,
  `minutesSinceDateStart`. Pure, plain-data in/out; leave (#467) and
  payroll (#469) import it from here — nobody re-implements it.
- `attendance.types.ts` — `PermissionChecker`, `ModuleGate`,
  `ScopeResolver`, `CanDisableBlocker/Result`, `AttendanceServiceDeps`.
- `attendance.permissions.ts` — LIST/CREATE/READ/UPDATE (+DELETE where the
  registry allows it) per resource as `"<action>:hr-<resource>"`, plus
  `approve_correction:hr-attendance` and `read_all:hr-attendance`.
- `attendance.errors.ts` / `attendance.error-map.ts` — 29 `HR_*` codes with
  HTTP statuses (404 / 403 / 409 / 422).
- `deps.ts` — lazy singletons + Proxy exports; gate reads the entitlement
  snapshot (`hr_attendance`); default scope resolver returns "all".
- `testing.ts` — in-memory repository fake for all 7 tables + employee
  rows, `FakeActivityLog`, `FakePermissionChecker`, `FakeModuleGate`
  (default `{hr_attendance: "enabled", hr_core: "enabled"}`),
  `FakeScopeResolver`.
- `hono-routes/` — one file per endpoint (35 total), operationIds
  `createShift`, `listShifts`, `shiftOptions`, `getShift`, `updateShift`,
  `deleteShift`, `createShiftAssignment`, `listShiftAssignments`,
  `getShiftAssignment`, `updateShiftAssignment`, `deleteShiftAssignment`,
  `clockIn`, `clockOut`, `listAttendanceRecords`, `getAttendanceRecord`,
  `createAttendanceCorrection`, `listAttendanceCorrections`,
  `getAttendanceCorrection`, `decideAttendanceCorrection`,
  `createHolidayCalendar`, `listHolidayCalendars`,
  `holidayCalendarOptions`, `getHolidayCalendar`, `updateHolidayCalendar`,
  `deleteHolidayCalendar`, `createHoliday`, `listHolidays`, `getHoliday`,
  `updateHoliday`, `deleteHoliday`, `createOvertimeRule`,
  `listOvertimeRules`, `getOvertimeRule`, `updateOvertimeRule`,
  `deleteOvertimeRule`. Mounted in `routes.ts` as
  `app.route("/attendance", …)` (hand-edit of the codegen regions only).
- `__tests__/` — service spec (fakes) + rules spec.
- `attendance.routes.int.test.ts` — auth, authorization, entitlement,
  lifecycle per resource, AC1/AC2, R5, conflicts/validation, listing,
  tenant isolation, audit log, scope (owner all-scope only — see below).
- `packages/contracts/src/attendance/` (Phase 1) + registry additions in
  this build: no-sidebar MODULES entries `hr_holiday_calendar`,
  `hr_overtime_rule`, `hr_attendance_correction` (hr_branch/hr_grade
  precedent) so their activity-log events are typed; correction approval
  logs `hr_attendance.corrected`.
- `apps/server/src/api/intl/locales/attendance/{en,ar}.json` —
  `errors.<CODE>` for all 29 codes, copied from the contracts attendance
  locales. `i18next.ts` / `i18next.d.ts` hand-edited to add `attendance`
  AND the missing `employee` / `org-structure` namespaces (see below).
- `apps/server/src/api/test-support/factories.ts` — `setModuleOverride`
  now uses its `key` parameter for the `organizationModules` row (was
  hardcoded `module.crm`); new shared `enableHrCore` / `disableHrCore` /
  `enableHrAttendance` / `disableHrAttendance` helpers used by the int
  test (the shared enableHrCore helper folded into this run).
- `apps/server/src/api/modules/module-deps.test.ts` — added
  `"attendance": ["hr_attendance"]` to `DIR_PRODUCT_OVERRIDES` (dir name
  maps to no registry key).
- `packages/db/src/schema/hr/hr-*.ts` (Phase 2) + migration 0081 (frozen).

## Design decisions

- R1: the work date is DERIVED by the service from the check-in instant
  in the org time zone (`organizations.timezone`); the client-supplied
  `workDate` is schema-validated but never stored.
- R2/R4: computed minutes are stored at close from the shift and the
  overtime rule in force on the work date; later shift edits never
  rewrite history. The multiplier is NOT applied in the service (payroll
  reads it with the stored minutes).
- R3: a closed record changes only through an approved correction;
  approving applies the proposed values, moves the record to CORRECTED
  and recomputes its minutes. The record table has no `original_*`
  columns, so the original values survive in the correction row and in
  the `hr_attendance.corrected` audit metadata (`from`/`to`).
- R5: service-enforced via `findOpenAttendanceRecord` — the DB phase
  deliberately added no partial unique index.
- R6: see `holiday-resolver.ts` above; a holiday wins over a weekly-off
  day; end <= start is treated as +1440 (crosses midnight).
- Gate: permission first, then module gate on writes only, per-resource
  `*_MODULE_DISABLED` code (D-EMP-5 pattern — SPEC says gate first; the
  deviation is flagged for Bot-001 in the PR body).
- Scope (D-EMP-8, AC4): `read_all:hr-attendance` bypasses the resolver
  (always "all"); otherwise the resolver decides all / direct-reports /
  own. Single-row reads out of scope answer 404; write targets out of
  scope answer `HR_ATTENDANCE_FORBIDDEN` (403). Shifts, calendars,
  holidays and overtime rules are structural: scope narrows nothing on
  their CRUD (org-structure precedent).
- `canDisable`: blockers are PENDING corrections (AC5) and dependent
  modules on (`hr_leave`, `hr_payroll`); OPEN records are NOT a blocker
  (disabling strands clock-out until re-enable, which restores exact
  state per H11). No permission check inside `canDisable` (the
  feature-switch machinery owns the toggle permission).
- Shift assignments have no audit events (no registry resource for them).
- Holiday `paid` list filter: OMITTED — no repo-wide boolean query-filter
  precedent was found (Phase 1 already recorded this).
- No-sidebar resources need no sidebar permission-map entry
  (hr_branch/hr_grade precedent); the map already had `hrAttendance`,
  `hrShift`, `hrHoliday` from Phase 1.
- Feature facts: NO `module.hr_attendance` entry was added to
  `FEATURE_FACTS` — its keys are `feature.*` only and `hr_attendance` is
  a `module.*` key; module-disable wiring belongs in the module-switch
  path, not `FEATURE_FACTS`. `module.hr_core` is similarly unwired today.
- Clock-out error mapping: CLOSED record → `HR_ATTENDANCE_RECORD_CLOSED`
  (409); CORRECTED record → `HR_ATTENDANCE_RECORD_NOT_OPEN` (422);
  check-out at or before check-in → `HR_ATTENDANCE_CHECK_OUT_BEFORE_CHECK_IN`
  (422).

## Open questions (do not guess — see the PR body / report)

1. Shift update with a merged end <= start and `crossesMidnight` false:
   the service normalizes to `crossesMidnight=true`. Recommend a
   dedicated 422 code in a contracts follow-up (same for an inverted
   effective range on assignment / overtime-rule update, currently
   refused with the overlap code, 409).
2. No error code exists for a missing branch on holiday-calendar
   create/update, so the service does not validate branch existence
   (soft ref stored as sent). Recommend a `HR_HOLIDAY_CALENDAR_BRANCH_NOT_FOUND`
   (404) code if branch validation is wanted.
3. Shift assignments have no audit events — add a registry resource
   (`hr_shift_assignment`) or accept the gap?
4. OPEN records vs `canDisable`: currently NOT a blocker. If Bot-001
   wants disabling to refuse with open check-ins, that is a service
   change + a new blocker code.
5. Original-values retention relies on the audit metadata (no
   `original_*` columns on the record table). Acceptable, or should a
   later migration add the columns?
6. `feature-facts.ts`: no `module.hr_attendance` entry (see above) —
   confirm the module-switch path wires `canDisable` without it.
7. Hand-edits in this build that the generators must confirm:
   `routes.ts` codegen regions (a generator run will also reorder other
   existing lines, which are not currently in generator order),
   `i18next.ts` / `i18next.d.ts` (attendance + the pre-existing missing
   employee/org-structure namespaces — the generator was apparently not
   re-run/committed after PR #513/#515).
8. HTTP coverage gaps (unit-tested only, same fixture gap as employee):
   correction approve/reject happy paths, `HR_ATTENDANCE_RECORD_NOT_OPEN`,
   `HR_ATTENDANCE_CORRECTION_ALREADY_DECIDED` and
   `HR_ATTENDANCE_FORBIDDEN` need a second org member / scoped grants
   (#464 fixture); `canDisable` (AC5) has no route of its own.

## Verification (coordinator / CI — not run in this build)

- `pnpm --filter @avuny/books-server test` (unit: service + rules specs)
- `pnpm test:int` (integration: `attendance.routes.int.test.ts`)
- `pnpm typecheck`, `pnpm lint`
- `pnpm --filter @avuny/books-server intl:generate` (verify the
  attendance / employee / org-structure namespaces survive it),
  `routes:generate` (verify the /attendance mount survives it),
  `openapi:generate` + `api:generate`
- CI on the PR is the only proof the tests pass; do not claim green
  until it runs.
