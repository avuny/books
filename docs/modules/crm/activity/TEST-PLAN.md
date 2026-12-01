# Test plan — CRM Activities & follow-ups (split)

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

> **Reconciled 2026-11-29 against [`SPEC.md`](./SPEC.md) v0.1.** The ACT-AC1..ACT-AC5
> and ACT-R1..ACT-R10 ids below are this split's exact numbering: acceptance
> criteria from SPEC §11, business rules from SPEC §4. They map to the global
> ids in [`../README.md`](../README.md) as: ACT-AC1/ACT-AC2 → AC9 (+ AC8
> activity part), ACT-AC3 → AC11, ACT-AC4 → AC12, ACT-AC5 → AC14; ACT-R1 → R1,
> ACT-R2 → R11, ACT-R3 → R12, ACT-R4 → R10, ACT-R5 → R14, ACT-R6 → R15.
> Do not tick a row on the basis of any other numbering.
>
> **Scope note.** This plan tests activities only. Lead, Opportunity, conversion
> and win behaviour is tested by their own splits; this plan asserts activity
> behaviour at the boundary (parent unchanged, cross-org parent rejected) and
> nothing about the parents' own lifecycles.

## Acceptance criteria to tests

SPEC §11 defines ACT-AC1..ACT-AC5. Each row maps to at least one unit and one integration test; web/e2e rows are listed where SPEC §7 has UI for the criterion.

| AC | Criterion (SPEC §11, short) | Layer | Test file > name | Status |
|---|---|---|---|---|
| ACT-AC1 | Activity with zero or two parents rejected (`CRM_ACTIVITY_PARENT_REQUIRED`); TASK without `due_at` rejected (`CRM_ACTIVITY_DUE_REQUIRED`); non-TASK created `COMPLETED` (ACT-R2, ACT-R7) | unit | `activity.service.spec.ts` > create with zero / two parents rejected; TASK without due_at rejected; CALL created with completed_at set | TODO |
| ACT-AC1 | Activity parent + TASK due rules (ACT-R2, ACT-R7) | integration | `activity.routes.int.test.ts` > create activity with two parents is 422; TASK without due_at is 422; parent from another org is 404 | TODO |
| ACT-AC2 | Completing a TASK does not change parent status/stage; complete/cancel on non-TASK or non-OPEN rejected; completing/cancelling twice rejected; generic `PATCH` with status/completed_at/cancelled_at rejected (ACT-R3, ACT-R4) | unit | `activity.service.spec.ts` > completeTask leaves parent status/stage unchanged; complete on NOTE rejected; complete twice rejected; update with status field rejected | TODO |
| ACT-AC2 | Completing a TASK does not change parent (ACT-R3, ACT-R4) | integration | `activity.routes.int.test.ts` > complete TASK leaves parent status/stage unchanged; PATCH activity with status is 409; complete twice is 409 | TODO |
| ACT-AC2 | Completing a TASK does not change parent (ACT-R3) | web unit | `follow-ups-list.test.tsx` > complete action in place; parent status shown unchanged after completion | TODO |
| ACT-AC3 | User from org A cannot read, list, update, delete, complete or cancel org B's activities (404 / empty); cross-org parent rejected (ACT-R1, ACT-R2) | integration | `activity.routes.int.test.ts` > get / list / update / delete / complete / cancel other-org activity are 404 / empty | TODO |
| ACT-AC4 | CRM module disabled: activity writes rejected (`CRM_MODULE_DISABLED`, 403), data retained, re-enabling restores exact prior state (ACT-R5) | integration | `activity.routes.int.test.ts` > every activity write with module disabled is 403; data retained after re-enable | TODO |
| ACT-AC4 | CRM module disabled rejects writes (ACT-R5) | e2e | `crm-activity.e2e.ts` > module-disabled journey: CRM nav hidden, direct route shows "Module not enabled", no activity data reachable | TODO |
| ACT-AC5 | Every `complete` and `cancel` writes an audit entry with actor, organization, previous and new values; audit metadata contains ids and field names only (ACT-R6) | integration | `activity.routes.int.test.ts` > each complete/cancel writes one activity-log/audit entry with actor, org, entity, previous and new values | TODO |

## Business rules to tests

