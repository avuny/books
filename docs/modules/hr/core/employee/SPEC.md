# HR 01 Employee master

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Proposed**, nothing here is approved until Khaled records decisions (see `DECISIONS.md` in the hr folder) |
| Owner | unassigned (Khaled decides which bot) |
| Phase | Phase 1 Core people |
| Product module | `hr_core` |
| Depends on | core (hard). party (optional link). accounting not needed. |
| Parent | [`../../README.md`](../../README.md), [`../../SPEC.md`](../../SPEC.md) (shared rules H1 to H14 apply to this module) |
| Nav | [`../NAV.md`](../NAV.md) |

## 0. Reading order for agents
`AGENTS.md`, `docs/modules/hr/SPEC.md` sections 1 to 6, then this file, then your PROGRESS file. The shared SPEC wins over this file. Record any deviation in PROGRESS.

## 1. Purpose and non-goals
One record per person who works for the organization: profile, employment contract history, job history, emergency contacts, documents. It is the master that every other HR module and every vertical (gym trainer, nursery staff) points at. Nothing else keeps its own employee list.

Out of scope: Payroll amounts (module 05), attendance (03), recruitment candidates (08). Candidates are not employees until hired.

## 2. Feature gate and navigation
- Product module key: `hr_core`. Each HR item is its own switchable product module (see `../SPEC.md` section 4). `hr_core` is the required base: every other HR module `dependsOn` it. `hr` itself is only the sidebar group and the docs folder, with no business logic.
- Disable rule class: `none`. Enable and disable follow FEATURES-SPEC section 6 by analogy (drafts block disabling, no data deleted, posted records never touched).
- `canDisable(orgId)` returns blockers as data: unresolved drafts and pending approvals of this module, product modules that depend on it and are on, and any record that would be orphaned. Re-enabling restores the exact prior state and the stored role grants.
- While off: routes refuse writes with the stable module-off code, the sidebar items disappear, stored data and role grants stay.
- Sidebar items, route prefixes, permission keys and labels for this module are listed in [`../NAV.md`](../NAV.md). Phase 0 checks the real registry format first.

## 3. Data
Every tenant table has a non-null `org_id`, money is bigint minor units, ids are uuid, tables follow the repo's schema conventions and migrations are append-only. Table list (columns are a starting point, Phase 0 finalizes them against the repo):
- hr_employees: org_id, code (HR-EMP-000001 style per org), status (DRAFT, ACTIVE, ON_LEAVE, SUSPENDED, TERMINATED), names (en and ar), national_id and birth_date (sensitive), hire_date, termination_date, department_id, position_id, manager_id (employee), branch_id, user_id (optional link to an organization member), party_id (optional, only when the employee is also paid as a vendor)
- hr_employee_contracts: effective-dated employment terms (type, start, end, probation end, work schedule id). Never updated in place; a change adds a row.
- hr_employee_job_history: append-only log of position, department, manager and status changes with effective date and reason
- hr_employee_emergency_contacts, hr_employee_bank_accounts (sensitive, masked)
- Documents (contract copy, ID, certificates) are stored through the attachments module, target type hr_employee. Until that module exists, the document panel is hidden.

## 4. Business rules
- R1 Employee code is generated per organization and is never reused or edited.
- R2 Termination sets status TERMINATED and a termination_date. Nothing is deleted. A terminated employee stays in reports and history.
- R3 Sensitive fields (national id, birth date, bank account) are returned only to callers with read_sensitive:employee, and are masked otherwise. They never appear in logs or in the activity log metadata.
- R4 One employee has at most one linked organization member, and one member links to at most one employee per organization.
- R5 manager_id must not create a cycle. The check runs in the service inside the write transaction.
- R6 Every change to position, department, manager, status or compensation-relevant contract terms writes a job history row in the same transaction.

## 5. API and permissions
- Routes are org scoped under `/organizations/{orgId}/hr/...`, one endpoint per file, services return `Result`, errors are UPPER_SNAKE codes in `@avuny/contracts`, all copy in en and ar locale files.
- Permissions added to the registry (product module `hr`): employee: list, create, read, update, delete (soft, only DRAFT with no history), read_sensitive, terminate.
- Scope (own, direct reports, all) is applied in the service, see module 13.

## 6. Integration with the main app
- Roles and permissions: registry entries and the shared scope rules (module 13).
- Audit: an activity-log event for every state change, no sensitive values in metadata.
- Party and accounting: only through their services. Accounting posts only where this file says so.
- Attachments: through the attachments module when it exists (`docs/modules/attachments/SPEC.md`, owner decisions pending). Until then document panels stay hidden and no bytes are stored in HR tables.
- Import and export: through the import-export platform, with an explicit export permission.

## 7. UI
Employee list with filters (status, department, branch), employee profile with tabs (Profile, Employment, History, Contacts, Documents), new and edit forms, terminate dialog with reason. en and ar copy, RTL, masked field shows a lock label.
Every screen: en and ar, RTL, keyboard operable, dark and light, empty, loading and error states, screenshots inspected before the work is called done.

## 8. Acceptance criteria
- AC1 Create, read, update and soft-delete a DRAFT employee in the owning organization; another organization cannot read or list it.
- AC2 A caller without read_sensitive:employee never receives national id, birth date or bank data in any response or in the audit log.
- AC3 Setting manager_id to create a cycle is refused with a stable error code.
- AC4 Terminate keeps all history and refuses a second terminate.
- AC5 Job history has one row per tracked change and cannot be edited through any route.
Each criterion maps to a named test in this module's TEST-PLAN.

## 9. Open decisions (all OPEN until Khaled records them)
- D-HR-2 Does an employee need a linked Party, or only when they are also a vendor? Recommendation: optional link, no duplicate master.
- D-HR-3 Is national id stored encrypted at rest with a per-organization key? Recommendation: yes if the platform gets a field-encryption helper, otherwise mask and restrict only.

## 10. Files the owning bot creates at kickoff
Copy `docs/templates/MODULE-PROGRESS.md` and `docs/templates/TEST-PLAN.md` into this folder as `PROGRESS.md` and `TEST-PLAN.md`, and write `IMPLEMENTATION-PLAN.md` with task ids, done-when and gates. The kickoff prompt is `docs/modules/hr/kickoff/01-employee.md`.
