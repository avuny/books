# HR 07 Employee expenses, advances and loans

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Proposed**, nothing here is approved until Khaled records decisions (see `DECISIONS.md` in the hr folder) |
| Owner | unassigned (Khaled decides which bot) |
| Phase | Phase 2 Money and self-service |
| Product module | `hr_expenses` |
| Depends on | employee (hard), payroll (soft: reimburse through payroll), accounting (soft), attachments (soft: receipts). |
| Parent | [`../README.md`](../README.md), [`../SPEC.md`](../SPEC.md) (shared rules H1 to H14 apply to this module) |
| Nav | [`../NAV.md`](../NAV.md) |

## 0. Reading order for agents
`AGENTS.md`, `docs/modules/hr/SPEC.md` sections 1 to 6, then this file, then your PROGRESS file. The shared SPEC wins over this file. Record any deviation in PROGRESS.

## 1. Purpose and non-goals
Expense claims with receipts, cash advances and custody, employee loans with installments, and reimbursement or recovery through payroll or a payment.

Out of scope: Corporate card feeds. Vendor bills (stay in purchasing).

## 2. Feature gate and navigation
- Product module key: `hr_expenses`. Each HR item is its own switchable product module (see `../SPEC.md` section 4). `hr_core` is the required base: every other HR module `dependsOn` it. `hr` itself is only the sidebar group and the docs folder, with no business logic.
- Disable rule class: `new_documents`. Enable and disable follow FEATURES-SPEC section 6 by analogy (drafts block disabling, no data deleted, posted records never touched).
- `canDisable(orgId)` returns blockers as data: unresolved drafts and pending approvals of this module, product modules that depend on it and are on, and any record that would be orphaned. Re-enabling restores the exact prior state and the stored role grants.
- While off: routes refuse writes with the stable module-off code, the sidebar items disappear, stored data and role grants stay.
- Sidebar items, route prefixes, permission keys and labels for this module are listed in [`../NAV.md`](../NAV.md). Phase 0 checks the real registry format first.

## 3. Data
Every tenant table has a non-null `org_id`, money is bigint minor units, ids are uuid, tables follow the repo's schema conventions and migrations are append-only. Table list (columns are a starting point, Phase 0 finalizes them against the repo):
- hr_expense_claims and hr_expense_claim_lines: category, date, amount_minor, currency, receipt via attachments, status (DRAFT, SUBMITTED, APPROVED, REJECTED, REIMBURSED)
- hr_advances: amount, purpose, status, settled amount, balance
- hr_loans and hr_loan_installments: principal, installment schedule, status; installments are payroll deduction inputs
- hr_expense_categories: name (en, ar), account mapping

## 4. Business rules
- R1 Money is bigint minor units in the organization currency. One currency, no conversion in v1. Every posting goes through the accounting module (../ACCOUNTING.md), with no HR-side money logic.
- R2 Approval cannot be by the claimant. Amount thresholds for extra approval are data.
- R3 Loan installments are created at approval and are consumed by payroll as deduction lines. A payroll run marks the installment paid in the same transaction as its approval.
- R4 Termination settlement (module 09) reads open advances and loans and proposes recovery. It never writes them off silently.
- R5 Approval posts the claim to Expense claims payable. Reimbursement through payroll clears it inside the payroll journal. Standalone reimbursement posts event expense_reimbursement (Cr Cash or Bank). Advances and loans post their own events. HR keeps schedules and statuses, accounting keeps the balances, and a reconciliation report proves the two agree (../ACCOUNTING.md section 5). Status change and journal commit in one transaction (#963): a posting failure (accounting off, unmapped key, closed period) rolls the transition back to its prior status for claim approval/reimbursement, advance give/settle/recover and loan disburse; duplicate source remains success. Rows diverged by the old status-first order are repaired via the `repost-posting` endpoints, which re-run the same deterministic events.

## 5. API and permissions
- Routes are org scoped under `/organizations/{orgId}/hr/...`, one endpoint per file, services return `Result`, errors are UPPER_SNAKE codes in `@avuny/contracts`, all copy in en and ar locale files.
- Permissions added to the registry (product module `hr`): hr_expense_claim, hr_advance, hr_loan: list, create, read, update, delete; approve, reimburse.
- Scope (own, direct reports, all) is applied in the service, see module 13.

## 6. Integration with the main app
- Roles and permissions: registry entries and the shared scope rules (module 13).
- Audit: an activity-log event for every state change, no sensitive values in metadata.
- Party and accounting: only through their services. Accounting posts only where this file says so.
- Attachments: through the attachments module when it exists (`docs/modules/attachments/SPEC.md`, owner decisions pending). Until then document panels stay hidden and no bytes are stored in HR tables.
- Import and export: through the import-export platform, with an explicit export permission.

## 7. UI
Claim form with receipt upload, my claims, approvals inbox, advance and loan pages with schedule, employee statement of balances.
Every screen: en and ar, RTL, keyboard operable, dark and light, empty, loading and error states, screenshots inspected before the work is called done.

## 8. Acceptance criteria
- AC1 Claim lifecycle with receipts and approval works end to end.
- AC2 Loan installments reduce the balance only when payroll posts.
- AC3 Self-approval is refused.
- AC4 Reimbursement through payroll appears as a payslip earning line.
Each criterion maps to a named test in this module's TEST-PLAN.

## 9. Decisions (recorded in DECISIONS.md; this section was stale and is reconciled here)
- D-HR-14 Interest on loans in v1: none. APPROVED 2026-12-01 (see `../DECISIONS.md`). Previously listed OPEN here; the SPEC was stale.
- D-HR-15 Approval thresholds and categories are seeded empty and set by the organization. APPROVED 2026-12-01 (see `../DECISIONS.md`). Previously listed OPEN here; the SPEC was stale.

## 10. Files the owning bot creates at kickoff
Copy `docs/templates/MODULE-PROGRESS.md` and `docs/templates/TEST-PLAN.md` into this folder as `PROGRESS.md` and `TEST-PLAN.md`, and write `IMPLEMENTATION-PLAN.md` with task ids, done-when and gates. The kickoff prompt is `docs/modules/hr/kickoff/07-expenses-custody.md`.
