# HR 10 Performance management

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Proposed**, nothing here is approved until Khaled records decisions (see `DECISIONS.md` in the hr folder) |
| Owner | unassigned (Khaled decides which bot) |
| Phase | Phase 3 Talent and reporting |
| Product module | `hr_performance` |
| Depends on | employee, org-structure. |
| Parent | [`../README.md`](../README.md), [`../SPEC.md`](../SPEC.md) (shared rules H1 to H14 apply to this module) |
| Nav | [`../NAV.md`](../NAV.md) |

## 0. Reading order for agents
`AGENTS.md`, `docs/modules/hr/SPEC.md` sections 1 to 6, then this file, then your PROGRESS file. The shared SPEC wins over this file. Record any deviation in PROGRESS.

## 1. Purpose and non-goals
Goals and KPIs, review cycles, self and manager reviews, optional 360 feedback, calibration view, and review history.

Out of scope: Automatic pay changes from ratings. Rating scales are data.

## 2. Feature gate and navigation
- Product module key: `hr_performance`. Each HR item is its own switchable product module (see `../SPEC.md` section 4). `hr_core` is the required base: every other HR module `dependsOn` it. `hr` itself is only the sidebar group and the docs folder, with no business logic.
- Disable rule class: `none`. Enable and disable follow FEATURES-SPEC section 6 by analogy (drafts block disabling, no data deleted, posted records never touched).
- `canDisable(orgId)` returns blockers as data: unresolved drafts and pending approvals of this module, product modules that depend on it and are on, and any record that would be orphaned. Re-enabling restores the exact prior state and the stored role grants.
- While off: routes refuse writes with the stable module-off code, the sidebar items disappear, stored data and role grants stay.
- Sidebar items, route prefixes, permission keys and labels for this module are listed in [`../NAV.md`](../NAV.md). Phase 0 checks the real registry format first.

## 3. Data
Every tenant table has a non-null `org_id`, money is bigint minor units, ids are uuid, tables follow the repo's schema conventions and migrations are append-only. Table list (columns are a starting point, Phase 0 finalizes them against the repo):
- hr_goals: employee_id, title, target, weight_bps, due, progress, status
- hr_review_cycles: name, period, status (DRAFT, OPEN, CLOSED), template id
- hr_review_templates: sections, rating scale as data
- hr_reviews: cycle, employee, self and manager sections, status, final rating; hr_feedback_requests: 360 invitations with anonymity setting

## 4. Business rules
- R1 Weights of goals in one cycle sum to 10000 basis points before a review can close.
- R2 A closed cycle is read-only. Corrections are a new revision entry with reason.
- R3 360 feedback is shown aggregated when anonymous, with a minimum responder count that is a setting.
- R4 Review content is visible to the employee, the manager chain and HR only.

## 5. API and permissions
- Routes are org scoped under `/organizations/{orgId}/hr/...`, one endpoint per file, services return `Result`, errors are UPPER_SNAKE codes in `@avuny/contracts`, all copy in en and ar locale files.
- Permissions added to the registry (product module `hr`): hr_goal, hr_review_cycle, hr_review: list, create, read, update, delete; hr_review: read_all, close.
- Scope (own, direct reports, all) is applied in the service, see module 13.

## 6. Integration with the main app
- Roles and permissions: registry entries and the shared scope rules (module 13).
- Audit: an activity-log event for every state change, no sensitive values in metadata.
- Party and accounting: only through their services. Accounting posts only where this file says so.
- Attachments: through the attachments module when it exists (`docs/modules/attachments/SPEC.md`, owner decisions pending). Until then document panels stay hidden and no bytes are stored in HR tables.
- Import and export: through the import-export platform, with an explicit export permission.

## 7. UI
My goals, review form with side by side self and manager text, cycle admin, calibration grid.
Every screen: en and ar, RTL, keyboard operable, dark and light, empty, loading and error states, screenshots inspected before the work is called done.

## 8. Acceptance criteria
- AC1 Weights must total 10000 bps to close.
- AC2 Closed cycle refuses edits.
- AC3 Anonymous feedback below the minimum responder count is not shown.
- AC4 Visibility follows the manager chain.
Each criterion maps to a named test in this module's TEST-PLAN.

## 9. Open decisions (all OPEN until Khaled records them)
- D-HR-18 Pay review linkage stays out of v1. Confirm.

## 10. Files the owning bot creates at kickoff
Copy `docs/templates/MODULE-PROGRESS.md` and `docs/templates/TEST-PLAN.md` into this folder as `PROGRESS.md` and `TEST-PLAN.md`, and write `IMPLEMENTATION-PLAN.md` with task ids, done-when and gates. The kickoff prompt is `docs/modules/hr/kickoff/10-performance.md`.
