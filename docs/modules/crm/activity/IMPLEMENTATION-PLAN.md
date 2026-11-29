# Implementation plan — CRM Activities & follow-ups (split)

> Source spec: [`SPEC.md`](./SPEC.md) v0.1 · 2026-11-29 · Status: Proposed (split draft)
> Canonical spec: [`../crm/SPEC.md`](../crm/SPEC.md) v0.1 (canonical — **the spec wins
> over this plan; log any deviation in [`PROGRESS.md`](./PROGRESS.md)**).
> Shared rules: [`../README.md`](../README.md) (global R1–R15, AC1–AC14, D-CRM-1..D-CRM-11).
> Canonical plan: [`../crm/IMPLEMENTATION-PLAN.md`](../crm/IMPLEMENTATION-PLAN.md) §7
> (Phase P3 — Activities and follow-ups; this split is the activity subset of P0–P5).
> Progress and resume point: [`PROGRESS.md`](./PROGRESS.md). Tests: [`TEST-PLAN.md`](./TEST-PLAN.md).
> Status: proposed · Owner: Avuny-Bot-005 · Date: 29 Nov 2026

## 1. What the activity slice is — and is not

The activity slice owns one table (`crm_activities`), one permission resource
(`crm_activity`), eight endpoints, and two UI surfaces (timeline + follow-ups
view). It owns the pre-sale record of what was said and what happens next. It
does **not** own Leads, Opportunities, pipeline stages, conversion, or the Sales
handoff — those live in their own splits, and activity code MUST NOT write to
their tables. It does **not** own a scheduler: reminders go through the platform
jobs contract (A6) only.

Resources in scope:

| Resource | Owns | Must not own |
|---|---|---|
| `crm_activity` | Call / email / meeting / note / task, due date, outcome, follow-up chain, assignee | Lead/Opportunity status or stage — completing a TASK never moves the pipeline (ACT-R3) |
| Follow-up queue | Overdue / due-today / due-this-week read query over OPEN TASKs | Calendar invites, email sending — notify via platform notification infrastructure |

Out of scope for this plan: a separate task/follow-up module (D-CRM-3), team
assignment (D-CRM-6), tags/segmentation (D-CRM-9), marketing campaigns, lead
scoring, telephony/email-provider integrations, customer portal.

## 2. How an agent executes this plan

1. Read root `AGENTS.md`, `.agents/workflows/new-module.md`, then SPEC sections 1 to 3.
   Do the new-module phases **in order** (Phase 0 Clarify → 1 Contracts → 2 Backend core →
   3 RBAC → 4 API routes → 4b Route integration tests → 5 Web feature → 6 UI strings →
   7 Routes → 8 Verify); each phase ends with a gate. A phase ends only when its gate
   is fully ticked with evidence.
2. Phase 0 first: answer every "Repository checks before implementation" item in SPEC §13
   by reading the code, and record results in the PROGRESS decision log. Do not infer
   from table names. Resolve the split decisions ACT-D1..ACT-D4 (SPEC §14.2) — they
   block Phase 1 — and confirm the D-CRM-3/6/9 interims.
3. Then phases P0–P5 in order, activity subset only (see §4–§8). P2 and P4 are
   dependency checkpoints, not build phases: do not write activity code in them.
   Within a build phase, do the new-module sub-phases in order for the activity
   resource (contracts → db → service → RBAC → routes → route tests → web →
   strings → routes → verify); do not start web work before the route gate is green.
4. Every task: contracts first (`packages/contracts`), then db migration (append-only),
   server, `pnpm codegen` and `pnpm api:generate`, then web. Copy in locales (en, ar).
   Follow `.agents/rules/*` and the canonical module pattern in
   `apps/server/src/api/modules/party` (routes, deps, error maps).
5. Tests follow `docs/TESTING-PLAN.md` section 4. `TEST-PLAN.md` in this folder maps
   ACT-AC1..ACT-AC5 and ACT-R1..ACT-R10 to tests.