SPEC §4 defines ACT-R1..ACT-R10. Each rule gets at least one passing case and one rejecting case; each state transition gets a legal-move case and an illegal-move case.

| Rule | Layer | Test file > name | Status |
|---|---|---|---|
| ACT-R1 Tenant isolation | unit | `activity.service.spec.ts` > service receives organization from session, never from a client-supplied tenant id | TODO |
| ACT-R1 Tenant isolation | integration | `activity.routes.int.test.ts` > org B sees 404 / empty for org A activities (see ACT-AC3) | TODO |
| ACT-R2 Exactly one activity parent | unit | `activity.service.spec.ts` > zero / two parents rejected; parent missing / soft-deleted / other-org rejected (see ACT-AC1) | TODO |
| ACT-R3 Follow-ups do not drive status | unit | `activity.service.spec.ts` > completing / creating / cancelling / missing a TASK does not change parent status/stage (see ACT-AC2) | TODO |
| ACT-R3 Follow-ups do not drive status | integration | `activity.routes.int.test.ts` > complete + cancel leave parent status/stage unchanged (see ACT-AC2) | TODO |
| ACT-R4 No silent status writes | unit | `activity.service.spec.ts` > generic update with status / completed_at / cancelled_at rejected; update with lead_id / opportunity_id / type rejected (see ACT-AC2) | TODO |
| ACT-R5 Disable never deletes | integration | `activity.routes.int.test.ts` > service rejects writes when `crm` is disabled/suspended; rows retained after re-enable (see ACT-AC4) | TODO |
| ACT-R6 Every completion / cancellation is audited | integration | `activity.routes.int.test.ts` > each complete/cancel writes an audit entry with ids and field names only, no personal data in metadata (see ACT-AC5) | TODO |
| ACT-R7 TASK requires a due date | unit | `activity.service.spec.ts` > TASK without due_at rejected; TASK with past due_at is accepted (already overdue) (see ACT-AC1) | TODO |
| ACT-R8 Single assignee | unit | `activity.service.spec.ts` > create without assignee_id defaults to parent owner for TASK; assignee change allowed while OPEN, rejected when closed | TODO |
| ACT-R9 Follow-up chain integrity | unit | `activity.service.spec.ts` > complete with follow_up creates exactly one TASK with same parent + org and sets follow_up_activity_id; follow-up with different parent rejected | TODO |
| ACT-R9 Follow-up chain integrity | integration | `activity.routes.int.test.ts` > complete with follow_up returns the new TASK; retried complete is 409 and creates no second follow-up | TODO |
| ACT-R10 Soft delete only | unit | `activity.service.spec.ts` > delete sets deleted_at; get on soft-deleted activity is 404 | TODO |
| ACT-R10 Soft delete only | integration | `activity.routes.int.test.ts` > deleted activity excluded from lists; get is 404 | TODO |

## Unit tests

- One spec for the activity service: `activity.service.spec.ts` (ACT-R1, ACT-R2,
  ACT-R3, ACT-R4, ACT-R7, ACT-R8, ACT-R9, ACT-R10), plus the module-gate rule
  (ACT-R5) and audit rule (ACT-R6) where they apply.
- Services under test are built with fakes from the module's `testing.ts`
  (in-memory repositories, fake Lead/Opportunity parent adapters). **Never import
  production `deps.ts` in a unit test** — a unit test that needs the real container
  is an integration test and belongs in `*.routes.int.test.ts`.
- Each rule gets at least one passing case and one rejecting case; each state
  transition gets a legal-move case and an illegal-move case (complete: OPEN →
  COMPLETED legal, COMPLETED → COMPLETED illegal; cancel: OPEN → CANCELLED legal,
  CANCELLED → CANCELLED illegal; complete/cancel on CALL/EMAIL/MEETING/NOTE illegal).
- Overdue is a derivation, not a stored flag: assert the queue query predicate
  (`type = TASK AND completed_at IS NULL AND cancelled_at IS NULL AND due_at < now()`)
  in the service spec, not a column value.
- Run: `pnpm --filter @avuny/books-server test`. Services at least 85% lines
  (TESTING-PLAN §4); do not chase a global number.

## Integration tests — per endpoint

