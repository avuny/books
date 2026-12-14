# CRM Activity — Web (ACT-P3) TODO

Task: CRM Activity web UI (issue #238, ACT-P3-05/06/07). Branch
`bot-005/crm-activity-p3`, stacked on P2 (`bot-005/crm-activity-p2`).
Contracts + server (P1/P2) are done; this file tracks the web part only.

## Pending

(none — P3 PR #339 is 7/7 green on head `837b481b`; awaiting Bot-001/user merge. Do not merge it myself.)

## Completed

- [x] ACT-P3-01..04: contracts, registry, table, service, routes, int tests — done in P1/P2 (PRs #332, #336), not this phase
- [x] ACT-P3-05: activity timeline on lead/deal detail + follow-ups view (overdue / today / this week) — completed: 2026-11-30 20:10
- [x] ACT-P3-06: create/complete/cancel flows — completed: 2026-11-30 20:10
- [x] ACT-P3-07: UI strings + routes + nav entry, RTL check, CHANGELOG + todo update — completed: 2026-11-30 20:15
- [x] Open P3 PR #339 to dev, post #238 comments, monitor CI to 7/7 green — completed: 2026-11-30 17:20
- [x] ACT-P4+P5: no web build — the follow-ups view is the queue UI; the new report endpoint (`useActivityFollowUpsReport`) backs a future report page — noted: 2026-11-30 17:30

- [x] ACT-P3-01..04: contracts, registry, table, service, routes, int tests — done in P1/P2 (PRs #332, #336), not this phase
- [x] ACT-P3-05: activity timeline on lead/deal detail + follow-ups view (overdue / today / this week) — completed: 2026-11-30 20:10
- [x] ACT-P3-06: create/complete/cancel flows — completed: 2026-11-30 20:10
- [x] ACT-P3-07: UI strings + routes + nav entry, RTL check, CHANGELOG + todo update — completed: 2026-11-30 20:15

- [x] ACT-P3-01..04: contracts, registry, table, service, routes, int tests — done in P1/P2 (PRs #332, #336), not this phase
- [x] `activity` i18n namespace registered in `apps/web/src/i18n/resources.ts` (en + ar from contracts) — completed: 2026-11-30 19:45
- [x] `activity-module` skeleton: types, api file (+ test), lib (permissions, labels, follow-ups grouping + tests), components (status badge, type icon) — completed: 2026-11-30 19:50
- [x] Forms: create/update/complete/cancel schemas (+ test), form types, copy hooks, pure forms, containers, button, dialog — completed: 2026-11-30 20:00
- [x] Timeline (pure view + container with complete/cancel/edit/delete dialogs) — completed: 2026-11-30 20:05
- [x] Follow-ups view + container (grouped queue, in-place complete, parent navigation) — completed: 2026-11-30 20:10
- [x] Routes: `/crm/follow-ups` + timeline embedded in lead/deal detail routes — completed: 2026-11-30 20:10
- [x] E2E spec `apps/web/e2e/specs/crm-activity.e2e.ts` + `createActivity`/`listActivities`/`completeActivity` support helpers — completed: 2026-11-30 20:15

## Decisions and Notes

- Contracts locale already held the full UI copy (P1); web registers the
  `activity` namespace from `@avuny/contracts/activity` in `resources.ts`.
  Two keys were missing and added in this phase (en + ar):
  `fields.parentKind` (parent picker label) and `table.unknownParent`.
- No web sidebar code change: the registry sidebar entry from P1 + seed
  handles the Follow-ups nav entry (server-driven sidebar).
- Due date uses `InputField type="datetime-local"` with a local form schema
  (lead-form-schema.ts pattern); the container converts to ISO on submit.
- Member options/assignee names are private copies of the lead-module
  pattern (features never deep-import each other).
- Timeline create button is gated by `canCreate` inside the timeline
  container; the route stays thin.
- Follow-ups queue fetches OPEN TASKs (pageSize 100) and groups client-side
  in `lib/follow-ups.ts` (overdue / due today / due this week / later).
- Reminders: no CRM scheduler in v1 (SPEC §7, platform jobs A6 deferred);
  the follow-ups view is a read query, not a reminder delivery.
- E2E follows the crm-lead pattern: CRM is not entitled, so the create
  journeys are `test.fixme` and the module-disabled journey runs as a normal
  test. The disabled create flow cannot be submitted without a parent, so
  the 403 is verified through the API helper instead of the dialog.

## Modified Files

- `apps/web/src/i18n/resources.ts` — `activity` namespace registration
- `packages/contracts/src/activity/locales/en.json`, `ar.json` — `fields.parentKind`, `table.unknownParent`
- `apps/web/src/features/activity-module/` — new module (types, activity-api + test, lib, components, forms, timeline, follow-ups, index, this todo)
- `apps/web/src/routes/organization/$orgId/crm/follow-ups.tsx` — new route
- `apps/web/src/routes/organization/$orgId/crm/leads/$leadId.tsx` — timeline embedded
- `apps/web/src/routes/organization/$orgId/crm/opportunities/$opportunityId.tsx` — timeline embedded
- `apps/web/e2e/specs/crm-activity.e2e.ts` — new spec
- `apps/web/e2e/support/api.ts` — `createActivity`, `listActivities`, `completeActivity`
- `CHANGELOG.md` — ACT-P3 entry; corrected the ACT-P1 entry's migration number 0060 → 0061 (renumbered in the P1 rebase)

## Verification

- Contracts activity tests (incl. locale parity with the two new keys): 11/11 pass — 2026-11-30 17:00
- Web typecheck (`tsc --noEmit`, apps/web): clean — 2026-11-30 17:02
- Web vitest, activity module (`VITE_API_URL=http://localhost:3000 pnpm exec vitest run src/features/activity-module`): 15/15 pass, 4 files — 2026-11-30 17:02
  - Note: running vitest without `VITE_API_URL` fails at import of `@/api` (mutator config) — pre-existing, the lead api test fails the same way; CI sets the var.
- Web eslint on all touched files: clean (0 errors, 0 warnings) after switching `form.watch` to the sanctioned `useWatch` pattern — 2026-11-30 17:02
- P2 Tests workflow on rebased head `d4b4abc5` (run 46466294748): completed success — 2026-11-30 17:00
- CI: Tests workflow only — never dispatch CI & Deploy on a PR branch (production incident 2026-11-30, see #238 comment 7285387119)

## Next Steps

1. Run contracts activity tests, web typecheck, web vitest, web lint; fix failures.
2. Commit (atomic, conventional), push via API (parent = remote P2 head `d4b4abc5`), open P3 PR to dev.
3. Post #238 comment; dispatch Tests workflow only; monitor to green.
