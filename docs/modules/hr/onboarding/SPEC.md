# HR 09 Onboarding and offboarding

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Proposed**, nothing here is approved until Khaled records decisions (see `DECISIONS.md` in the hr folder) |
| Owner | unassigned (Khaled decides which bot) |
| Phase | Phase 3 Talent and reporting |
| Product module | `hr_onboarding` |
| Depends on | employee (hard), payroll and leave (soft, for settlement), expenses-custody (soft), attachments (soft). |
| Parent | [`../README.md`](../README.md), [`../SPEC.md`](../SPEC.md) (shared rules H1 to H14 apply to this module) |
| Nav | [`../NAV.md`](../NAV.md) |

## 0. Reading order for agents
`AGENTS.md`, `docs/modules/hr/SPEC.md` sections 1 to 6, then this file, then your PROGRESS file. The shared SPEC wins over this file. Record any deviation in PROGRESS.

## 1. Purpose and non-goals
Checklist templates for joining and leaving, task assignment with due dates, asset handover records, exit interview, and a final settlement that proposes pay, unused leave, and recoveries for review.

Out of scope: Automatic payout. Final settlement is always a reviewed proposal that becomes a payroll adjustment line or a payment through existing services.

## 2. Feature gate and navigation
- Product module key: `hr_onboarding`. Each HR item is its own switchable product module (see `../SPEC.md` section 4). `hr_core` is the required base: every other HR module `dependsOn` it. `hr` itself is only the sidebar group and the docs folder, with no business logic.
- Disable rule class: `new_documents`. Enable and disable follow FEATURES-SPEC section 6 by analogy (drafts block disabling, no data deleted, posted records never touched).
- `canDisable(orgId)` returns blockers as data: unresolved drafts and pending approvals of this module, product modules that depend on it and are on, and any record that would be orphaned. Re-enabling restores the exact prior state and the stored role grants.
- While off: routes refuse writes with the stable module-off code, the sidebar items disappear, stored data and role grants stay.
- Sidebar items, route prefixes, permission keys and labels for this module are listed in [`../NAV.md`](../NAV.md). Phase 0 checks the real registry format first.

## 3. Data
Every tenant table has a non-null `org_id`, money is bigint minor units, ids are uuid, tables follow the repo's schema conventions and migrations are append-only. Table list (columns are a starting point, Phase 0 finalizes them against the repo):
- hr_checklist_templates and items: type (ONBOARDING, OFFBOARDING), role of the owner of each item, due offset days
- hr_checklist_instances and instance_items: employee_id, status, due, completed_by, completed_at
- hr_final_settlements: employee_id, proposed lines (leave balance value, salary to date, loans and advances to recover, other), status (DRAFT, REVIEWED, APPROVED, POSTED), source rule versions
- Asset handover rows link to the extras module (15) when enabled.

## 4. Business rules
- R1 Starting an instance for a terminated or draft employee follows the status rules of module 01.
- R2 Settlement lines are computed with the same rule engine and holiday function as payroll. No second calculation path. The approved settlement posts through accounting as a final_settlement event (../ACCOUNTING.md section 3.6).
- R3 Settlement never writes off a balance silently. Unrecovered amounts are shown and need an explicit approval note.
- R4 Completing an offboarding checklist does not terminate the employee by itself. Termination is a separate permissioned action.
- R5 Leaving employees keep read access to their own payslips for the period set in data.

## 5. API and permissions
- Routes are org scoped under `/organizations/{orgId}/hr/...`, one endpoint per file, services return `Result`, errors are UPPER_SNAKE codes in `@avuny/contracts`, all copy in en and ar locale files.
- Permissions added to the registry (product module `hr`): hr_checklist_template, hr_checklist_instance, hr_final_settlement: list, create, read, update, delete; hr_final_settlement: review, approve.
- Scope (own, direct reports, all) is applied in the service, see module 13.

## 6. Integration with the main app
- Roles and permissions: registry entries and the shared scope rules (module 13).
- Audit: an activity-log event for every state change, no sensitive values in metadata.
- Party and accounting: only through their services. Accounting posts only where this file says so.
- Attachments: through the attachments module when it exists (`docs/modules/attachments/SPEC.md`, owner decisions pending). Until then document panels stay hidden and no bytes are stored in HR tables.
- Import and export: through the import-export platform, with an explicit export permission.

## 7. UI
Template editor, my tasks page, employee checklist progress, settlement worksheet with line sources.
Every screen: en and ar, RTL, keyboard operable, dark and light, empty, loading and error states, screenshots inspected before the work is called done.

## 8. Acceptance criteria
- AC1 Template creates an instance with the right due dates.
- AC2 Settlement matches a hand-calculated example using TEST rule data.
- AC3 Unrecovered balances are surfaced and need an approval note.
- AC4 Completing the checklist does not change employee status.
Each criterion maps to a named test in this module's TEST-PLAN.

## 9. Open decisions (all OPEN until Khaled records them)
- D-HR-17 Notice period and end-of-service rules are rule data (module 06). Same sign-off requirement as payroll rules.

## 10. Files the owning bot creates at kickoff
Copy `docs/templates/MODULE-PROGRESS.md` and `docs/templates/TEST-PLAN.md` into this folder as `PROGRESS.md` and `TEST-PLAN.md`, and write `IMPLEMENTATION-PLAN.md` with task ids, done-when and gates. The kickoff prompt is `docs/modules/hr/kickoff/09-onboarding-offboarding.md`.
