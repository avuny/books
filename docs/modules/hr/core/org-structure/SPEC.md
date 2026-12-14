# HR 02 Organization structure

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Proposed**, nothing here is approved until Khaled records decisions (see `DECISIONS.md` in the hr folder) |
| Owner | unassigned (Khaled decides which bot) |
| Phase | Phase 1 Core people |
| Product module | `hr_core` |
| Depends on | employee (hard). |
| Parent | [`../../README.md`](../../README.md), [`../../SPEC.md`](../../SPEC.md) (shared rules H1 to H14 apply to this module) |
| Nav | [`../NAV.md`](../NAV.md) |

## 0. Reading order for agents
`AGENTS.md`, `docs/modules/hr/SPEC.md` sections 1 to 6, then this file, then your PROGRESS file. The shared SPEC wins over this file. Record any deviation in PROGRESS.

## 1. Purpose and non-goals
Departments, branches or work units, positions (job titles), grades, and reporting lines, with a readable org chart.

Out of scope: Legal entities and multi-company consolidation. Warehouses and stock locations (they stay in inventory).

## 2. Feature gate and navigation
- Product module key: `hr_core`. Each HR item is its own switchable product module (see `../SPEC.md` section 4). `hr_core` is the required base: every other HR module `dependsOn` it. `hr` itself is only the sidebar group and the docs folder, with no business logic.
- Disable rule class: `none`. Enable and disable follow FEATURES-SPEC section 6 by analogy (drafts block disabling, no data deleted, posted records never touched).
- `canDisable(orgId)` returns blockers as data: unresolved drafts and pending approvals of this module, product modules that depend on it and are on, and any record that would be orphaned. Re-enabling restores the exact prior state and the stored role grants.
- While off: routes refuse writes with the stable module-off code, the sidebar items disappear, stored data and role grants stay.
- Sidebar items, route prefixes, permission keys and labels for this module are listed in [`../NAV.md`](../NAV.md). Phase 0 checks the real registry format first.

## 3. Data
Every tenant table has a non-null `org_id`, money is bigint minor units, ids are uuid, tables follow the repo's schema conventions and migrations are append-only. Table list (columns are a starting point, Phase 0 finalizes them against the repo):
- hr_departments: org_id, code, name (en, ar), parent_id, head_employee_id, status
- hr_branches: org_id, code, name, address, status (HR work units; they do not replace warehouses)
- hr_positions: org_id, code, title (en, ar), department_id, grade_id, headcount_planned, status
- hr_grades: org_id, code, name, rank, optional salary band min and max (minor units, sensitive)

## 4. Business rules
- R1 Department parent links must not create a cycle.
- R2 A department, position or grade that is referenced by an employee cannot be deleted. It can be marked INACTIVE.
- R3 Planned headcount is advice only. Exceeding it shows a warning and does not block hiring.
- R4 The org chart is built from employee.manager_id and department.parent_id, read-only, one query per level of depth with a depth cap.

## 5. API and permissions
- Routes are org scoped under `/organizations/{orgId}/hr/...`, one endpoint per file, services return `Result`, errors are UPPER_SNAKE codes in `@avuny/contracts`, all copy in en and ar locale files.
- Permissions added to the registry (product module `hr`): hr_department, hr_branch, hr_position, hr_grade: list, create, read, update, delete.
- Scope (own, direct reports, all) is applied in the service, see module 13.

## 6. Integration with the main app
- Roles and permissions: registry entries and the shared scope rules (module 13).
- Audit: an activity-log event for every state change, no sensitive values in metadata.
- Party and accounting: only through their services. Accounting posts only where this file says so.
- Attachments: through the attachments module when it exists (`docs/modules/attachments/SPEC.md`, owner decisions pending). Until then document panels stay hidden and no bytes are stored in HR tables.
- Import and export: through the import-export platform, with an explicit export permission.

## 7. UI
Tree view for departments, position list with vacancy count, org chart page with expand and collapse and a keyboard path.
Every screen: en and ar, RTL, keyboard operable, dark and light, empty, loading and error states, screenshots inspected before the work is called done.

## 8. Acceptance criteria
- AC1 CRUD per resource, isolated by organization.
- AC2 Cycle in department parents is refused.
- AC3 Deleting a referenced department, position or grade is refused and the item can be made INACTIVE.
- AC4 Org chart returns only employees the caller may see and never includes sensitive fields.
Each criterion maps to a named test in this module's TEST-PLAN.

## 9. Open decisions (all OPEN until Khaled records them)
- D-HR-4 Are branches HR-only work units, or do they reuse a shared organization branch concept if one exists? Phase 0 checks the repository first.

## 10. Files the owning bot creates at kickoff
Copy `docs/templates/MODULE-PROGRESS.md` and `docs/templates/TEST-PLAN.md` into this folder as `PROGRESS.md` and `TEST-PLAN.md`, and write `IMPLEMENTATION-PLAN.md` with task ids, done-when and gates. The kickoff prompt is `docs/modules/hr/kickoff/02-org-structure.md`.
