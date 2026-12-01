# HR 05 Payroll

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Proposed**, nothing here is approved until Khaled records decisions (see `DECISIONS.md` in the hr folder) |
| Owner | unassigned (Khaled decides which bot) |
| Phase | Phase 2 Money and self-service |
| Product module | `hr_payroll` |
| Depends on | employee, org-structure, attendance, leave (hard for inputs), payroll-rules (hard), accounting (soft: posting is skipped with a clear code when accounting is off). |
| Parent | [`../README.md`](../README.md), [`../SPEC.md`](../SPEC.md) (shared rules H1 to H14 apply to this module) |
| Nav | [`../NAV.md`](../NAV.md) |

## 0. Reading order for agents
`AGENTS.md`, `docs/modules/hr/SPEC.md` sections 1 to 6, then this file, then your PROGRESS file. The shared SPEC wins over this file. Record any deviation in PROGRESS.

## 1. Purpose and non-goals
Salary structures, employee compensation, monthly payroll runs, payslips, approval, and one balanced journal per approved run.

Out of scope: Bank file generation and payment execution in v1 (a later phase). Statutory rates (module 06). Expense reimbursement (module 07 feeds lines in).

## 2. Feature gate and navigation
- Product module key: `hr_payroll`. Each HR item is its own switchable product module (see `../SPEC.md` section 4). `hr_core` is the required base: every other HR module `dependsOn` it. `hr` itself is only the sidebar group and the docs folder, with no business logic.
- Disable rule class: `structural`. Enable and disable follow FEATURES-SPEC section 6 by analogy (drafts block disabling, no data deleted, posted records never touched).
- `canDisable(orgId)` returns blockers as data: unresolved drafts and pending approvals of this module, product modules that depend on it and are on, and any record that would be orphaned. Re-enabling restores the exact prior state and the stored role grants.
- While off: routes refuse writes with the stable module-off code, the sidebar items disappear, stored data and role grants stay.
- Sidebar items, route prefixes, permission keys and labels for this module are listed in [`../NAV.md`](../NAV.md). Phase 0 checks the real registry format first.

## 3. Data
Every tenant table has a non-null `org_id`, money is bigint minor units, ids are uuid, tables follow the repo's schema conventions and migrations are append-only. Table list (columns are a starting point, Phase 0 finalizes them against the repo):
- hr_salary_structures and hr_structure_components: earnings and deductions, each with a type, calculation (FIXED, PERCENT_OF, RULE, FORMULA_REF) and an accounting account mapping
- hr_employee_compensation: effective-dated base pay and component overrides, sensitive
- hr_payroll_runs: period, status (DRAFT, CALCULATED, APPROVED, POSTED, REVERSED, CANCELLED), totals in minor units, rule_version_refs, journal_entry_id
- hr_payslips and hr_payslip_lines: one per employee per run, every line stores its inputs, rule id and version, and amount in minor units so a payslip is reproducible years later

## 4. Business rules
- R1 Money is bigint minor units. No floats anywhere in calculation.
- R2 A run is calculated from a frozen snapshot of attendance, leave, compensation and rule versions at calculation time.
- R3 Approve locks the run. A posted run is never edited. A correction is a reversal plus a new run, or an adjustment line in the next run.
- R4 All payroll money goes through the accounting module. A run posts through `postBusinessEvent` (new event types, see ../ACCOUNTING.md) using account mapping keys only. HR never names an account in code, never writes accounting tables, and keeps no ledger or balance of its own for money. Posting is chunked so one request does not compose many posting calls (platform Worker subrequest limit D14).
- R5 Posting is idempotent by run id. A retry never double-posts.
- R6 Payslip PDF and screens render en and ar. Salary data is visible only to read_sensitive and to the employee themself.
- R7 Rounding is half up on the final minor unit of each line, with the rule stated in the payslip line metadata.

## 5. API and permissions
- Routes are org scoped under `/organizations/{orgId}/hr/...`, one endpoint per file, services return `Result`, errors are UPPER_SNAKE codes in `@avuny/contracts`, all copy in en and ar locale files.
- Permissions added to the registry (product module `hr`): hr_salary_structure, hr_compensation, hr_payroll_run, hr_payslip: list, create, read, update, delete as relevant; hr_payroll_run: calculate, approve, post, reverse; hr_payslip: read_all.
- Scope (own, direct reports, all) is applied in the service, see module 13.

## 6. Integration with the main app
- Roles and permissions: registry entries and the shared scope rules (module 13).
- Audit: an activity-log event for every state change, no sensitive values in metadata.
- Party and accounting: only through their services. Accounting posts only where this file says so.
- Attachments: through the attachments module when it exists (`docs/modules/attachments/SPEC.md`, owner decisions pending). Until then document panels stay hidden and no bytes are stored in HR tables.
- Import and export: through the import-export platform, with an explicit export permission.

## 7. UI
Structure editor, compensation tab on employee, payroll run wizard (period, preview, exceptions list, approve, post), payslip view and print, run totals reconciliation panel.
Every screen: en and ar, RTL, keyboard operable, dark and light, empty, loading and error states, screenshots inspected before the work is called done.

## 8. Acceptance criteria
- AC1 A run for a sample organization reproduces hand-calculated payslips to the minor unit.
- AC2 Approved and posted runs refuse edits.
- AC3 The journal debits equal credits and equal the run totals.
- AC4 Re-posting the same run creates no second journal.
- AC5 A payslip recalculated from stored lines matches the original after the rule data later changes.
- AC6 With accounting off, posting returns a stable code and the run stays APPROVED.
Each criterion maps to a named test in this module's TEST-PLAN.

## 9. Open decisions (all OPEN until Khaled records them)
- D-HR-9 Payroll period: monthly only in v1, or also weekly and bi-weekly? Recommendation: monthly in v1.
- D-HR-10 Salary payment: recorded through the accounting payment path (event payroll_payment, Cr Cash or Bank), never as an HR-only paid flag. Recommendation: yes, one payment event per run or per employee batch.
- D-HR-11 Which default chart accounts and mapping keys are added for salaries payable, social insurance payable, income tax payable, employee advances, employee loans, expense claims payable (see ../ACCOUNTING.md section 2)? Needs the accountant.

## 10. Files the owning bot creates at kickoff
Copy `docs/templates/MODULE-PROGRESS.md` and `docs/templates/TEST-PLAN.md` into this folder as `PROGRESS.md` and `TEST-PLAN.md`, and write `IMPLEMENTATION-PLAN.md` with task ids, done-when and gates. The kickoff prompt is `docs/modules/hr/kickoff/05-payroll.md`.
