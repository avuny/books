# Opportunity (Deal) web — TODO

## Task Overview

Implement DEAL-P3 web (issue #237) on branch `bot-005/crm-deal-p3` off `dev`
(d0b00771, contains merged DEAL-P1 #298 and DEAL-P2 #308): deal list,
pipeline (kanban) board with drag/confirm stage move, deal detail with stage
history, create/edit forms, routes, en/ar strings, CHANGELOG. No delete UI:
P2 shipped no DELETE route (service method exists, no endpoint). No audit
read endpoint exists: stage history is built from the deal record (lead
precedent). Sidebar entry already in the registry (P1); nav appears once the
routes exist. Small reviewable PR to `dev`, no self-merge.

## Pending

- [ ] Open PR to `dev`, dispatch CI workflows if the push does not trigger them, verify green
- [ ] Post progress comment on issue #237

## In Progress

- [ ] Integration: root barrel, routes, routeTree, CHANGELOG — started: 2026-11-30 11:03

## Completed

- [x] Forms / list / board / details — 4 subagents, all landed 2026-11-30 11:01
- [x] Integration fixes: Advance dialog `initialStage` prop (board drop target pre-selected); dead `pipeline.move.*` locale keys removed; date-only `formatDateOnly` (UTC) helper for expected close dates in list/board/detail; list create button gated on `canCreate` — completed: 2026-11-30 11:03
- [x] `pnpm --filter @avuny/contracts build` to refresh dist types after locale edits (barrel/exports unchanged) — completed: 2026-11-30 11:05
- [x] Typecheck fixes: `useListOrganizationUsers` import; `useGetParty` needs `{ role: "CUSTOMER" }` params — completed: 2026-11-30 11:05
- [x] Verify: web typecheck green; web vitest 70 files / 324 tests green; contracts vitest 67 files / 498 tests green; opportunity-module vitest 47 green; eslint clean; prettier clean; vite build green (routeTree regenerated) — completed: 2026-11-30 11:13

- [x] Foundation: types + opportunity-api + lib (money/transitions/permissions/labels) + stage badge + tests (26 tests green) — completed: 2026-11-30 10:45
- [x] Branch `bot-005/crm-deal-p3` from `origin/dev` d0b00771 — completed: 2026-11-30 10:37
- [x] Hooks inspected: `core.hooksPath` is `/dev/null`, no `.husky/`, no non-sample executables in `.git/hooks/` — completed: 2026-11-30 10:20
- [x] Deal SPEC / IMPLEMENTATION-PLAN / PROGRESS read (PR #231 branch `origin/bot-005/crm-split-modules`); repo + web AGENTS.md, `.agents/rules/`, web-feature-module skill §17 read — completed: 2026-11-30 10:37
- [x] Contracts locale keys added for P3 UI (`advance`, `reopen`, `details.*`, `labels.unknown*`, `win.requiresParty`, `list.pipelineLink`, `pipeline.back`, amount placeholder → decimal) in en + ar, parity + placeholder checks pass; `pipeline.move.*` added then removed as dead copy (the Advance dialog is the move confirmation) — completed: 2026-11-30 10:37
- [x] Contracts opportunity locales test green (3 tests) — completed: 2026-11-30 10:37

## Blocked

- [ ] None

## Decisions and Notes

- Routes follow the Lead P3 precedent (`routes/organization/$orgId/crm/leads/`):
  `/crm/opportunities/`, `/crm/opportunities/$opportunityId`, `/crm/pipeline`.
  The IMPLEMENTATION-PLAN §7 route sketch (`$orgId/opportunities/…`) conflicts
  with the lead precedent; the lead layout wins (CRM group under `$orgId/crm/`).
- Stage moves go only through `advance` / `win` / `lose` / `reopen` — never a
  generic PATCH stage (DEAL-R6). Dragging a board card to WON/LOST is not a
  drop target; Win/Lose are explicit buttons.
- Win requires `party_id` (DEAL-R5). The Win button is disabled with a hint
  when the deal has no party; the server still enforces it (409).
- Delete: no route in P2, so no delete UI in P3. The `delete` locale keys
  exist for a future phase.
- `sync:i18n --check` already fails on `dev` (missing `lead`,
  `inventory-costing`, `opportunity` namespaces). Running `sync:i18n` fixes
  all drift; the `lead` registration is a side effect, not P3 scope.
- Opportunity locale files were minified single-line JSON on `dev` (P1);
  reformatted to prettier 2-space (lead/party convention) as part of the
  key additions.
- Money: decimal input in forms, converted to minor units with pure string
  math (`lib/money.ts`, sales-order precedent). Display via
  `formatMinorAmount`. Never floats.
- Lead/owner names in list/board resolve from first-page options (limit 50)
  with a localized "unknown" fallback (lead-module `useMemberNames`
  precedent); the detail page loads the lead/party by id.

## Modified Files

- `packages/contracts/src/opportunity/locales/en.json` — P3 UI keys
- `packages/contracts/src/opportunity/locales/ar.json` — P3 UI keys (same keys)
- `apps/web/src/features/opportunity-module/*` — new feature (this folder)

## Verification

- `pnpm --filter @avuny/contracts exec vitest run src/opportunity/locales.test.ts` — 3 passed (2026-11-30)
- `pnpm exec prettier --check` on both opportunity locale files — pass

## Next Steps

1. Finish foundation (types, opportunity-api, lib, badge), then fan out
   forms / list / board / details to subagents with disjoint file sets.
2. Wire barrels, routes, `sync:i18n`, CHANGELOG; run web typecheck + lint + tests.
3. Commit, push, open PR, dispatch CI if needed, comment on #237.

## DEAL-P4 (branch `bot-005/crm-deal-p4`) — completed 2026-11-30

- [x] DEAL-P4-01 web report: `useOpportunityPipelineReportQuery` in `opportunity-api.ts` (report query key invalidated on mutations); `pipeline/pipeline-report.tsx` container + `pipeline/pipeline-report-view.tsx` pure view (win rate %, closed counts, per-currency average sizes, aging by age + by stage); rendered above the board in `PipelineBoard`; `report.*` copy from the contracts `opportunity` namespace (en + ar).
- [x] E2E `apps/web/e2e/specs/crm-deal.e2e.ts` (see server todo for the journey list); support helpers in `e2e/support/api.ts` + `copyLocale` in `e2e/support/copy.ts`.
- [x] Verification: web typecheck clean (covers e2e/); opportunity vitest 47/47 with `VITE_API_URL=http://localhost:3000` (without it the `opportunity-api.test.ts` suite fails to import — pre-existing local-only quirk, CI does not run web vitest). e2e NOT run locally (no Docker/test DB in this VM) — CI is the verification path.

## DEAL-P5 (branch `bot-005/crm-deal-p5`, stacked on P4) — in progress 2026-11-30

- [x] Pipeline board unit test: the board view has no DOM test setup in
  this app (no @testing-library/jsdom; all web vitest is pure functions),
  so the pure column/drop logic was extracted from the container into
  `lib/pipeline-columns.ts` (`buildPipelineColumns`,
  `resolveDropTarget`) with `pipeline-columns.test.ts` — column order,
  counts + per-currency totals from server summaries, cards grouped per
  stage, empty stages, drop guards (permission / unknown deal / same
  stage). The container (`pipeline-board.tsx`) now calls the helpers with
  identical behavior. View rendering itself is covered by the e2e board
  journeys (fixme until CRM is entitled).
- [x] Verification: opportunity-module vitest 8 files / 54 tests green
  (2026-11-30, `VITE_API_URL=http://localhost:3000`); web typecheck clean.