6. **Commit per task** (`docs/GIT.md`, Conventional Commits, e.g.
   `feat(crm): add activity contracts`, `feat(crm): add activity service`).
   Push to a **feature branch off `dev`** (e.g. `bot-005/crm-activities-p1`).
   **Never merge to `main`. No self-merge** (see `docs/no-self-merge`, PR #190):
   open a PR to `dev` and wait for review.
7. Add a `CHANGELOG.md` entry under `Unreleased` for every user-visible change.
8. Money: not applicable to this slice (activities carry no money). Every tenant row
   carries non-null `organization_id`; every route is org-scoped
   (`/organizations/{orgId}/...`); services return `Result` (`ok` / `fail`); errors
   are `UPPER_SNAKE` codes in `@avuny/contracts`.

## 3. Open decisions — Phase 0 blockers

These are **blockers for Phase 1**. Do not start P1 with any of them `open`.

| ID | Decision | Recommendation (record the final choice in PROGRESS.md) |
|---|---|---|
| D-CRM-3 | Follow-ups: `crm_activities` of type `TASK`, or a separate task / follow-up module? | Follow-ups are `TASK` activities (SPEC §3.5). Confirm at ACT-G0 that no separate task module is required for v1. |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? | Single `assignee_id` per activity (ACT-R8); default assignee is the parent record's owner. Team assignment is out of v1. |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? | Deferred to Party. No tags / segmentation fields on activities in v1. |
| ACT-D1 | Activity status: derived from `completed_at` / `cancelled_at`, or a stored status column? | Derived (§3.1); non-TASK activities are created `COMPLETED`; a future interaction is a TASK. |
| ACT-D2 | Activity endpoints: canonical 3 (list / create / complete) or the standard resource set? | Standard set: list, options, create, get, PATCH, soft-delete, complete, cancel (SPEC §6.4). |
| ACT-D3 | Complete/cancel permission: dedicated `complete:crm_activity`, or canonical `update:crm_activity`? | Dedicated `complete:crm_activity`; fallback to `update:crm_activity` if rejected. |
| ACT-D4 | Follow-up on complete: MAY `complete` create the next TASK in the same call? | Yes, optional `follow_up` payload on `complete`; exactly one follow-up, same transaction. |

**Gate ACT-G0:** all P0 tasks done, D-CRM-3/6/9 interims confirmed, ACT-D1..ACT-D4
`decided` (or explicitly deferred with a named owner and a date), no `open`
decision blocking Phase 1.

## 4. Phase 0 — Discovery and decisions

Dependencies: none (first phase). Files to touch: this folder's `SPEC.md`,
`PROGRESS.md`, `TEST-PLAN.md`.

| ID | Task | Done when | Status |
|---|---|---|---|
| ACT-P0-01 | Complete the SPEC §13 repository checks that touch activities: route prefix/org segment, permission-enum mechanism (incl. the new `complete` action), `MODULES` registry shape, `crm` registration path, audit/activity-log mechanism, platform jobs A6 contract, existing `activity` names in code and locales | Each item answered in the PROGRESS decision log with file references; no answer inferred from a table name | [ ] |
| ACT-P0-02 | Resolve D-CRM-3, D-CRM-6, D-CRM-9 interims and ACT-D1..ACT-D4 (§3) and record them in PROGRESS.md | All seven `decided` with rationale and file references, or deferred with owner + date | [ ] |
| ACT-P0-03 | Confirm the activity slice against canonical SPEC §§3.5/5/6 and PLAN §7; record any conflict with the canonical spec as a deviation (SPEC wins) | Conflict list in PROGRESS.md (empty, or each item dispositioned) | [ ] |
| ACT-P0-04 | Copy the TEST-PLAN template and map SPEC acceptance criteria ACT-AC1..ACT-AC5 | `TEST-PLAN.md` has one row per ACT-AC (see §9) | [ ] |

**Gate ACT-G0 (→ G0):** ACT-P0-01..ACT-P0-04 done; decisions in §3 decided;
SPEC §§1–3 read by the implementing agent and signed off in PROGRESS.md.

## 5. Phase P1 — Contracts, registry, and database

Dependencies: ACT-G0. New-module mapping: Phase 1 Contracts → 2 Backend core →
3 RBAC, for the `crm_activity` resource. Files to touch:

- `packages/contracts/src/crm/` — `activity/constants.ts` (`ActivityType`,
  `ActivityStatus`), `activity/errors.ts`, `activity/schemas.ts`
  (`CreateActivitySchema`, `UpdateActivitySchema`, `CompleteActivitySchema`,
  `CancelActivitySchema`, `ActivityDtoSchema`), `activity/index.ts`,
  `locales/en.json` + `locales/ar.json` (errors/labels/msgs, `crm` namespace)
- `packages/contracts/src/modules/registry.ts` — resource `crm_activity`
  (`productModule: "crm"`, actions `list/create/read/update/delete/complete`)
- `packages/db/src/schema/crm/` — `crm_activities` table (Drizzle) + append-only
  migration (activity part of the shared P1 migration with `crm_leads` /
  `crm_opportunities`); rebuild the db barrel; `organization_id` non-null,
  indexed, first in tenant indexes
- `apps/server/src/api/modules/crm/` — `activity.types.ts` (repository + ports),
  `activity.repository.ts`, `activity.mapper.ts`, `activity.errors.ts`
  (`as const satisfies Record<Code, ErrorMeta>`), `activity.error-map.ts`,
  `activity.permissions.ts`

| ID | Task | Done when | Status |
|---|---|---|---|
| ACT-P1-01 | Contracts: activity constants, error codes (`CRM_ACTIVITY_NOT_FOUND`, `CRM_ACTIVITY_PARENT_REQUIRED`, `CRM_ACTIVITY_DUE_REQUIRED`, `CRM_INVALID_TRANSITION`, …), Zod schemas, locales en/ar | Contracts build; locale parity script passes with `--errors` | [ ] |
| ACT-P1-02 | Registry: resource `crm_activity` in `packages/contracts/src/modules/registry.ts`; `productModule: "crm"`; `complete` action registered (or the ACT-D3 fallback recorded) | `getCatalog([…, "crm"])` returns `crm_activity` permissions; `validate:modules` passes | [ ] |
| ACT-P1-03 | DB: `crm_activities` table + migration (fields per SPEC §5: parent XOR CHECK, type enum, `due_at` required for TASK, `completed_at` / `cancelled_at` mutually exclusive, `outcome`, `assignee_id`, `follow_up_activity_id` self-ref, `created_by`, `organization_id`, timestamps, soft delete) | Migration applies cleanly; tenant-scoped indexes present; CHECKs enforced by the DB, not only the service | [ ] |

**Gate ACT-G1 (→ G1):** contracts + migration + registry green; `validate:modules`
(if present) passes.

## 6. Phase P2 — Dependency checkpoint: parent resources

Dependencies: ACT-G1. **No activity build tasks in P2.** The Lead and Opportunity
splits own P2; this slice only records what activity parent validation will call.

| ID | Task | Done when | Status |
|---|---|---|---|
| ACT-P2-01 | Confirm the Lead/Opportunity `get` endpoints (or service methods) that `createActivity` will call for parent existence + same-org checks (ACT-R2), and record their signatures | Signatures recorded in PROGRESS.md; no activity code written in P2 | [ ] |

**Gate ACT-G2 (→ G2):** parent `get` surface confirmed; activity work resumes in P3.

## 7. Phase P3 — Server and web: Activities and follow-ups

Dependencies: ACT-G2, D-CRM-3 decided. Same new-module order as P1, for
`crm_activity`. Files to touch: as P1 plus
`packages/contracts/src/crm/activity/` (schemas — already in P1),
`apps/server/src/api/modules/crm/activity.service.ts` (returns `Result`;
permission → validation → rules → write → audit event), `deps.ts` (lazy
singleton + `Proxy`), `testing.ts` (in-memory repository and fakes),
`activity.service.spec.ts`; routes (`_shared.ts`, one route file per endpoint,
`hono-routes/index.ts`, mount in app router);
`apps/web/src/features/activity-module/` — types → `activity-api.ts` (+ test) →
lib → components (timeline, follow-up list, forms) → barrels; routes
`routes/organization/$orgId/crm/follow-ups.tsx` (+ timeline embedded in the lead /
opportunity detail routes owned by their splits); nav entry; web strings en + ar.

| ID | Task | Done when | Status |
|---|---|---|---|
| ACT-P3-01 | Contracts (activity slice): finalize `CreateActivitySchema`, `CompleteActivitySchema` (incl. optional `follow_up`), `CancelActivitySchema`, `ActivityDtoSchema`, locales en/ar | Contracts build; locale parity passes | [ ] |
| ACT-P3-02 | Service: activity CRUD + `completeTask` (records outcome, optionally creates the follow-up activity in the same transaction, sets `follow_up_activity_id`) + `cancelActivity` + overdue / due-today / due-this-week queries + unit tests | Unit tests green for forbidden / not-found / complete-twice / cancel-twice / happy path; ACT-R2/R3/R4/R7/R9 verified — follow-up is exactly one TASK in the same org with the same parent | [ ] |
| ACT-P3-03 | RBAC + routes: resource `crm_activity`; routes list/get/create/update/delete + `POST …/complete` + `POST …/cancel`; regenerate client | OpenAPI `operationId`s present; typecheck green | [ ] |
| ACT-P3-04 | Route integration tests: activity on lead and on opportunity, follow-up creation, completing twice, cancelling twice, tenant isolation, 401/403/422 | `test:int` green; every route and `ErrorCode` covered | [ ] |
| ACT-P3-05 | Web: activity timeline on lead/opportunity details, follow-up list (overdue / today / upcoming), create/complete/cancel flows | Timeline and follow-up list work against the real API; completing a TASK in place does not navigate away or change parent status | [ ] |
| ACT-P3-06 | UI strings + routes + verify: en/ar strings, routes, nav entry, RTL check, CHANGELOG + todo update | Parity script passes; Phase 8 verify green | [ ] |
| ACT-P3-07 | Follow-up queue + reminders wiring: queue query backing `/crm/follow-ups`; confirm the platform job (A6) reads it — or record reminders as deferred if A6 is unavailable | Queue returns overdue first; either the job wiring is verified or the deferral is recorded in PROGRESS.md | [ ] |

**Gate ACT-G3 (→ G3):** every lead/opportunity shows its activity timeline;
ACT-AC1 and ACT-AC2 green; completing an activity with a follow-up creates
exactly one follow-up (idempotent under retry — a retried `complete` on an
already-`COMPLETED` activity is rejected, so no second follow-up is created);
overdue activities are visible to the assignee and their manager only (via
`list:crm_activity` scoping — no separate visibility rule in v1).

## 8. Phase P4 — Dependency checkpoint: conversion and Sales integration

Dependencies: ACT-G3, D-CRM-2, D-CRM-5 decided (by the conversion split).
**No activity build tasks in P4.** This slice only regresses ACT-R3 against the
conversion/win flows owned by other splits.

| ID | Task | Done when | Status |
|---|---|---|---|
| ACT-P4-01 | Regression: conversion and win flows still create no activity-driven status change; completing a TASK on a converted Lead / won Opportunity leaves the parent unchanged; no Sales document is created by any activity action | Regression tests pass; no activity code written in P4 | [ ] |

**Gate ACT-G4 (→ G4):** ACT-R3 regression green.

## 9. Phase P5 — Hardening and acceptance

Dependencies: ACT-G4. Files to touch: this folder's `PROGRESS.md`,
`docs/features/REGISTRY.md`, `docs/FEATURE-TRACKING.md`,
`apps/web/e2e/specs/*crm*activity*`, `TEST-PLAN.md`.

| ID | Task | Done when | Status |
|---|---|---|---|
| ACT-P5-01 | Reporting (§10) + audit-trail visibility for complete/cancel | ACT-AC5 verified end to end | [ ] |
| ACT-P5-02 | Full verify (new-module Phase 8): `typecheck`, `lint`, `test` green; `pnpm --filter @avuny/books-server test:int` green (test DB up); e2e specs added/extended under `apps/web/e2e/specs` and run; manual pass (create/edit/delete/complete/cancel incl. blocking rules, search, tabs, pagination, empty state, forbidden user, Arabic/RTL) | All green with evidence in PROGRESS.md; `AGENTS.md` §6 definition of done fully ticked | [ ] |
| ACT-P5-03 | Acceptance: every SPEC ACT-AC (§11) has a passing named test; permission matrix, tenant-isolation, and concurrency suites include the activity routes | ACT-AC table in TEST-PLAN.md fully green | [ ] |
| ACT-P5-04 | Registry + docs + release notes: update `docs/features/REGISTRY.md`, PROGRESS.md, close audit findings this slice resolves; post-deploy smoke covers one activity write path; CHANGELOG `Unreleased` entry finalised; PR to `dev` (no self-merge, never to `main`) | PR open with gate evidence linked | [ ] |

**Gate ACT-G5 (→ G5):** activity slice status `done` in the registry; all gates
ACT-G0–ACT-G4 evidence linked in PROGRESS.md.

## 10. Acceptance criteria (map to TEST-PLAN.md)

SPEC §11 defines ACT-AC1..ACT-AC5 (canonical). The table below repeats them in
short form; TEST-PLAN.md maps each to tests.

| ID | Criterion (SPEC §11) |
|---|---|
| ACT-AC1 | Activity with zero or two parents rejected (`CRM_ACTIVITY_PARENT_REQUIRED`); TASK without `due_at` rejected (`CRM_ACTIVITY_DUE_REQUIRED`); non-TASK created `COMPLETED` (ACT-R2, ACT-R7). |
| ACT-AC2 | Completing a TASK does not change parent status/stage; complete/cancel on non-TASK or non-OPEN rejected; generic `PATCH` with status fields rejected; only `complete` / `cancel` change activity status (ACT-R3, ACT-R4). |
| ACT-AC3 | User from org A cannot read, list, update, delete, complete or cancel org B's activities; cross-org parent rejected (ACT-R1, ACT-R2). |
| ACT-AC4 | With CRM disabled, activity writes rejected (`CRM_MODULE_DISABLED`, 403), data retained, re-enabling restores exact prior state (ACT-R5). |
| ACT-AC5 | Every `complete` and `cancel` writes an audit entry with actor, organization, previous and new values; metadata ids and field names only (ACT-R6). |

## 11. Risks and non-goals

- **Pipeline coupling (ACT-R3):** the most expensive mistake. If completing a TASK
  ever moves a Lead or Opportunity, every follow-up becomes a pipeline action.
  Mitigation: ACT-P3-02 unit tests + ACT-P4-01 regression; no activity code
  imports lead/opportunity write services.
- **Second scheduler:** if activities grow their own reminder cron, overdue state
  can drift from the query. Mitigation: overdue is a read-time derivation only;
  reminders go through the platform jobs A6 contract (ACT-P3-07).
- **Status drift:** a stored status column can disagree with `completed_at` /
  `cancelled_at`. Mitigation: status is derived (ACT-D1); no status column exists.
- **Non-goals:** separate task module, team assignment, tags, campaigns, lead
  scoring, telephony/email providers, customer portal. If any is requested, write
  a new SPEC section and a new phase — do not bolt it onto P1–P3.

---

*Avuny-Bot-005 · 29 Nov 2026 · Branch off `dev`, PR to `dev`, never to `main`, no self-merge.*
