# HR 14 HR reports and dashboard widgets

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Proposed**, nothing here is approved until Khaled records decisions (see `DECISIONS.md` in the hr folder) |
| Owner | unassigned (Khaled decides which bot) |
| Phase | Phase 3 Talent and reporting |
| Product module | `hr_reports` |
| Depends on | employee (hard), other modules per report (soft). Dashboard module for widgets. |
| Parent | [`../README.md`](../README.md), [`../SPEC.md`](../SPEC.md) (shared rules H1 to H14 apply to this module) |
| Nav | [`../NAV.md`](../NAV.md) |

## 0. Reading order for agents
`AGENTS.md`, `docs/modules/hr/SPEC.md` sections 1 to 6, then this file, then your PROGRESS file. The shared SPEC wins over this file. Record any deviation in PROGRESS.

## 1. Purpose and non-goals
Headcount and movement, turnover, absence and lateness, leave liability, payroll cost by department and period, expiring certificates, and a gap report for mandatory training.

Out of scope: Free-form report builder. Predictive analytics.

## 2. Feature gate and navigation
- Product module key: `hr_reports`. Each HR item is its own switchable product module (see `../SPEC.md` section 4). `hr_core` is the required base: every other HR module `dependsOn` it. `hr` itself is only the sidebar group and the docs folder, with no business logic.
- Disable rule class: `none`. Enable and disable follow FEATURES-SPEC section 6 by analogy (drafts block disabling, no data deleted, posted records never touched).
- `canDisable(orgId)` returns blockers as data: unresolved drafts and pending approvals of this module, product modules that depend on it and are on, and any record that would be orphaned. Re-enabling restores the exact prior state and the stored role grants.
- While off: routes refuse writes with the stable module-off code, the sidebar items disappear, stored data and role grants stay.
- Sidebar items, route prefixes, permission keys and labels for this module are listed in [`../NAV.md`](../NAV.md). Phase 0 checks the real registry format first.

## 3. Data
Every tenant table has a non-null `org_id`, money is bigint minor units, ids are uuid, tables follow the repo's schema conventions and migrations are append-only. Table list (columns are a starting point, Phase 0 finalizes them against the repo):
- No source tables. Reports read through each owning module's read service, never other modules' tables.
- Optional hr_report_snapshots for month-end headcount so history does not depend on today's data.

## 4. Business rules
- R1 Each report declares the permission it needs and the sensitive fields it uses. Cost reports need read_sensitive on payroll.
- R2 Money is shown per currency, never converted.
- R3 Reports respect scope (own, direct reports, all).
- R4 Dashboard widgets register through the dashboard widget registry, honor the feature gate, and show a real zero, a failure, and loading as different states (the dashboard rule).
- R5 Large reports are bounded by period and paginated, so one request stays inside Worker limits.

## 5. API and permissions
- Routes are org scoped under `/organizations/{orgId}/hr/...`, one endpoint per file, services return `Result`, errors are UPPER_SNAKE codes in `@avuny/contracts`, all copy in en and ar locale files.
- Permissions added to the registry (product module `hr`): hr_report: read per report key (headcount, turnover, absence, payroll_cost, leave_liability, certificates).
- Scope (own, direct reports, all) is applied in the service, see module 13.

## 6. Integration with the main app
- Roles and permissions: registry entries and the shared scope rules (module 13).
- Audit: an activity-log event for every state change, no sensitive values in metadata.
- Party and accounting: only through their services. Accounting posts only where this file says so.
- Attachments: through the attachments module when it exists (`docs/modules/attachments/SPEC.md`, owner decisions pending). Until then document panels stay hidden and no bytes are stored in HR tables.
- Import and export: through the import-export platform, with an explicit export permission.

## 7. UI
Reports hub, filters by period, department and branch, table with chart toggle, export through the export platform.
Every screen: en and ar, RTL, keyboard operable, dark and light, empty, loading and error states, screenshots inspected before the work is called done.

## 8. Acceptance criteria
- AC1 Headcount at a past month end matches the snapshot.
- AC2 A caller without read_sensitive:payroll cannot open payroll cost.
- AC3 Widgets distinguish loading, failure and real zero.
- AC4 Reports never read another module's tables directly (review check).
Each criterion maps to a named test in this module's TEST-PLAN.

## 9. Open decisions (all OPEN until Khaled records them)
- D-HR-23 Which reports ship first? Recommendation: headcount, absence, leave liability.

## 10. Files the owning bot creates at kickoff
Copy `docs/templates/MODULE-PROGRESS.md` and `docs/templates/TEST-PLAN.md` into this folder as `PROGRESS.md` and `TEST-PLAN.md`, and write `IMPLEMENTATION-PLAN.md` with task ids, done-when and gates. The kickoff prompt is `docs/modules/hr/kickoff/14-hr-reports.md`.
