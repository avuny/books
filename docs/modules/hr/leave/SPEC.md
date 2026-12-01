# HR 04 Leave management

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Proposed**, nothing here is approved until Khaled records decisions (see `DECISIONS.md` in the hr folder) |
| Owner | unassigned (Khaled decides which bot) |
| Phase | Phase 1 Core people |
| Product module | `hr_leave` |
| Depends on | employee, attendance (holiday calendar function). |
| Parent | [`../README.md`](../README.md), [`../SPEC.md`](../SPEC.md) (shared rules H1 to H14 apply to this module) |
| Nav | [`../NAV.md`](../NAV.md) |

## 0. Reading order for agents
`AGENTS.md`, `docs/modules/hr/SPEC.md` sections 1 to 6, then this file, then your PROGRESS file. The shared SPEC wins over this file. Record any deviation in PROGRESS.

## 1. Purpose and non-goals
Leave types, entitlements and accrual, requests, approvals, a team calendar, and a balance that is always explainable.

Out of scope: Payout of unused leave at termination (module 09 uses leave balances). Statutory leave amounts are data (module 06 pattern).

## 2. Feature gate and navigation
- Product module key: `hr_leave`. Each HR item is its own switchable product module (see `../SPEC.md` section 4). `hr_core` is the required base: every other HR module `dependsOn` it. `hr` itself is only the sidebar group and the docs folder, with no business logic.
- Disable rule class: `new_documents`. Enable and disable follow FEATURES-SPEC section 6 by analogy (drafts block disabling, no data deleted, posted records never touched).
- `canDisable(orgId)` returns blockers as data: unresolved drafts and pending approvals of this module, product modules that depend on it and are on, and any record that would be orphaned. Re-enabling restores the exact prior state and the stored role grants.
- While off: routes refuse writes with the stable module-off code, the sidebar items disappear, stored data and role grants stay.
- Sidebar items, route prefixes, permission keys and labels for this module are listed in [`../NAV.md`](../NAV.md). Phase 0 checks the real registry format first.

## 3. Data
Every tenant table has a non-null `org_id`, money is bigint minor units, ids are uuid, tables follow the repo's schema conventions and migrations are append-only. Table list (columns are a starting point, Phase 0 finalizes them against the repo):
- hr_leave_types: code, name, paid, requires_attachment, max_consecutive_days, accrual rule reference, carry_over rule, gender or tenure restriction as data
- hr_leave_policies: which leave types and entitlements apply to which grade, branch or contract type, effective-dated
- hr_leave_ledger: append-only rows (ACCRUAL, USAGE, ADJUSTMENT, EXPIRY, CARRY_OVER) per employee and leave type. Balance is the sum, never a stored editable number.
- hr_leave_requests: employee_id, type, start, end, half_day flags, days (computed), status (DRAFT, PENDING, APPROVED, REJECTED, CANCELLED), approver chain, decided_by, reason

## 4. Business rules
- R1 Balance equals the sum of the ledger. Adjustments are new rows with a reason.
- R2 Days are counted with the shared holiday and weekly-off function (attendance R6).
- R3 Overlapping approved requests for one employee are refused.
- R4 Approval is by the manager chain defined in module 01. An approver cannot approve their own request.
- R5 Approved leave marks attendance as excused leave for those dates without editing attendance records.
- R6 Accrual runs as an idempotent job per employee and period; a re-run produces no duplicate ledger rows.

## 5. API and permissions
- Routes are org scoped under `/organizations/{orgId}/hr/...`, one endpoint per file, services return `Result`, errors are UPPER_SNAKE codes in `@avuny/contracts`, all copy in en and ar locale files.
- Permissions added to the registry (product module `hr`): hr_leave_type, hr_leave_policy, hr_leave_request: list, create, read, update, delete; hr_leave_request: approve, read_all; hr_leave_ledger: adjust.
- Scope (own, direct reports, all) is applied in the service, see module 13.

## 6. Integration with the main app
- Roles and permissions: registry entries and the shared scope rules (module 13).
- Audit: an activity-log event for every state change, no sensitive values in metadata.
- Party and accounting: only through their services. Accounting posts only where this file says so.
- Attachments: through the attachments module when it exists (`docs/modules/attachments/SPEC.md`, owner decisions pending). Until then document panels stay hidden and no bytes are stored in HR tables.
- Import and export: through the import-export platform, with an explicit export permission.

## 7. UI
Request form with live balance and day count, my leave page, approvals inbox, team calendar, balance statement per employee.
Every screen: en and ar, RTL, keyboard operable, dark and light, empty, loading and error states, screenshots inspected before the work is called done.

## 8. Acceptance criteria
- AC1 Balance always equals ledger sum and every change has a row.
- AC2 Overlap and insufficient balance are refused with stable codes.
- AC3 Self-approval is refused.
- AC4 Accrual job re-run creates no duplicates.
- AC5 Day count skips weekly off days and holidays in the organization time zone.
Each criterion maps to a named test in this module's TEST-PLAN.

## 9. Open decisions (all OPEN until Khaled records them)
- D-HR-7 Single approval level or configurable chain? Recommendation: manager then optional HR in v1.
- D-HR-8 Statutory leave types and amounts are seeded as editable data only after the owner or an accountant confirms them.

## 10. Files the owning bot creates at kickoff
Copy `docs/templates/MODULE-PROGRESS.md` and `docs/templates/TEST-PLAN.md` into this folder as `PROGRESS.md` and `TEST-PLAN.md`, and write `IMPLEMENTATION-PLAN.md` with task ids, done-when and gates. The kickoff prompt is `docs/modules/hr/kickoff/04-leave.md`.
