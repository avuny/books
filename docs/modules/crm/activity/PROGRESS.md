# PROGRESS — CRM Activities & follow-ups (split)

> **Status 2026-12-05:** Activity (#238): shipped to `dev` via #342 (P4+P5); the stacked P1-P3 PRs #332, #336, #339 were closed unmerged and their code is on `dev`. The table below was not re-ticked; see `apps/server/src/api/modules/activity/activity.todo.md`.

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 · 2026-11-29 · Status: Proposed (split draft) |
| Issue | [#238](https://github.com/avuny/books/issues/238) — implementation tracker |
| Plan | [`IMPLEMENTATION-PLAN.md`](./IMPLEMENTATION-PLAN.md) · 2026-11-29 · Status: Proposed |
| Test plan | [`TEST-PLAN.md`](./TEST-PLAN.md) · reconciled to SPEC v0.1 (ACT-AC1..ACT-AC5, ACT-R1..ACT-R10) 2026-11-29 |
| Canonical spec | [`../crm/SPEC.md`](../crm/SPEC.md) v0.1 · 2026-11-29 · Status: Proposed |
| Shared rules | [`../README.md`](../README.md) (global R1–R15, AC1–AC14, D-CRM-1..D-CRM-11) |
| Last updated | 2026-11-29 |
| Current phase | **Phase 0 — Discovery and decisions** |
| Tasks done | 0 / 20 |
| Gates passed | 0 / 6 |

> Docs-only so far. No code has been written for activities. The spec is proposed, not
> approved, and this file is a tracker for the work in `docs/modules/crm/activity/`
> (local draft path: `~/workspace/books-bot-005/crm-split/activity/`).
> It is drafted by Avuny-Bot-005 as a local draft; it is not yet a GitHub
> branch, file, or PR.
>
> Task structure: the activity subset of P0–P5 (ACT-P0-01..04, ACT-P1-01..03,
> ACT-P2-01, ACT-P3-01..07, ACT-P4-01, ACT-P5-01..04 = 20 tasks, gates
> ACT-G0–ACT-G5 mapping to global G0–G5). P2 and P4 are dependency
> checkpoints with one task each — no activity code is written in them.
> Where the plan and the canonical spec disagree, the canonical spec wins — see
> Deviations.

## How to use this file

**Resume protocol (every session).** 1) Read the `AGENTS.md` files, SPEC.md §0–§3
and the SPEC section of the current phase. 2) Read this file top to bottom.
3) Continue at **Next action**.

**While working**

- Tick a task only when its *done when* is true **and** evidence is recorded
  (command + result, or file list) in the Verification log.
- After every task update *Tasks done*, *Gates passed*, *Last updated*, the
  Status board and **Next action**.