File: `apps/server/src/modules/crm/activity.routes.int.test.ts` (split from the
CRM `crm.routes.int.test.ts` only if the single file grows past a readable size;
the per-endpoint matrix below stays the same either way). Real app + real test DB
(`pnpm --filter @avuny/books-server test:int`). Every test creates its own user
and organization through the real endpoints; no direct DB inserts except seed
data; no per-test rollback exists, so tests never share rows and can run in
parallel. Do not run integration tests and e2e at the same time against the same
database.

Endpoints are SPEC §6.4 exactly (prefix `/organizations/{orgId}/crm/activities…`,
permissions as listed). For **each** endpoint below, cover: 401 unauthenticated,
403 without the permission, tenant isolation (org B sees 404/403, never data),
422 validation, each domain error code, happy path, and one audit/activity-log
entry where the endpoint mutates state.

| Endpoint | Permission | Notes |
|---|---|---|
| `GET /organizations/{orgId}/crm/activities` (offset-paginated list) | `list:crm_activity` | Filters: lead_id / opportunity_id, type, assignee_id, completed, overdue, due range, search; empty list; pagination; default sort `created_at` desc, `due_at` asc with due filters |
| `GET /organizations/{orgId}/crm/activities/options` (cursor-paginated) | `list:crm_activity` | `{ id, name }` options for selectors (name = title) |
| `POST /organizations/{orgId}/crm/activities` | `create:crm_activity` | ACT-R2, ACT-R7, ACT-R8; 422; non-TASK created COMPLETED |
| `GET /organizations/{orgId}/crm/activities/{id}` | `read:crm_activity` | 404 for other-org / soft-deleted activity |
| `PATCH /organizations/{orgId}/crm/activities/{id}` | `update:crm_activity` | ACT-R4: status / completed_at / cancelled_at rejected (409); lead_id / opportunity_id / type rejected (422) |
| `DELETE /organizations/{orgId}/crm/activities/{id}` | `delete:crm_activity` | Soft delete only (ACT-R10); get afterwards is 404 |
| `POST /organizations/{orgId}/crm/activities/{id}/complete` | `complete:crm_activity` | TASK only; ACT-R3 (ACT-AC2); optional `outcome` + `follow_up` creates exactly one follow-up TASK |
| `POST /organizations/{orgId}/crm/activities/{id}/cancel` | `complete:crm_activity` | TASK only, OPEN only; optional `reason` stored in `outcome` |

Cross-cutting, in the same file:

- **Tenancy isolation (TESTING-PLAN §3.1):** for each route above, data created in org A is invisible to org B (404 or 403, never data). Generate from the OpenAPI document so new routes are covered automatically.
- **Permission matrix (§3.2):** table of route × role (owner, admin, viewer, custom, no membership, other tenant) expecting 200/403/404. Fails if a route has no declared permission. The `complete` / `cancel` routes are checked against `complete:crm_activity` (or `update:crm_activity` if the ACT-D3 fallback is adopted — record which one in PROGRESS.md).
- **Contract conformance (§3.3):** validate real responses against the OpenAPI schema (zod parse).
- **Audit (§3.8):** each `complete` / `cancel` emits exactly one entry with actor, org, entity, previous and new values (ACT-AC5).
- **Module gate (ACT-AC4 / ACT-R5):** with `crm` disabled, every route above is rejected; with `crm` suspended, writes are rejected and only explicitly approved recovery reads (if the SPEC defines any) are allowed. These cases run with the module state toggled through the real organization-module endpoints, not by mocking the gate.

## Follow-up chain — concurrency and reconciliation

- **Complete is not idempotent-replay (ACT-R6, §6.3).** A second `completeTask`
  on a `COMPLETED` activity MUST fail with `CRM_INVALID_TRANSITION` (409) and
  MUST NOT create a second follow-up. Do not test for a same-key replay returning
  the same result — SPEC defines no idempotency key for completion.
- **Concurrency:** two parallel completes of the same OPEN TASK; exactly one
  wins, the other gets the already-completed domain error, and reconciliation
  shows exactly one follow-up (when `follow_up` was supplied) and one audit entry
  for the winning completion.
- **Reconciliation:** after complete-with-follow-up, the completed activity's
  `follow_up_activity_id` points at the new TASK, the new TASK shares the parent
  and organization, and the parent Lead status / Opportunity stage is unchanged.
  After cancel, `cancelled_at` is set and `outcome` holds the reason when supplied.
