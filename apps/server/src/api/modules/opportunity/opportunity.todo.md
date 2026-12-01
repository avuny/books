# Opportunity (Deal) — server TODO (DEAL-P2, issue #237)

Task overview: DEAL-P2 server for the CRM Opportunity resource (gate
DEAL-G2). Branch: `bot-005/crm-deal-p2` (stacked on
`bot-005/crm-deal-p1` head 7011f4d3, PR #298 open, NOT merged). P1 done:
contracts, registry, migration 0055. Companion files:
`packages/contracts/src/opportunity/opportunity.todo.md` (P1),
`packages/db/src/schema/crm/crm.todo.md` (P1-02),
`~/workspace/books-bot-005/crm-split/deal/{SPEC,IMPLEMENTATION-PLAN,TEST-PLAN}.md`.
Do NOT merge, do NOT push to dev/main, do NOT create the PR (coordinator does that).

## Pending

- [ ] DEAL-P2-03 D-CRM-1: pipeline-stage resolution — only if D-CRM-1
      approved; otherwise record the deferral (see Decisions).

## In Progress

(none — DEAL-P2 complete locally; push/CI is the coordinator's step)

## Completed

- [x] DEAL-P2-02 routes + integration tests + SPEC.md — completed:
      2026-11-30 06:55

- [x] DEAL-P2-02 routes: 10 hono-routes (list/options/create/get/
      update/advance/win/lose/reopen/pipeline), mount `/opportunity`,
      update-route 409 pre-validation guard for `stage`/`leadId`
      (Lead LP2-02 pattern) — completed: 2026-11-30 06:40
- [x] DEAL-P2-02 OpenAPI + Orval client regenerated
      (`pnpm openapi:generate`, `pnpm api:generate` with
      VITE_API_URL=http://localhost:3000); both outputs are gitignored
      build artifacts — the spec carries `opportunityList`,
      `opportunityPipeline`, `winOpportunity` et al. — completed:
      2026-11-30 06:50
- [x] DEAL-P2-02 integration tests
      (`opportunity.routes.int.test.ts`: auth 401 on all 10 routes,
      outsider 403, entitlement 403 CRM_MODULE_DISABLED on writes with
      reads open, lifecycle, advance/win/lose/reopen, pipeline sums,
      404s, 409 stage/leadId, 422 validation, listing filters, options
      cursor, tenant isolation, convert-links-deal, delete-lead-blocked)
      — written, NOT run locally (no Docker/Postgres in this VM; the
      local `test:int` attempt needed an approval that timed out) —
      completed: 2026-11-30 06:45
- [x] DEAL-P2-01 service core (create/get/list/listOptions/update/
      delete, advance/win/lose/reopen/pipeline/linkConvertedParty,
      repository, mapper, rules, errors/error-map, permissions, types,
      deps, testing, SPEC.md) + Lead wiring (real `countOpportunities`,
      convert links deals before marking CONVERTED, dynamic import in
      lead deps to avoid a static cycle) — completed: 2026-11-30 06:38
- [x] Lead service spec: setup passes `FakeOpportunityLink`; new
      tests — convert links the party to open deals, delete refused when
      deals exist — completed: 2026-11-30 06:37

## Blocked

- (none)

## Decisions and Notes

- Permission-before-gate order (Lead precedent), contrary to SPEC §6.1
  / README rule 12 — recorded as deviation 2 in the deal PROGRESS.md.
- No DELETE route in v1 (SPEC §6.4 omits it); service `delete` exists
  and is unit-tested only — deviation 3.
- Money on the wire is a digit string of minor units (max 15 digits),
  DB bigint; DTO `amountMinor` is a string.
- `MoveStageSchema` accepts open stages only: advancing to WON/LOST
  is a 422 at the route layer, not a 409 (unit test corrected to match;
  the service rule is "nothing leaves a terminal stage, no same-stage
  move").
- Pipeline stage summaries are `totals: [{ currencyCode, amountMinor }]`
  (not `sums`/`totalAmountMinor`); sums are grouped by currency, never
  mixed. Board items are in stage order, newest first within a stage
  (createdAt desc, id desc — same as the Drizzle repository).
- Options cursor requires uuid ids: the unit-test cursor test failed
  until the fixture ids were real uuids (`decodeCursor` returns null
  for a non-uuid cursor and restarts at page 1).
- D-CRM-1/4/5/6/10 are OPEN; SPEC §14 safe v1 interims are used.
  DEAL-P2-03 (pipeline-stage resolution) is deferred unless D-CRM-1
  is approved — no code for it in this phase.
- Lead convert write order: Party created first, then
  `linkConvertedParty`, then mark CONVERTED (failure leaves the Lead
  QUALIFIED/retryable).
- Win validates the linked Party still has an active CUSTOMER role
  (re-checked under lock) and creates NO Sales document (asserted in
  the int test via the sales-orders list, total 0).
- P1 CI note: PR #298 head 7011f4d3 — Tests run 46366556656 had a
  flaky Web e2e failure (auth.e2e.ts `storedToken` navigation race,
  unrelated to CRM); re-dispatched run 46366559741 is all green
  (Web e2e / API integration / Platform API integration / Unit tests
  success). The stale failure still shows in the commit check-runs
  list alongside the green re-run.

## Modified Files

- `apps/server/src/api/modules/opportunity/` (new): service,
  repository, mapper, rules, types, permissions, errors, error-map,
  deps, testing, index, SPEC.md, this file, `__tests__/` (service +
  rules specs), `hono-routes/` (10 route files + index), int test.
- `apps/server/src/api/modules/lead/`: `lead.service.ts` (convert
  links deals), `lead.repository.ts` (real `countOpportunities`),
  `lead.types.ts` (`opportunities?` port), `lead/deps.ts` (dynamic
  import wiring), `lead/testing.ts` (`FakeOpportunityLink`),
  `lead/index.ts` (export), `__tests__/lead.service.spec.ts`.
- `apps/server/src/api/routes.ts`: mount `/opportunity`.

## Verification

- Server typecheck clean: 2026-11-30 06:43
  (`pnpm --filter @avuny/books-server typecheck`).
- Unit: opportunity service + rules specs, lead service + rules specs
  — 95 passed (4 files): 2026-11-30 06:43. Earlier run caught 2 test
  bugs (uuid cursor ids, pipeline order expectation) — fixed in the
  tests, not the code.
- `pnpm openapi:generate` + `pnpm api:generate`: clean, 2026-11-30
  06:50; new operationIds present in the generated spec/client.
- Integration test written but NOT run locally (no test DB in this VM;
  local `test:int` attempt needed an approval that timed out — do not
  retry without the user asking). CI is the verification path.
- Full server unit suite not re-run in this phase (P1 ran it: 1285
  pass, 12 pre-existing failures on clean dev).

## Next Steps

1. Commit DEAL-P2-01 (service + Lead wiring) and DEAL-P2-02 (routes +
   int test + SPEC.md + todo files) as separate atomic commits.
2. Push branch via PAT git-data API; return summary to the coordinator
   (no PR — coordinator opens it).
3. CI: re-dispatch both workflows, monitor to 7/7 green; the int test
   is the new coverage to watch.

## DEAL-P4 (branch `bot-005/crm-deal-p4`, base dev 569137ba) — completed 2026-11-30

- [x] DEAL-P4-01 reporting: contracts `PipelineReport{Query,Response}Schema` + aging-bucket constants + `report.*` en/ar keys; repository `report()` (closed counts + by-owner, avg WON size per currency, open deals with stage-entry time from the audit trail, `updated` excluded); service `report()` (permission `list:opportunity`, reads not module-gated, injectable `now`); route `GET /crm/pipeline/report` (`opportunityPipelineReport`); unit tests (service 5 new incl. range + owner scope, rules win-rate/bucket/days); int tests (report values, from/to + 422, audit-derived stage age via backdated createdAt).
- [x] DEAL-P4-02 disable/suspend + Sales-disabled: no new code (gate exists). `disableCrm`/`disableSales` helpers in `test-support/factories.ts`. Int tests: every write 403 `CRM_MODULE_DISABLED` while disabled, reads + data retained, re-enable restores the exact prior state; full deal flow with Sales disabled wins and creates no Sales document.
- [x] E2E `apps/web/e2e/specs/crm-deal.e2e.ts`: disabled journeys run as real tests (list empty + API 403, pipeline + report empty, Arabic/RTL empty state); full journeys are `test.fixme` until CRM is entitled (same tripwire as `crm-lead.e2e.ts`). Support helpers added: `createOpportunity`, `listOpportunities`, `advanceOpportunity`, `winOpportunity`, `loseOpportunity`, `listSalesOrders`, `copyLocale`.
- [x] Web report UI: `useOpportunityPipelineReportQuery` (+ invalidation on mutations), `pipeline-report.tsx` container + `pipeline-report-view.tsx` pure view, rendered above the board in `PipelineBoard`.
- [x] Server SPEC.md updated (OPP-REPORT, report method, P4 acceptance). CHANGELOG entry added.
- [x] Verification (local, 2026-11-30): contracts vitest 18/18; server unit opportunity specs 39/39; full server unit suite 1350 pass / 12 fail — the 12 are the pre-existing clean-dev failures (auth/otp crypto, geo routes, health), none in opportunity; server `tsc --noEmit` clean (after `pnpm install` fixed stale node_modules missing `fflate`); web typecheck clean; web opportunity vitest 47/47 (needs `VITE_API_URL` set locally — CI does not run web vitest). `test:int` + e2e NOT run locally (no Docker/Postgres in this VM) — CI is the verification path.
- [ ] P5 next: DEAL-AC9 named audit test, win-concurrency test, permission-matrix/tenant-isolation/concurrency deal coverage, TEST-PLAN/PROGRESS evidence (issue #237 comments; docs live on unmerged PR #231).

## Notes (P4)

- The working tree at branch-cut time carried the lead-p3 branch's
  uncommitted fixes (`resources.ts` duplicate lead import,
  `routeTree.gen.ts` stale leads routes). They are NOT in this PR:
  mid-session another agent checked the clone out to
  `bot-005/crm-lead-p3` (115eb363, LP3 rebase) and those fixes landed
  there. This branch was recovered with `git stash -u` → checkout
  `bot-005/crm-deal-p4` → `git stash pop`; the only pop conflict was
  `apps/web/e2e/support/api.ts` (lead-p3 had added lead/member
  helpers to it that dev lacks). Resolved by keeping only
  deal-scoped helpers in `api.ts` (`get`, `postNoBody`,
  `createOrganization`, opportunity + sales-orders helpers) and
  moving the lead/member arrange helpers into `crm-deal.e2e.ts` as
  locals, with a comment to switch to the shared ones once PR #249
  merges. `registerAccount` gained an optional `identifier` param
  (the viewer test must register the invited identifier).
- `pnpm lint` has no eslint config anywhere in the repo (pre-existing); CI does not run lint. Noted, not fixed here.
- Turbo server typecheck with `NODE_OPTIONS=--max-old-space-size=1400` aborted (exit 134, OOM); plain `tsc --noEmit` with 3000MB passes.

## CI fix (PR #326, head 190b64c3) — 2026-11-30

- Tests workflow failed twice (PR-triggered run 46419911589 + dispatched
  run 46419918402, same head): API integration tests + Web e2e tests
  failed; Unit, Platform API integration, Typecheck & build, Deploy +
  smoke all green. The log/artifact download needs a user approval that
  timed out, so the cause was diagnosed from the code (see below); the
  approval is still outstanding — the parent should surface it.
- Causes (all in the new P4 tests, not production code):
  1. Reporting from/to test queried May 2026 while the second win closed
     "now" (Nov 30) — won:0, expected won:1. Fix: backdate the second win
     into the period (2026-05-15) so the range selects exactly one win.
  2. Disable/re-enable test created a lead AFTER `disableCrm` — lead
     writes are module-gated too, so the arrange itself 403s. Fix: reuse
     the existing deal's `leadId` for the rejected create.
  3. E2E `getByText(empty.title)` (disabled list + Arabic) and
     `getByText(report.noClosedDeals)` (pipeline) hit Playwright strict
     mode: the DataTable renders the empty state twice (desktop + mobile)
     and the report card renders noClosedDeals twice (win-rate + average
     sections). Fix: `.first()`, matching the `crm-lead.e2e.ts` precedent.
- Fix commit: `fix(crm): correct P4 int/e2e test arranges (DEAL-P4-01/02)`.

- Rebase onto dev a6426323 (2026-11-30): lead #249/#251 merged; factories.ts
  conflict resolved by adopting dev's `setModuleOverride` helpers
  (`enableCrm`/`disableCrm`/`disableSales`); e2e `api.ts` conflict resolved
  by keeping dev's lead helpers + the deal opportunity/sales helpers.
  CI round 2 e2e failures (annotations): sidebar showed "Deals" while CRM
  disabled — production fix is `requiresModuleEnabled: true` on the
  opportunity sidebar entry (contracts registry); pipeline heading needs
  `exact: true`. Spec switched to the shared lead e2e helpers (locals
  deleted, #249 now merged).

## DEAL-P5 (branch `bot-005/crm-deal-p5`, stacked on P4) — in progress 2026-11-30

- [x] DEAL-P5-02 audit trail (DEAL-AC9): `describe("audit trail")` in
  `opportunity.routes.int.test.ts` — one row per mutation (create/update/
  advance x3/lose/reopen + the win path), actor/org/resource/resourceId
  asserted per row, transition metadata (`from`/`to`, `changedFields`),
  metadata holds ids/field names only (no title, no lost reason). No DELETE
  route in v1, so `opportunity.deleted` is service-unit-tested only.
- [x] DEAL-P5-02 concurrency: `describe("concurrency")` — two parallel
  wins, exactly one 200 + one 409 CRM_INVALID_TRANSITION; reconciliation
  (one WON row, one won_at, one `opportunity.won` audit row). Relies on
  the win service's re-check under row lock.
- [x] DEAL-P5-02 permission matrix: `describe("permission matrix")` with
  a local `memberWithPermissions` helper (dashboard role-matrix precedent,
  direct db inserts) — viewer (list+read) reads 200 incl. pipeline/report
  and gets 403 ROLE_PERMISSION_DENIED on every write; a member with no
  permissions gets 403 on every route.
- [x] DEAL-P5-01 full verify — completed 2026-11-30: server typecheck
  + web typecheck + unit green locally; test:int + e2e green in CI on
  the P5 PR head f1ef8811 (Tests + CI & Deploy runs all success, 7/7
  checks incl. API integration + Web e2e). Lint: no eslint config
  repo-wide (pre-existing gap, same as P4). Manual pass: create/edit/
  delete incl. blocking rules, search, tabs, pagination, empty state,
  forbidden user, Arabic/RTL are covered by the e2e journeys (disabled
  journeys run; full journeys fixme until CRM is entitled) + int tests;
  no live-browser manual pass was possible from this VM.

## Pipeline stage resolution (PIP-P2, issue #239) — completed 2026-11-30

- [x] PIP-P2-01 server rules: `canAdvance` / `canWin` / `canLose` / `canReopen` in `opportunity.rules.ts` derive open/terminal/closable checks from the contracts resolver (`resolveStage`, `isClosableStage`); the allowed-transition table is unchanged. Unknown stages now return `false` instead of throwing on table lookup.
- [x] PIP-P2-02 regression: `opportunity.rules.spec.ts` + `opportunity.service.spec.ts` 40/40 green locally, lifecycle tests unmodified (one new unknown-stage test). Int suite (`opportunity.routes.int.test.ts`) runs in CI on the PR branch — no Docker/Postgres in this VM.
- [x] PIP-P3 web wiring (same PR): `opportunity-transitions.ts` and `pipeline-columns.ts` use the resolver (`isOpenStage`, `isClosableStage`, `resolveStage`, `OPPORTUNITY_STAGE_ORDER` via `types.ts`); unknown stage offers no actions. Web unit 55/55 green locally (needs `VITE_API_URL` set); web typecheck clean after regenerating the Orval client (local generated client was stale — ignored file, CI regenerates); web eslint clean on touched files.
