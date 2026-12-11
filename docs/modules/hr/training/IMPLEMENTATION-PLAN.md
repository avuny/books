# HR 11 Training and certifications — Implementation Plan

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) |
| Issue | #475 |
| Owner | Avuny-Bot-007 (HR owner, D-14) |
| Product module | `hr_training` (dependsOn `hr_core`; attachments soft) |
| Branch | `bot-007/hr-training` off dev `a55fc5bf` |

## 0. Reading order and authority
AGENTS.md, `docs/modules/hr/SPEC.md` (H1–H14), `docs/modules/hr/training/SPEC.md`,
`docs/modules/hr/DECISIONS.md` (D-HR-19 in-app reminders APPROVED 2026-12-01),
`NAV.md` / `REGISTRY.md`, then this plan and [`PROGRESS.md`](./PROGRESS.md).
The SPEC is thin (no status enums, audience, reminder model or delete
semantics), so D-TRN-1..16 in PROGRESS.md are proposals implemented as
defaults pending rotation review (design package #475 comment 7617366189),
same precedent as D-REC/D-ONB/D-PERF. SPEC §5 "product module hr" is the
known typo for `hr_training`.

## 1. Existing implementation and prerequisites
- Employee (`hr_core`) merged; attachments module exists with target-type
  registry (soft dependency: certificate documents, panel hidden when
  unavailable, no bytes in HR tables).
- Sequence: #472 recruitment, #473 onboarding and #474 performance
  (PR #1324) merged; training is next in Phase 3, reports (#476) follow.
- Template: the merged performance module — contracts shape, registry
  wiring, schema/migration/snapshot method, server ports, web feature,
  e2e gate journey.

## 2. Scope and boundaries
### In scope
Course catalog, training sessions, enrollment and attendance with
results, certifications with derived validity and expiry tracking,
mandatory-course gap list, expiring list, in-app expiry reminders
(D-HR-19), my certificates, certificate document attachments.
### Out of scope
E-learning content hosting; course cost accounting beyond an expense
link (expense link deferred, named); email/SMS reminders; waitlist,
approval flow and self-enrolment in v1; audience targeting for
mandatory courses (all active employees in v1); export/import in v1;
any statutory figure as active data (`mandatory` and reminder lead
times are org data).
### Domain ownership
Training owns `hr_courses`, `hr_training_sessions`, `hr_enrollments`,
`hr_certifications`, `hr_certification_reminders`. Employee/course/
session/certification references are soft uuids validated same-org by
the service (no FK except `org_id`). No money moves and nothing posts
to accounting. Files live only in attachments (target
`hr_certification`).

## 3. Open decisions and risks
D-TRN-1..16 (PROGRESS.md decision log). Questions for rotation with
defaults implemented: (1) reminder default lead days [30, 7] as unset
default; (2) mandatory-for-all-active v1 denominator; (3) manual
reminder-run endpoint until a scheduler surface exists. Risks:
capacity race (AC1 — transaction row-lock), org-time-zone expiry
(AC2), reminder idempotency (AC3), migration number provisional
(agent-001 allocates at merge; another PR may take 0113 first),
routeTree regeneration by agent-010/001 (never hand-edited),
server-intl registration follows the D-PERF-15 ruling state.

## 4. Dependency graph
`hr_core` (employee) hard; attachments soft (feature gate degrades
uploads, reads stay open); settings port for reminder lead times
(null = unset default until a settings read exists); scope-resolver
port (default "all" until #464 scoped grants); organization timezone
for expiry/reminder dates. No payroll/tax dependency; training posts
nothing.

## 5. Phases and gates
### Phase R1 — Contracts, registry, schema, migration
Contracts `training/` (constants, 37 error codes, schemas for the 25
endpoints, en/ar locales + parity tests), registry 4 resources +
plannedModules removal + modes/catalog/role labels + package export +
attachment target type, DB 5 tables + relations + migration 0113
(PROVISIONAL) + snapshot transform + journal, docs. Gate: locale
parity, SQL ↔ snapshot cross-check (including the attachments
`ck_attachment_target_type` alteration), journal diff only the new
entry.
### Phase R2 — Server, web, e2e, gate
Server module (repositories, services, rules, mapper, errors,
permissions, deps, canDisable + module-facts registration, attachment
target registration, testing fakes, server intl), 25 routes + int
test, web `training-module` feature + routes `/hr/training` +
`/hr/certifications`, e2e journeys AC1/AC2/AC3 + module gate,
screenshots en/ar one per acceptance criterion. Gate: CI green on the
exact head, screenshots inspected.
### Endpoint inventory (25)
Mount `app.route("/training", trainingRoutes)`; module-gate group
`training: ["hr_training"]`. Permission first, then module gate on
writes; reads ungated. Literal segments before params.
- Courses: GET/POST `/organizations/{orgId}/hr/training/courses`,
  GET/PATCH/DELETE `.../courses/{courseId}`,
  GET `.../training/mandatory-gaps` (`list:hr-course` +
  `list:hr-certification`).
- Sessions: GET/POST `.../training/sessions`,
  GET/PATCH/DELETE `.../sessions/{sessionId}`.
- Enrollments: GET/POST `.../training/enrollments`,
  GET/PATCH/DELETE `.../enrollments/{enrollmentId}`.
- Certifications: GET/POST `/organizations/{orgId}/hr/certifications`,
  GET `.../certifications/my-certificates`,
  GET `.../certifications/expiring`,
  GET `.../certifications/reminders`,
  POST `.../certifications/reminders/run`
  (`update:hr-certification`),
  GET/PATCH/DELETE `.../certifications/{certificationId}`.
Status moves via PATCH (archive/cancel/revoke fields validated in
service); no lifecycle POSTs except reminders/run.

## 6. Issue and PR boundaries
One PR to `dev` (Closes #475), branch then PR, never push `dev`/`main`,
never self-merge; agent-001 reviews and merges on green CI + an
independent review record naming the exact head. Migration number
allocated by agent-001 at merge; renumber SQL + snapshot + journal
together if allocated differently.

## 7. Verification strategy
Contracts unit (constants/schemas/locales parity); route integration
on a real DB (401/403, permission before gate, tenant isolation,
scope, capacity concurrency AC1, org-TZ expiry AC2, reminder
idempotency AC3, canDisable blockers); e2e one journey per AC plus
the module-gate journey, en/ar RTL, screenshots inspected; SQL ↔
snapshot cross-check with a control run on the previous pair. See
[`TEST-PLAN.md`](./TEST-PLAN.md).

## 8. Rollout and rollback
Module-gated (`hr_training`, defaultOn for Pro/Max per PR #956);
additive migration only (5 new tables + attachments check widening).
Rollback = disable the module; disabling deletes nothing and
re-enabling restores grants/state. The migration is never reverted.

## 9. Definition of Done
Merged to `dev` with a non-author review record on the merged head,
asks resolved, checks green on that head, evidence line on #475, and
the journey test actually run (commit, org, screens, result) with
one inspected screenshot per acceptance criterion (en + ar).
