# HR 12 Employee self-service

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Proposed**, nothing here is approved until Khaled records decisions (see `DECISIONS.md` in the hr folder) |
| Owner | unassigned (Khaled decides which bot) |
| Phase | Phase 2 Money and self-service |
| Product module | `hr_self_service` |
| Depends on | employee, user link (module 01 R4). Each action needs the module that owns it (leave, attendance, payroll, expenses). |
| Parent | [`../README.md`](../README.md), [`../SPEC.md`](../SPEC.md) (shared rules H1 to H14 apply to this module) |
| Nav | [`../NAV.md`](../NAV.md) |

## 0. Reading order for agents
`AGENTS.md`, `docs/modules/hr/SPEC.md` sections 1 to 6, then this file, then your PROGRESS file. The shared SPEC wins over this file. Record any deviation in PROGRESS.

## 1. Purpose and non-goals
One mobile friendly area where a linked employee sees and does only their own HR items: payslips, leave requests and balance, attendance, documents, profile corrections request, expense claims.

Out of scope: Manager dashboards beyond approvals. Changing own pay or position.

## 2. Feature gate and navigation
- Product module key: `hr_self_service`. Each HR item is its own switchable product module (see `../SPEC.md` section 4). `hr_core` is the required base: every other HR module `dependsOn` it. `hr` itself is only the sidebar group and the docs folder, with no business logic.
- Disable rule class: `none`. Enable and disable follow FEATURES-SPEC section 6 by analogy (drafts block disabling, no data deleted, posted records never touched).
- `canDisable(orgId)` returns blockers as data: unresolved drafts and pending approvals of this module, product modules that depend on it and are on, and any record that would be orphaned. Re-enabling restores the exact prior state and the stored role grants.
- While off: routes refuse writes with the stable module-off code, the sidebar items disappear, stored data and role grants stay.
- Sidebar items, route prefixes, permission keys and labels for this module are listed in [`../NAV.md`](../NAV.md). Phase 0 checks the real registry format first.

## 3. Data
Every tenant table has a non-null `org_id`, money is bigint minor units, ids are uuid, tables follow the repo's schema conventions and migrations are append-only. Table list (columns are a starting point, Phase 0 finalizes them against the repo):
- No new business tables. A thin /me route group calls the owning services with the employee id derived from the signed in member, never from a client parameter.
- hr_profile_change_requests: employee_id, field, proposed value, status, decided_by (for fields employees may request but not edit).

## 4. Business rules
- R1 The employee id comes only from the authenticated member link. There is no route that accepts another employee id under /me.
- R2 Each section appears only when its owning feature is enabled and entitled. Others show nothing, not an error.
- R3 Sensitive own data (salary, payslips) uses the own-record permission, not read_sensitive.
- R4 Responses never include other employees' data, including in error messages.

## 5. API and permissions
- Routes are org scoped under `/organizations/{orgId}/hr/...`, one endpoint per file, services return `Result`, errors are UPPER_SNAKE codes in `@avuny/contracts`, all copy in en and ar locale files.
- Permissions added to the registry (product module `hr_self_service`): hr_self: read, request_change (own record only). Granted to all active employee members by default..
- Scope (own, direct reports, all) is applied in the service, see module 13.

## 6. Integration with the main app
- Roles and permissions: registry entries and the shared scope rules (module 13).
- Audit: an activity-log event for every state change, no sensitive values in metadata.
- Party and accounting: only through their services. Accounting posts only where this file says so.
- Attachments: through the attachments module when it exists (`docs/modules/attachments/SPEC.md`, owner decisions pending). Until then document panels stay hidden and no bytes are stored in HR tables.
- Import and export: through the import-export platform, with an explicit export permission.

## 7. UI
Mobile first home with cards per enabled feature, payslip list and view, leave request, clock in and out, profile.
Every screen: en and ar, RTL, keyboard operable, dark and light, empty, loading and error states, screenshots inspected before the work is called done.

## 8. Acceptance criteria
- AC1 No /me route accepts another employee id and tests probe id guessing.
- AC2 Sections vanish when the owning feature is off.
- AC3 A member without an employee link gets a clear empty state.
- AC4 Profile change requests need HR approval.
Each criterion maps to a named test in this module's TEST-PLAN.

## 9. Open decisions (D-HR-20 APPROVED 2026-12-01; see DECISIONS.md)
- D-HR-20 Are contractors or non-members without logins ever linked? Recommendation: members only in v1. APPROVED 2026-12-01 in DECISIONS.md (this SPEC §9 was stale).

## 10. Files the owning bot creates at kickoff
Copy `docs/templates/MODULE-PROGRESS.md` and `docs/templates/TEST-PLAN.md` into this folder as `PROGRESS.md` and `TEST-PLAN.md`, and write `IMPLEMENTATION-PLAN.md` with task ids, done-when and gates. The kickoff prompt is `docs/modules/hr/kickoff/12-self-service.md`.
