# Activity — server TODO (ACT-P1, issue #238)

Task overview: CRM Activities & follow-ups. Branch
`bot-005/crm-activity-p1`. Companion files:
`packages/contracts/src/activity/activity.todo.md` (ACT-P1-01/02),
`packages/db/src/schema/crm/crm.todo.md` (ACT-P1-03 record).

## Pending

- [ ] ACT-P4+P5 PR to dev, post #238 comment, dispatch Tests workflow only, monitor to green

## In Progress

- [ ] ACT-P4-01 regression + ACT-P5-01..04 reporting, hardening, acceptance (branch `bot-005/crm-activity-p4-p5`) — started: 2026-11-30 17:20

## Completed

- [x] ACT-P3 web: timeline, follow-ups view, forms (branch `bot-005/crm-activity-p3`, PR #339, 7/7 green on head `837b481b`) — completed: 2026-11-30 17:20
- [x] ACT-P5-01 report endpoint: `GET .../activities/reports/follow-ups` (repo aggregates + service + route + client regen), service spec 37/37 (was 33), int tests for the report — completed: 2026-11-30 17:30
- [x] ACT-P4-01 regression: complete TASK on converted Lead / won Opportunity leaves parent unchanged, no Sales document — int tests added — completed: 2026-11-30 17:30

## Completed

- [x] ACT-P2 service + routes + integration tests (branch
  `bot-005/crm-activity-p2`) — completed: 2026-11-30 16:20
  (service 6 methods + complete/cancel/follow-up chain, 8 hono-routes,
  `activity.routes.int.test.ts`, mounted at `/activity`, OpenAPI +
  Orval client regenerated)

- [x] ACT-P0-01..04 Decisions and verification — completed: 2026-11-30
  15:50 (ACT-G0: D-CRM-3/6/9 interims + ACT-D1..D4 recorded in SPEC.md)
- [x] ACT-P1-01 Contracts: activity constants, error codes, Zod schemas,
  DTOs, locales en/ar — completed: 2026-11-30 15:51
- [x] ACT-P1-02 Registry: `crm_activity` resource, `product: "crm"`,
  actions list/create/read/update/delete/complete (+ cancel event-only),
  sidebar `/crm/follow-ups`; Viewer gets `list:crm_activity`; role
  locale labels en/ar — completed: 2026-11-30 15:51
- [x] ACT-P1-03 DB: `crm_activities` table + migration 0061 (was 0060
  before the rebase onto dev 2806e9e6; dev landed its own 0060) —
  completed: 2026-11-30 15:53, renumbered 2026-11-30 16:45
- [x] Server P1 skeleton: `activity.types.ts` (repository + ports,
  LeadPort/OpportunityPort, ModuleGate), `activity.repository.ts`,
  `activity.mapper.ts`, `activity.errors.ts`, `activity.error-map.ts`,
  `activity.permissions.ts`, `activity.rules.ts`; server intl locales
  `activity/en.json` + `ar.json` registered — completed: 2026-11-30 15:55

## Blocked

- (none)

## Decisions and Notes

- Next migration number was 0060 at branch time (journal last entry
  0059); after the rebase onto dev 2806e9e6 it is 0061
  (0061_crm_activities, `when` 1796056948816 > dev's 0060
  1796053165912); journal invariant test passes.
- P1 CI fix (2026-11-30): migration failed in CI with 42830 —
  crm_opportunities had no UNIQUE(org_id, id) for the composite FK.
  Fix added the unique to the schema + migration, then moved the
  unique ALTER to the top of the migration file (drizzle-kit emits it
  last; applyMigrations runs statements in file order). CI 7/7 green
  on the pre-rebase head 10922f5c.
- NOTE: local contracts dist must be rebuilt after switching branches
  (`pnpm --filter @avuny/contracts build`) — a stale dist makes the
  server typecheck fail with phantom missing-code errors.
- Registry sidebar entry is the follow-ups view (`/crm/follow-ups`);
  the timeline lives on lead/deal detail pages.
- `complete:crm_activity` is a dedicated grantable permission; `cancel`
  is event-only and its endpoint checks `complete:crm_activity`.
- No local Postgres/Docker in this VM — migration generated, not applied
  locally; route integration tests await CI (same as Lead/Deal P1).
- P0 repo checks: route prefix, permission-enum mechanism (plain text
  via registry + seed), module-gate pattern, audit mechanism, A6
  reminders deferred — see SPEC.md Verification.
- P1 CI fix (2026-11-30): migration 0060 failed in CI with 42830 —
  crm_opportunities had no UNIQUE(org_id, id) for the composite FK.
  Fix added the unique to the schema + 0060, then moved the unique
  ALTER to the top of 0060 (drizzle-kit emits it last; applyMigrations
  runs statements in file order). Re-dispatched; see PR #332.
- P2 verification (2026-11-30 16:20): server typecheck clean
  (4096 MB heap); activity service spec 33/33; contracts activity
  tests 11/11; OpenAPI + Orval client regenerated (activityCreate et
  al. in apps/web/src/api, gitignored); route integration tests await
  CI (no Docker in VM).
- P4+P5 verification (2026-11-30 17:30): server typecheck clean
  (`pnpm --filter @avuny/books-server typecheck`); activity service spec
  37/37 (was 33: +3 report tests, +1 auth-matrix entry); web typecheck
  clean (`tsc -b --noEmit`); OpenAPI + Orval client regenerated
  (`useActivityFollowUpsReport` hook present). Server lint cannot run
  locally (no eslint.config in apps/server — pre-existing on dev).
  Route integration tests (report + P4 regression) await CI (no Docker
  in VM). ACT-AC5 integration evidence does not exist: no public read
  endpoint for the activity log — unit spec is the evidence (see SPEC.md).
