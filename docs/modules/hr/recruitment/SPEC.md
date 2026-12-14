# HR 08 Recruitment (applicant tracking)

| | |
|---|---|
| Version | 0.1 · 2026-12-01 |
| Status | **Proposed**, nothing here is approved until Khaled records decisions (see `DECISIONS.md` in the hr folder) |
| Owner | unassigned (Khaled decides which bot) |
| Phase | Phase 3 Talent and reporting |
| Product module | `hr_recruitment` |
| Depends on | employee, org-structure (positions), attachments (soft: CVs). |
| Parent | [`../README.md`](../README.md), [`../SPEC.md`](../SPEC.md) (shared rules H1 to H14 apply to this module) |
| Nav | [`../NAV.md`](../NAV.md) |

## 0. Reading order for agents
`AGENTS.md`, `docs/modules/hr/SPEC.md` sections 1 to 6, then this file, then your PROGRESS file. The shared SPEC wins over this file. Record any deviation in PROGRESS.

## 1. Purpose and non-goals
Job openings, applicants, a hiring pipeline, interviews and feedback, offers, and conversion of a hired applicant into a DRAFT employee.

Out of scope: Public career site and job board syndication in v1 (a later phase with its own security review). Email sequences.

## 2. Feature gate and navigation
- Product module key: `hr_recruitment`. Each HR item is its own switchable product module (see `../SPEC.md` section 4). `hr_core` is the required base: every other HR module `dependsOn` it. `hr` itself is only the sidebar group and the docs folder, with no business logic.
- Disable rule class: `new_documents`. Enable and disable follow FEATURES-SPEC section 6 by analogy (drafts block disabling, no data deleted, posted records never touched).
- `canDisable(orgId)` returns blockers as data: unresolved drafts and pending approvals of this module, product modules that depend on it and are on, and any record that would be orphaned. Re-enabling restores the exact prior state and the stored role grants.
- While off: routes refuse writes with the stable module-off code, the sidebar items disappear, stored data and role grants stay.
- Sidebar items, route prefixes, permission keys and labels for this module are listed in [`../NAV.md`](../NAV.md). Phase 0 checks the real registry format first.

## 3. Data
Every tenant table has a non-null `org_id`, money is bigint minor units, ids are uuid, tables follow the repo's schema conventions and migrations are append-only. Table list (columns are a starting point, Phase 0 finalizes them against the repo):
- hr_job_openings: position_id, status (DRAFT, OPEN, ON_HOLD, FILLED, CLOSED), headcount, description (en, ar)
- hr_applicants: contact snapshot, source, consent flag and date, status
- hr_applications: applicant_id, opening_id, stage (APPLIED, SCREENING, INTERVIEW, OFFER, HIRED, REJECTED), rejection reason
- hr_interviews and hr_interview_feedback: scheduled_at, interviewers, scores, notes (restricted to interviewers and HR)
- hr_offers: proposed terms (sensitive), status, expiry

## 4. Business rules
- R1 Candidate data is personal data. Retention period and deletion on request are data-driven settings.
- R2 Feedback is visible only to interviewers and HR roles.
- R3 Hire creates a DRAFT employee with a link to the application. It never creates an ACTIVE employee or compensation without HR confirmation.
- R4 Stages are fixed in v1 (same recommendation as CRM D-CRM-1). Configurable stages need a decision.
- R5 An applicant is never merged automatically with an existing employee or applicant.

## 5. API and permissions
- Routes are org scoped under `/organizations/{orgId}/hr/...`, one endpoint per file, services return `Result`, errors are UPPER_SNAKE codes in `@avuny/contracts`, all copy in en and ar locale files.
- Permissions added to the registry (product module `hr`): hr_job_opening, hr_applicant, hr_application, hr_interview, hr_offer: list, create, read, update, delete; hr_offer: approve.
- Scope (own, direct reports, all) is applied in the service, see module 13.

## 6. Integration with the main app
- Roles and permissions: registry entries and the shared scope rules (module 13).
- Audit: an activity-log event for every state change, no sensitive values in metadata.
- Party and accounting: only through their services. Accounting posts only where this file says so.
- Attachments: through the attachments module when it exists (`docs/modules/attachments/SPEC.md`, owner decisions pending). Until then document panels stay hidden and no bytes are stored in HR tables.
- Import and export: through the import-export platform, with an explicit export permission.

## 7. UI
Openings list, pipeline board per opening with keyboard accessible moves, applicant profile, interview scheduler, offer form.
Every screen: en and ar, RTL, keyboard operable, dark and light, empty, loading and error states, screenshots inspected before the work is called done.

## 8. Acceptance criteria
- AC1 Applicant moves through stages with an audit row per move.
- AC2 Feedback is hidden from non-interviewers.
- AC3 Hire creates a DRAFT employee exactly once (idempotent).
- AC4 Retention setting removes personal fields after the period while keeping aggregate counts.
Each criterion maps to a named test in this module's TEST-PLAN.

## 9. Open decisions (all OPEN until Khaled records them)
- D-HR-16 Public career page in scope for v1? Recommendation: no.

## 10. Files the owning bot creates at kickoff
Copy `docs/templates/MODULE-PROGRESS.md` and `docs/templates/TEST-PLAN.md` into this folder as `PROGRESS.md` and `TEST-PLAN.md`, and write `IMPLEMENTATION-PLAN.md` with task ids, done-when and gates. The kickoff prompt is `docs/modules/hr/kickoff/08-recruitment.md`.