- **Rollback caveat (docs/TESTING.md):** `db.transaction` is a pass-through on
  Neon HTTP: there is no BEGIN/COMMIT, so a failure in the middle of a
  "transaction" leaves the earlier writes in place. The complete-with-follow-up
  atomicity rule therefore cannot be asserted as a rollback test until an
  interactive-transaction driver or `db.batch` lands. Until then, assert the
  observable equivalent: exactly one follow-up exists and the source activity is
  `COMPLETED` with `follow_up_activity_id` set — never a duplicate and never a
  completed activity without its follow-up link.

## Web unit + e2e

Web unit (`apps/web/src/**/*.test.ts(x)`, `pnpm --filter @avuny/books-web test`, no DB):

- `activity-timeline.test.tsx` — timeline renders all types in order, overdue
  badge on OPEN TASKs past due, completed/cancelled states shown, parent status
  shown unchanged after a completion.
- `follow-ups-list.test.tsx` — overdue first, then due today, then due this week;
  overdue badge, complete action in place (ACT-R3: completing a TASK does not
  change parent status); cancel action with reason.
- `activity-form.test.tsx` — validation messages, `due_at` required when type is
  TASK, assignee defaults to parent owner; no hardcoded strings (copy from locales).
- `use-activity-permissions.test.ts` — permission-gated actions hide when the role
  lacks them (UI only; the server still enforces).

E2E (`apps/web/e2e/specs/crm-activity.e2e.ts`, Playwright chromium,
`pnpm test:e2e`, real API on the test DB; copy from contracts locales via
`e2e/support/copy.ts`, never hardcoded):

- **Main journey:** create a lead → log a CALL activity → set a follow-up TASK →
  complete the TASK in place with an outcome and a next follow-up → assert the
  timeline shows both, the parent status is unchanged, and the follow-ups view
  lists the new TASK.
- **Permission-denied journey:** a viewer/restricted user cannot create, edit,
  complete, or cancel activities; forbidden screens show the denied state and no
  activity write action is reachable.
- **Module-disabled journey:** with `crm` disabled, the CRM nav entry is hidden
  and a direct route shows "Module not enabled"; with `crm` suspended, the
  suspended page is shown and no write action is offered.
- **A11y:** axe scan (`@axe-core/playwright`) on the follow-ups list, the activity
  timeline, and the activity form dialog.
- **RTL:** Arabic switch with an RTL screenshot of the follow-ups list.

## Test builders

- Add a seeded builder to `apps/server/src/api/test-support`: `createActivity` —
  built **through the real endpoints** (create org, user, parent lead/opportunity
  first), never by direct DB insert except seed data. The builder accepts
  overrides (parent, type, due date, assignee, outcome) and returns the created id.
- E2E reuses the same builder via the API where the journey needs pre-existing
  data, so journeys start from a known state without duplicating setup in the spec.

## Locales, a11y, regression, codegen

- **Locales en/ar parity:** `pnpm --filter @avuny/books-web sync:i18n:check` passes; contracts `locales.test.ts` passes; no raw keys rendered anywhere in activity screens (timeline, follow-ups list, forms, denied/suspended pages).
- **A11y:** axe scan on the follow-ups list, timeline, and form (see e2e above); fix violations in the component, not in the test.
- **Regression:** every bug fixed during the build gets a test that fails before the fix, named with the issue id (for example `activity.routes.int.test.ts > #<issue> complete twice creates one follow-up`).
- **Codegen / typecheck / lint:** `pnpm codegen` with no diff, server + web typecheck clean, lint clean. Record the exact commands and their output in the module PROGRESS verification log.

## Checklist

- [ ] Unit: each activity rule and state transition (by SPEC rule id ACT-R1..ACT-R10)
- [ ] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry (SPEC §6.4 endpoints)
- [ ] Follow-up chain: second-complete 409, concurrency (exactly one follow-up), reconciliation (link + parent unchanged)
- [ ] Test builder added to test-support (through real endpoints)
- [ ] e2e main journey + permission-denied journey (plus module-disabled journey)
- [ ] Locales en/ar parity, no raw keys
- [ ] a11y scan on follow-ups list, timeline, and form
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint
- [ ] ACT-AC1..ACT-AC5 all green with evidence (SPEC §11)
