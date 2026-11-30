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
