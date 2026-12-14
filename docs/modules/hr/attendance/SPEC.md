# HR 03 Attendance, shifts and holidays

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Proposed**, nothing here is approved until Khaled records decisions (see `DECISIONS.md` in the hr folder) |
| Owner | unassigned (Khaled decides which bot) |
| Phase | Phase 1 Core people |
| Product module | `hr_attendance` |
| Depends on | employee, org-structure (soft). |
| Parent | [`../README.md`](../README.md), [`../SPEC.md`](../SPEC.md) (shared rules H1 to H14 apply to this module) |
| Nav | [`../NAV.md`](../NAV.md) |

## 0. Reading order for agents
`AGENTS.md`, `docs/modules/hr/SPEC.md` sections 1 to 6, then this file, then your PROGRESS file. The shared SPEC wins over this file. Record any deviation in PROGRESS.

## 1. Purpose and non-goals
Work schedules, shift assignment, clock in and out, manual corrections with approval, lateness, early leave, overtime, and the holiday calendar.

Out of scope: Biometric device drivers and GPS tracking (a later integration behind an interface). Payroll calculation (module 05 reads attendance totals).

## 2. Feature gate and navigation
- Product module key: `hr_attendance`. Each HR item is its own switchable product module (see `../SPEC.md` section 4). `hr_core` is the required base: every other HR module `dependsOn` it. `hr` itself is only the sidebar group and the docs folder, with no business logic.
- Disable rule class: `new_documents`. Enable and disable follow FEATURES-SPEC section 6 by analogy (drafts block disabling, no data deleted, posted records never touched).
- `canDisable(orgId)` returns blockers as data: unresolved drafts and pending approvals of this module, product modules that depend on it and are on, and any record that would be orphaned. Re-enabling restores the exact prior state and the stored role grants.
- While off: routes refuse writes with the stable module-off code, the sidebar items disappear, stored data and role grants stay.
- Sidebar items, route prefixes, permission keys and labels for this module are listed in [`../NAV.md`](../NAV.md). Phase 0 checks the real registry format first.

## 3. Data
Every tenant table has a non-null `org_id`, money is bigint minor units, ids are uuid, tables follow the repo's schema conventions and migrations are append-only. Table list (columns are a starting point, Phase 0 finalizes them against the repo):
- hr_shifts: org_id, code, name, start_time, end_time, break_minutes, grace_minutes, crosses_midnight, weekly_off_days
- hr_shift_assignments: employee_id, shift_id, effective_from, effective_to
- hr_attendance_records: employee_id, work_date, check_in_at, check_out_at, source (WEB, MOBILE, MANUAL, IMPORT), status (OPEN, CLOSED, CORRECTED), computed late_minutes, early_minutes, worked_minutes, overtime_minutes
- hr_attendance_corrections: record_id, requested_by, reason, proposed values, status (PENDING, APPROVED, REJECTED), decided_by
- hr_holiday_calendars and hr_holidays: date, name (en, ar), paid flag, calendar assigned to branch or whole organization
- hr_overtime_rules: data, not code (multiplier by day type, daily and monthly caps)

## 4. Business rules
- R1 The organization time zone decides the work date. Never UTC.
- R2 A record is computed from times and the shift in force on that date. Computed fields are stored so later shift edits do not change history.
- R3 A closed record changes only through an approved correction, and the original values are kept.
- R4 Overtime uses the rule set in force on the work date. Rates and caps are data (module 06 pattern), not constants.
- R5 Two open check-ins for one employee and date are refused.
- R6 Holiday and weekly-off handling is resolved by one function used by attendance, leave and payroll. Nobody re-implements it.

## 5. API and permissions
- Routes are org scoped under `/organizations/{orgId}/hr/...`, one endpoint per file, services return `Result`, errors are UPPER_SNAKE codes in `@avuny/contracts`, all copy in en and ar locale files.
- Permissions added to the registry (product module `hr`): hr_shift, hr_attendance, hr_holiday: list, create, read, update, delete; hr_attendance: approve_correction, read_all (otherwise only own and direct reports).
- Scope (own, direct reports, all) is applied in the service, see module 13.

## 6. Integration with the main app
- Roles and permissions: registry entries and the shared scope rules (module 13).
- Audit: an activity-log event for every state change, no sensitive values in metadata.
- Party and accounting: only through their services. Accounting posts only where this file says so.
- Attachments: through the attachments module when it exists (`docs/modules/attachments/SPEC.md`, owner decisions pending). Until then document panels stay hidden and no bytes are stored in HR tables.
- Import and export: through the import-export platform, with an explicit export permission.

## 7. UI
Today board, monthly timesheet grid per employee, shift planner, correction request dialog, holiday calendar. Mobile friendly clock in and out screen.
Every screen: en and ar, RTL, keyboard operable, dark and light, empty, loading and error states, screenshots inspected before the work is called done.

## 8. Acceptance criteria
- AC1 Check in and out produce one record with lateness and overtime computed from the shift.
- AC2 Work date follows the organization time zone around midnight.
- AC3 A correction needs approval and keeps the original values.
- AC4 A manager sees direct reports only, an HR role sees all, other roles see only themselves.
- AC5 Disabling the feature is refused while PENDING corrections exist (canDisable blockers).
Each criterion maps to a named test in this module's TEST-PLAN.

## 9. Open decisions (all OPEN until Khaled records them)
- D-HR-5 Attendance sources in v1: web and mobile manual clocking only, device integration later. Confirm.
- D-HR-6 Overtime approval: pre-approved or after the fact? Recommendation: after the fact with manager approval.

## 10. Files the owning bot creates at kickoff
Copy `docs/templates/MODULE-PROGRESS.md` and `docs/templates/TEST-PLAN.md` into this folder as `PROGRESS.md` and `TEST-PLAN.md`, and write `IMPLEMENTATION-PLAN.md` with task ids, done-when and gates. The kickoff prompt is `docs/modules/hr/kickoff/03-attendance.md`.
