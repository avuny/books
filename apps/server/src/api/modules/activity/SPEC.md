# Activity — server module (CRM, issue #238)

Activities record what happened and what happens next — and nothing else.
An activity is a dated interaction or follow-up attached to exactly one
Lead or one Opportunity. Completing a follow-up never moves the pipeline.

Full spec: `docs/modules/crm/activity/` (split docs, PR #231 — SPEC.md,
IMPLEMENTATION-PLAN.md, PROGRESS.md, TEST-PLAN.md). The canonical CRM spec
is `docs/modules/crm/SPEC.md`; it wins on any conflict.

## Decisions (ACT-G0, recorded 2026-11-30)

- D-CRM-3: follow-ups are `crm_activities` of type `TASK`; no separate
  task module or table in v1.
- D-CRM-6: single `assignee_id` per activity; default assignee is the
  parent record's owner (ACT-R8).
- D-CRM-9: no tags, contact persons, or segmentation on activities in v1
  (deferred to Party).
- ACT-D1: status is DERIVED from `completed_at` / `cancelled_at`; no
  stored status column. Non-TASK types are created `COMPLETED`.
- ACT-D2: standard resource endpoint set — list, options, create, get,
  PATCH, soft-delete, complete, cancel.
- ACT-D3: dedicated `complete:crm_activity` permission gates complete
  and cancel; fallback to `update:crm_activity` if rejected (no endpoint
  shape change). NOTE (repo convention, ACT-P1): the registry resource
  token is snake_case `crm_activity`, but the runtime `PermissionKey`
  hyphenates it — the code uses `complete:crm-activity` (as
  `read:organization-user` hyphenates `organization_user`). The SPEC's
  `list:crm_activity` notation means the same grant.
- ACT-D4: `complete` accepts an optional `follow_up` payload creating
  exactly one next TASK in the same transaction.

## Rules (SPEC §4)

- ACT-R1 tenant isolation (org from session); ACT-R2 exactly one parent
  (lead XOR opportunity, parent exists + same org); ACT-R3 completing a
  TASK never changes parent status/stage; ACT-R4 no silent status writes
  (PATCH rejects status/completed_at/cancelled_at with 409, parent/type
  with 422); ACT-R5 disable never deletes; ACT-R6 every complete/cancel
  audited; ACT-R7 TASK requires due_at; ACT-R8 single assignee;
  ACT-R9 follow-up chain integrity; ACT-R10 soft delete only.

## Files

- Contracts: `packages/contracts/src/activity/` (constants, errors,
  schemas, locales en/ar) + registry entry `crm_activity`
  (`product: "crm"`, sidebar `/crm/follow-ups`).
- DB: `packages/db/src/schema/crm/crm-activities.ts`, migration
  `0061_crm_activities` (renumbered from 0060 in the P1 rebase — dev
  landed its own 0060 first; see the P1 notes in `activity.todo.md`).
- Server: this folder — `activity.{types,repository,mapper,errors,
  error-map,permissions,rules,service}.ts`, `deps.ts`, `testing.ts`,
  `hono-routes/`, `activity.service.spec.ts`,
  `activity.routes.int.test.ts`.
- Web: `apps/web/src/features/activity-module/`, routes
  `routes/organization/$orgId/crm/follow-ups.tsx`; timeline embedded in
  lead/deal detail pages.

## Verification (P0, 2026-11-30)

- Route prefix `/organizations/{orgId}/crm/activities` confirmed against
  the lead/opportunity routes (same convention).
- Permission enum: plain text via the contracts registry + seed; adding
  `crm_activity` + `complete` needs no DB migration (lead precedent).
- Module gate: service reads the entitlement snapshot's module states
  (dashboard pattern, `ModuleGate` in `activity.types.ts`); permission
  is checked BEFORE the gate; reads are not gated, writes are.
- Audit: activity-log service, audit after commit, metadata ids/field
  names only (ACT-R6).
- Reminders: platform jobs A6 contract — no CRM scheduler in v1; the
  follow-up queue is a read query (SPEC §3.6). Reminder delivery is
  deferred and recorded here, not built.

## P4 — dependency checkpoint (ACT-P4-01, no activity build tasks)

- Completing a TASK on a converted Lead leaves it `CONVERTED`
  (`convertedPartyId` unchanged); completing a TASK on a won Opportunity
  leaves it `WON`; neither creates any Sales document (orders/invoices
  lists stay empty). Covered by `activity.routes.int.test.ts` >
  "P4 regression: conversion and win flows".

## P5 — reporting and acceptance (ACT-P5-01..04)

- Report endpoint (SPEC §10): `GET
  /organizations/{orgId}/crm/activities/reports/follow-ups`
  (`activityFollowUpsReport`, `hono-routes/follow-ups-report.route.ts`).
  Live aggregates, no reporting table: open TASK buckets (overdue / due
  today / due this week / later, UTC day boundaries), completed TASK count
  and volume by type over an inclusive whole-day `created_at` period
  (`from`/`to` as YYYY-MM-DD; the open queue is current state and ignores
  the period). Permission is `list:crm-activity` — a user who cannot list
  sees no counts. Reads are not module-gated, so the report works while
  CRM is disabled. `byType` always lists all five types in contract
  order, even at 0.
- Audit visibility (ACT-AC5): every complete/cancel writes an activity-log
  entry (`crm_activity.completed` / `crm_activity.cancelled`, actor, org,
  record id, `from`/`to`, follow-up id when created). Asserted in
  `activity.service.spec.ts` (fake log). There is no public read endpoint
  for the activity log, so no route-integration test can read the entries
  back — the unit spec is the evidence for ACT-AC5; do not claim an
  integration test for it.
- Acceptance (SPEC §11, ACT-AC1–AC5): AC1 unit + integration
  (parent/due rules); AC2 unit + integration + web (complete in place);
  AC3 integration (cross-org 404/empty); AC4 integration (disable/re-enable);
  AC5 unit (audit, see above). The task brief's "AC1–AC9" is the global
  numbering; the split docs define ACT-AC1–AC5 only.
- Web: the follow-ups view (`/crm/follow-ups`) is the queue UI; no
  separate report page in v1. The report endpoint backs a future one.
