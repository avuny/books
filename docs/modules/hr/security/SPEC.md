# HR 13 HR roles, sensitive data and audit

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Implemented** in #464 (D-HR-21/D-HR-22 approved 2026-12-01, see `DECISIONS.md` in the hr folder; as-built shape D-SEC-1 to D-SEC-11 in `PROGRESS.md`) |
| Owner | Avuny-Bot-007 |
| Phase | Phase 1 Core people |
| Product module | `hr_core` |
| Depends on | core roles and permissions, activity log. |
| Parent | [`../README.md`](../README.md), [`../SPEC.md`](../SPEC.md) (shared rules H1 to H14 apply to this module) |
| Nav | [`../NAV.md`](../NAV.md) |

## 0. Reading order for agents
`AGENTS.md`, `docs/modules/hr/SPEC.md` sections 1 to 6, then this file, then your PROGRESS file. The shared SPEC wins over this file. Record any deviation in PROGRESS.

## 1. Purpose and non-goals
The security rules every HR module follows: resource and action catalog, built-in HR roles, sensitive field policy, own and direct-report scoping, and a complete audit trail.

Out of scope: A separate identity system. A parallel permissions mechanism.

## 2. Feature gate and navigation
- Product module key: `hr_core`. Each HR item is its own switchable product module (see `../SPEC.md` section 4). `hr_core` is the required base: every other HR module `dependsOn` it. `hr` itself is only the sidebar group and the docs folder, with no business logic.
- Disable rule class: `none`. Enable and disable follow FEATURES-SPEC section 6 by analogy (drafts block disabling, no data deleted, posted records never touched).
- `canDisable(orgId)` returns blockers as data: unresolved drafts and pending approvals of this module, product modules that depend on it and are on, and any record that would be orphaned. Re-enabling restores the exact prior state and the stored role grants.
- While off: routes refuse writes with the stable module-off code, the sidebar items disappear, stored data and role grants stay.
- Sidebar items, route prefixes, permission keys and labels for this module are listed in [`../NAV.md`](../NAV.md). Phase 0 checks the real registry format first.

## 3. Data
Every tenant table has a non-null `org_id`, money is bigint minor units, ids are uuid, tables follow the repo's schema conventions and migrations are append-only. Table list (columns are a starting point, Phase 0 finalizes them against the repo):
- No tables beyond additions to the platform permission catalog and activity-log action names. As built in #464 there is no `hr_sensitive_access_log` table: the D-HR-21 sensitive-read log is an always-on activity-log event (`<resource>.sensitive_read`, one entry per unmasked disclosure, metadata exactly `{ grant, surface }`, fail-closed so a failed entry masks the response). See `PROGRESS.md` D-SEC-1 to D-SEC-5.

## 4. Business rules
- R1 Every HR resource is registered in the platform registry with product module hr, so the role editor and the module gate work like other modules.
- R2 The module gate runs before the permission check. Disabled module keeps stored role permissions inert, never deleted.
- R3 Scope levels: own (via member link), direct reports (manager chain), all. Services apply the scope, routes only check the permission.
- R4 Sensitive fields: national id, birth date, bank account, compensation, payslips, offers, review text. They are excluded from list responses by default, masked unless read_sensitive, and never logged.
- R5 Every create, update, delete and state change writes an activity-log event with actor, resource id and non-sensitive metadata.
- R6 Exports of HR data pass through the import-export platform and need an explicit export permission per resource.
- R7 Built-in roles (D-HR-22, approved 2026-12-01, seeded in #464): HR Admin (all), HR Officer (all except payroll approve and sensitive), Payroll Officer, Manager (direct reports), Employee (own). See `PROGRESS.md` D-SEC-9 for the exact statement sets.

## 5. API and permissions
- Routes are org scoped under `/organizations/{orgId}/hr/...`, one endpoint per file, services return `Result`, errors are UPPER_SNAKE codes in `@avuny/contracts`, all copy in en and ar locale files.
- Permissions added to the registry (product module `hr`): Adds the HR resources listed in each module spec. Adds hr_self. Default grants are listed in this module and need approval..
- Scope (own, direct reports, all) is applied in the service, see module 13.

## 6. Integration with the main app
- Roles and permissions: registry entries and the shared scope rules (module 13).
- Audit: an activity-log event for every state change, no sensitive values in metadata.
- Party and accounting: only through their services. Accounting posts only where this file says so.
- Attachments: through the attachments module when it exists (`docs/modules/attachments/SPEC.md`, owner decisions pending). Until then document panels stay hidden and no bytes are stored in HR tables.
- Import and export: through the import-export platform, with an explicit export permission.

## 7. UI
Role editor groups HR resources under an HR section. Masked fields show a lock icon and a reason tooltip.
Every screen: en and ar, RTL, keyboard operable, dark and light, empty, loading and error states, screenshots inspected before the work is called done.

## 8. Acceptance criteria
- AC1 A role without read_sensitive never receives a sensitive field, tested per resource.
- AC2 Scope tests: own, direct reports, all for each scoped resource.
- AC3 Disabling the hr module keeps role grants and re-enabling restores them.
- AC4 Audit rows exist for every state change and contain no sensitive values.
Each criterion maps to a named test in this module's TEST-PLAN.

## 9. Decisions
- D-HR-21 Sensitive read access log: APPROVED 2026-12-01 and implemented in #464 as an always-on activity-log event per unmasked disclosure (D-SEC-1 to D-SEC-5 in `PROGRESS.md`). Compensation/payslip paths adopt it when payroll (#469) is built.
- D-HR-22 Default grants for the five roles: APPROVED 2026-12-01 and implemented in #464 — the `hr_scope` grantable actions, the shared scope resolver and the five seeded system roles (D-SEC-6 to D-SEC-9 in `PROGRESS.md`).

## 10. Files the owning bot creates at kickoff
Copy `docs/templates/MODULE-PROGRESS.md` and `docs/templates/TEST-PLAN.md` into this folder as `PROGRESS.md` and `TEST-PLAN.md`, and write `IMPLEMENTATION-PLAN.md` with task ids, done-when and gates. The kickoff prompt is `docs/modules/hr/kickoff/13-hr-security.md`.