- A phase is complete only when its gate (ACT-G#) is fully ticked. Do not start
  the next phase before.
- Record every decision, deviation and blocker below. Never silently change
  SPEC.md; propose changes under *Deviations*.
- Never tick a test group as written or passing without running it.
- Activities never change a parent Lead's status or Opportunity's stage
  (ACT-R3). Do not create a separate task / follow-up module or table
  (D-CRM-3). Do not add a scheduler for reminders — platform jobs A6 only
  (SPEC §3.6).

Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action

> **ACT-P0-01 … ACT-P0-04** — Complete the SPEC §13 repository checks that touch
> activities, resolve **D-CRM-3, D-CRM-6, D-CRM-9** interims and split decisions
> **ACT-D1 … ACT-D4** (SPEC §14, all OPEN), map the acceptance criteria into
> TEST-PLAN.md, and confirm the activity slice against the canonical spec.
> Do not start Phase 1 until ACT-G0 is ticked.

## Status board

| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 0 | Discovery and decisions | 0 / 4 | ACT-G0 | not started |
| 1 | Contracts, registry, and database | 0 / 3 | ACT-G1 | not started |
| 2 | Dependency: parent resources | 0 / 1 | ACT-G2 | not started |
| 3 | Server and web: Activities and follow-ups | 0 / 7 | ACT-G3 | not started |
| 4 | Dependency: conversion and Sales integration | 0 / 1 | ACT-G4 | not started |
| 5 | Hardening and acceptance | 0 / 4 | ACT-G5 | not started |
| **Total** | | **0 / 20** | | |

---

## Tasks

### Phase 0 — Discovery and decisions · SPEC §12 (P0), PLAN §4

| ID | Task | Done when | Status |
|---|---|---|---|
| ACT-P0-01 | Complete the SPEC §13 repository checks that touch activities: route prefix/org segment, permission-enum mechanism (incl. the new `complete` action), `MODULES` registry shape, `crm` registration path, audit/activity-log mechanism, platform jobs A6 contract, existing `activity` names in code and locales | Each item answered in the PROGRESS decision log with file references; no answer inferred from a table name | [ ] |
| ACT-P0-02 | Resolve D-CRM-3, D-CRM-6, D-CRM-9 interims and ACT-D1..ACT-D4 (PLAN §3) and record them in PROGRESS.md | All seven `decided` with rationale and file references, or deferred with owner + date | [ ] |
| ACT-P0-03 | Confirm the activity slice against canonical SPEC §§3.5/5/6 and PLAN §7; record any conflict with the canonical spec as a deviation (SPEC wins) | Conflict list in PROGRESS.md (empty, or each item dispositioned) | [ ] |
| ACT-P0-04 | Copy the TEST-PLAN template and map SPEC acceptance criteria ACT-AC1..ACT-AC5 | `TEST-PLAN.md` has one row per ACT-AC (see PLAN §10) | [ ] |

**Gate ACT-G0:** ACT-P0-01..ACT-P0-04 done; decisions in PLAN §3 decided; SPEC §§1–3 read by the implementing agent and signed off in PROGRESS.md.

### Phase 1 — Contracts, registry, and database · PLAN §5

| ID | Task | Done when | Status |
|---|---|---|---|
| ACT-P1-01 | Contracts: activity constants, error codes (`CRM_ACTIVITY_NOT_FOUND`, `CRM_ACTIVITY_PARENT_REQUIRED`, `CRM_ACTIVITY_DUE_REQUIRED`, `CRM_INVALID_TRANSITION`, …), Zod schemas, locales en/ar | Contracts build; locale parity script passes with `--errors` | [ ] |
| ACT-P1-02 | Registry: resource `crm_activity` in `packages/contracts/src/modules/registry.ts`; `productModule: "crm"`; `complete` action registered (or the ACT-D3 fallback recorded) | `getCatalog([…, "crm"])` returns `crm_activity` permissions; `validate:modules` passes | [ ] |
| ACT-P1-03 | DB: `crm_activities` table + migration (fields per SPEC §5: parent XOR CHECK, type enum, `due_at` required for TASK, `completed_at` / `cancelled_at` mutually exclusive, `outcome`, `assignee_id`, `follow_up_activity_id` self-ref, `created_by`, `organization_id`, timestamps, soft delete) | Migration applies cleanly; tenant-scoped indexes present; CHECKs enforced by the DB, not only the service | [ ] |

**Gate ACT-G1:** contracts + migration + registry green; `validate:modules` (if present) passes.

### Phase 2 — Dependency: parent resources · PLAN §6

| ID | Task | Done when | Status |
|---|---|---|---|
| ACT-P2-01 | Confirm the Lead/Opportunity `get` endpoints (or service methods) that `createActivity` will call for parent existence + same-org checks (ACT-R2), and record their signatures | Signatures recorded in PROGRESS.md; no activity code written in P2 | [ ] |

**Gate ACT-G2:** parent `get` surface confirmed; activity work resumes in P3.

### Phase 3 — Server and web: Activities and follow-ups · PLAN §7

| ID | Task | Done when | Status |
|---|---|---|---|
| ACT-P3-01 | Contracts (activity slice): finalize `CreateActivitySchema`, `CompleteActivitySchema` (incl. optional `follow_up`), `CancelActivitySchema`, `ActivityDtoSchema`, locales en/ar | Contracts build; locale parity passes | [ ] |
| ACT-P3-02 | Service: activity CRUD + `completeTask` (records outcome, optionally creates the follow-up activity in the same transaction, sets `follow_up_activity_id`) + `cancelActivity` + overdue / due-today / due-this-week queries + unit tests | Unit tests green for forbidden / not-found / complete-twice / cancel-twice / happy path; ACT-R2/R3/R4/R7 verified | [ ] |
| ACT-P3-03 | RBAC + routes: resource `crm_activity`; routes list/get/create/update/delete + `POST …/complete` + `POST …/cancel`; regenerate client | OpenAPI `operationId`s present; typecheck green | [ ] |
| ACT-P3-04 | Route integration tests: activity on lead and on opportunity, follow-up creation, completing twice, cancelling twice, tenant isolation, 401/403/422 | `test:int` green; every route and `ErrorCode` covered | [ ] |
| ACT-P3-05 | Web: activity timeline on lead/opportunity details, follow-up list (overdue / today / upcoming), create/complete/cancel flows | Timeline and follow-up list work against the real API; completing a TASK in place does not navigate away or change parent status | [ ] |
| ACT-P3-06 | UI strings + routes + verify: en/ar strings, routes, nav entry, RTL check, CHANGELOG + todo update | Parity script passes; Phase 8 verify green | [ ] |
| ACT-P3-07 | Follow-up queue + reminders wiring: queue query backing `/crm/follow-ups`; confirm the platform job (A6) reads it — or record reminders as deferred if A6 is unavailable | Queue returns overdue first; either the job wiring is verified or the deferral is recorded in PROGRESS.md | [ ] |

**Gate ACT-G3:** every lead/opportunity shows its activity timeline; ACT-AC1 and
ACT-AC2 green; completing an activity with a follow-up creates exactly one
follow-up; overdue activities are visible to the assignee and their manager only.

### Phase 4 — Dependency: conversion and Sales integration · PLAN §8

| ID | Task | Done when | Status |
|---|---|---|---|
| ACT-P4-01 | Regression: conversion and win flows still create no activity-driven status change; completing a TASK on a converted Lead / won Opportunity leaves the parent unchanged; no Sales document is created by any activity action | Regression tests pass; no activity code written in P4 | [ ] |

**Gate ACT-G4:** ACT-R3 regression green.

### Phase 5 — Hardening and acceptance · PLAN §9

| ID | Task | Done when | Status |
|---|---|---|---|
| ACT-P5-01 | Reporting (SPEC §10) + audit-trail visibility for complete/cancel | ACT-AC5 verified end to end | [ ] |
| ACT-P5-02 | Full verify (new-module Phase 8): `typecheck`, `lint`, `test` green; `pnpm --filter @avuny/books-server test:int` green (test DB up); e2e specs added/extended under `apps/web/e2e/specs` and run; manual pass (create/edit/delete/complete/cancel incl. blocking rules, search, tabs, pagination, empty state, forbidden user, Arabic/RTL) | All green with evidence in PROGRESS.md; `AGENTS.md` §6 definition of done fully ticked | [ ] |
| ACT-P5-03 | Acceptance: every SPEC ACT-AC (§11) has a passing named test; permission matrix, tenant-isolation, and concurrency suites include the activity routes | ACT-AC table in TEST-PLAN.md fully green | [ ] |
| ACT-P5-04 | Registry + docs + release notes: update `docs/features/REGISTRY.md`, PROGRESS.md, close audit findings this slice resolves; post-deploy smoke covers one activity write path; CHANGELOG `Unreleased` entry finalised; PR to `dev` (no self-merge, never to `main`) | PR open with gate evidence linked | [ ] |

**Gate ACT-G5:** activity slice status `done` in the registry; all gates ACT-G0–ACT-G4 evidence linked in PROGRESS.md.

---

## Decision log

All rows below are **OPEN** — none has been answered yet. Global decisions
D-CRM-1, D-CRM-2, D-CRM-4, D-CRM-5, D-CRM-7, D-CRM-8, D-CRM-10, D-CRM-11 live
in [`../README.md`](../README.md) and canonical SPEC §14; they do not change
activity behaviour and are not repeated here.

| ID | Decision (SPEC §14) | Status | Owner response · date |
|---|---|---|---|
| D-CRM-3 | Follow-ups: `crm_activities` of type `TASK`, or a separate task / follow-up module? Safe v1 interim: follow-ups are `TASK` activities (§3.5). | OPEN | — |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? Safe v1 interim: single `assignee_id` per activity (ACT-R8); default assignee is the parent record's owner. | OPEN | — |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? Safe v1 interim: deferred to Party; no tags / segmentation fields on activities in v1. | **APPROVED 2026-12-02** (Khaled 00:31: contact-person management deferred to Party, no CRM contact directory; tags and segments were covered earlier by the 2026-12-01 19:51 summary) | — |
| ACT-D1 | Activity status: derived from `completed_at` / `cancelled_at`, or a stored status column? Proposal: derived (§3.1); non-TASK activities created `COMPLETED` (§3.3). | OPEN | — |
| ACT-D2 | Activity endpoints: canonical 3 (list / create / complete) or the standard resource set? Proposal: standard set incl. get, options, PATCH, soft-delete, cancel (§6.4). | OPEN | — |
| ACT-D3 | Complete/cancel permission: dedicated `complete:crm_activity`, or canonical `update:crm_activity`? Proposal: dedicated action, fallback to `update:crm_activity`. | OPEN | — |
| ACT-D4 | Follow-up on complete: MAY `complete` create the next TASK in the same call? Proposal: yes, optional `follow_up` payload (§6.3). | OPEN | — |

## Deviations

None yet. Split additions that go beyond the canonical spec (ACT-D1..ACT-D4,
`CRM_ACTIVITY_DUE_REQUIRED`, `cancelled_at` / `assignee_id` / `outcome` /
`follow_up_activity_id` columns) are proposals in SPEC §14.2, not deviations —
they become deviations only if the canonical spec is contradicted after ACT-G0
review. No deviation from the canonical SPEC.md has been made.

| # | Date | Section | Deviation | Reason | Approved by |
|---|---|---|---|---|---|
| — | — | — | — | — | — |

## Verification log

Newest first. One row per command run that proves a task, gate or suite. No verification commands have been run yet.

| Date | Task | Command | Result |
|---|---|---|---|
| 2026-11-29 | Draft | Drafted this folder's SPEC.md, IMPLEMENTATION-PLAN.md, PROGRESS.md, TEST-PLAN.md from canonical `../crm/SPEC.md` v0.1 (526 lines) as a local draft by Avuny-Bot-005 | Docs-only; no code written, no tests run, no GitHub branch/file/PR created |
| — | — | — | — |

## Discovery findings (fill during Phase 0)

| # | Task | Question | Finding | Source file |
|---|---|---|---|---|
| — | — | — | — | — |

## Commands (fill in P0)

| Purpose | Command | Notes |
|---|---|---|
| Install | `pnpm install` | Root pnpm workspace |
| contracts: typecheck · lint · test · build | `pnpm --filter @avuny/contracts typecheck && pnpm --filter @avuny/contracts test && pnpm --filter @avuny/contracts build` | Vitest + tsc build |
| db: typecheck · lint | `pnpm --filter @avuny/db typecheck && pnpm --filter @avuny/db build` | No vitest in db |
| db: `drizzle-kit generate` | `pnpm --filter @avuny/db db:generate` | Drizzle Kit SQL generation |
| db: apply migrations to a local empty database | `pnpm --filter @avuny/db db:migrate` | Migrates target db |
| server: typecheck · lint · unit | `pnpm --filter @avuny/books-server test` | Hono server suite |
| server: integration | `pnpm --filter @avuny/books-server test:int` | Real app + real test DB |
| Orval generation | `pnpm api:generate` (or `pnpm openapi:generate && pnpm api:generate`) | OpenAPI spec -> Orval client |
| web: typecheck · lint · test | `pnpm --filter @avuny/books-web typecheck && pnpm --filter @avuny/books-web test` | Vite + Vitest |
| web: e2e | `pnpm --filter @avuny/books-web e2e` | Playwright browser suite |

## Acceptance checklist (SPEC §11 — ACT-AC1..ACT-AC5)

- [ ] ACT-AC1 Activity exactly one parent; TASK requires `due_at`; non-TASK created `COMPLETED`
- [ ] ACT-AC2 Completing a TASK does not change parent; complete/cancel rules; generic `PATCH` status rejected
- [ ] ACT-AC3 Tenant isolation: org A cannot access org B's activities (404 / empty); cross-org parent rejected
- [ ] ACT-AC4 CRM disabled rejects writes, data retained, re-enable restores state
- [ ] ACT-AC5 Every complete/cancel audited, metadata ids/field names only
