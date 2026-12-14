# Opportunity (Deal) — contracts TODO (DEAL-P1, issue #237)

Task overview: DEAL-P1 contracts for the CRM Opportunity resource
(gate DEAL-G1). Branch: `bot-005/crm-deal-p1` (from dev b97dfeb5).
PR #298 open, NOT merged. Companion files:
`apps/server/src/api/modules/opportunity/opportunity.todo.md` (P2),
`packages/db/src/schema/crm/crm.todo.md` (P1-02),
`~/workspace/books-bot-005/crm-split/deal/{SPEC,IMPLEMENTATION-PLAN,TEST-PLAN}.md`.
Do NOT merge, do NOT push to dev/main.

## Pending

- [ ] Contracts `SPEC.md` for opportunity (Lead has
      `packages/contracts/src/lead/SPEC.md`); the canonical business spec
      is `docs/modules/crm/deal/SPEC.md` on PR #231 — recorded as a gap
      in the server SPEC.md §E.

## In Progress

(none — P1 complete)

## Completed

- [x] DEAL-P1-01 contracts: `packages/contracts/src/opportunity/`
      (constants, errors — 9 codes, schemas — Create/Update/MoveStage/
      Lose, DTOs, list/options queries, pipeline board shapes; locales
      en/ar; constants/schemas/locales tests) + root `src/index.ts` and
      `package.json` `./opportunity` export — completed: 2026-11-30
- [x] DEAL-P1-02 DB table (see `packages/db/src/schema/crm/crm.todo.md`
      for the migration note): `crm_opportunities` + migration 0055,
      generated via drizzle-kit, SQL read in full (creates ONLY
      `crm_opportunities`), NOT applied locally — completed: 2026-11-30
- [x] DEAL-P1-03 registry: `opportunity` entry in
      `packages/contracts/src/modules/registry.ts` (product `crm`, sidebar
      group `crm`, icon `target`, path `/crm/opportunities`; actions
      list/create/read/update/delete + `win`/`lose` (permission + events)
  - `advance`/`reopen` (event-only)); Viewer gets
    `allow("opportunity","list")`; role locales en/ar gained
    `labels.resources.opportunity` and `labels.actions.win`/`lose`;
    server sidebar permission map gained `opportunity: "opportunity"`;
    CHANGELOG Unreleased entry — completed: 2026-11-30

## Blocked

- (none)

## Decisions and Notes

- Money on the wire is a digit string of minor units (max 15 digits),
  DB bigint; DTO `amountMinor` is a string.
- Update schema has NO stage/leadId field (DEAL-R6/R2); stage changes
  only via advance/win/lose/reopen.
- D-CRM-1/4/5/6/10 are OPEN; SPEC §14 safe v1 interims are used.
  No probability field in v1. Win creates no Sales document.
- Permissions are plain text derived from the registry (NOT pgEnums —
  verified against the 0054 snapshot and `role_permissions` text
  columns; the contracts/db AGENTS.md lines claiming
  `permission_resource`/`permission_action` enums are stale).

## Modified Files

- `packages/contracts/src/opportunity/` (new): constants, errors,
  schemas, locales/{en,ar}.json, index, tests.
- `packages/contracts/src/modules/registry.ts`,
  `packages/contracts/src/role/system-roles.ts`,
  `packages/contracts/src/role/locales/{en,ar}.json`,
  `packages/contracts/src/index.ts`, `packages/contracts/package.json`.
- `packages/db/src/schema/crm/crm-opportunities.ts`,
  `packages/db/src/schema/crm/relations.ts`,
  `packages/db/src/schema/crm/index.ts`,
  `packages/db/drizzle/0055_crm_opportunities.sql` + journal.
- `apps/server/src/api/intl/locales/opportunity/{en,ar}.json` +
  regenerated `i18next.ts`/`i18next.d.ts`.
- `apps/server/src/api/modules/sidebar/sidebar.permission-map.ts`.
- `CHANGELOG.md`.

## Verification

- Contracts build + typecheck clean, 481 tests pass (64 files):
  2026-11-30.
- db typecheck + build clean; server typecheck clean; targeted
  CRM-adjacent suites 84/84 (module-deps, registry spec, lead service
  spec 57, sidebar 18): 2026-11-30.
- Full server unit suite: 1285 pass, 12 fail — all 12 pre-existing on
  clean dev (verified via `git stash -u`): 2026-11-30.
- CI on PR #298 head 7011f4d3: Tests run 46366556656 had a flaky Web
  e2e failure (auth.e2e.ts `storedToken` navigation race, unrelated
  to CRM — log-verified); re-dispatched run 46366559741 is all green
  (Web e2e / API integration / Platform API integration / Unit tests
  success). CI & Deploy runs 46366563036 / 46366556662 success.

## Next Steps

1. PR #298 awaits review/merge (another bot merges on green CI).
2. DEAL-P2 (server) is on `bot-005/crm-deal-p2`, stacked on the P1 head.

## DEAL-P4 (branch `bot-005/crm-deal-p4`) — completed 2026-11-30

- [x] DEAL-P4-01 contracts: `PIPELINE_REPORT_AGING_BUCKETS` ("0-7","8-30","31-90","90+") + `PipelineReport{Query,Response}Schema`, `PipelineReportWinRateSchema`, `PipelineReportOwnerWinRateSchema`, `PipelineReportAverageDealSizeSchema`, `PipelineReportAgingBucketSchema` in `schemas.ts`; `report.*` keys in `locales/{en,ar}.json` (key sets equal, incl. `buckets`); schema tests (query range refine, response shape, bad bucket/rate rejected).
- [x] Verification: `pnpm --filter @avuny/contracts exec vitest run src/opportunity/` 18/18 green (2026-11-30).
- [x] DEAL-P4 follow-up: `requiresModuleEnabled: true` on the opportunity sidebar entry (`registry.ts`) — CI showed the "Deals" nav link while CRM was disabled (DEAL-AC7); the lead entry already had the flag. Registry diff is one line; the file already fails `prettier --check` on dev (over-long SIDEBAR_GROUPS lines), left as-is to keep the diff scoped.

## Pipeline stage resolution (PIP-P1, issue #239) — completed 2026-11-30

- [x] PIP-P1-01 contracts: `stage-resolution.ts` — `resolveStage(value)` → `{ stage, position 1–6, kind: "open" | "terminal", isClosable }` (null for unknown), `isOpenStage`, `isTerminalStage`, `isClosableStage`, `OPPORTUNITY_STAGE_ORDER` (= `OPPORTUNITY_STAGES`); exported from `index.ts`. No new stage values, no new error codes, no probability. D-CRM-1 decided fixed seeded stages 2026-11-30.
- [x] PIP-P1-02 tests: `stage-resolution.test.ts` (6 tests: positions/order, metadata, unknown rejection, kinds, closable only NEGOTIATION).
- [x] Verification: `vitest run src/opportunity/` 24/24; full contracts `vitest run` 560/560; `tsc --noEmit` clean; `eslint` clean; `prettier --check` clean; build (`tsx ./scripts/generate-barrel.ts && tsc -p tsconfig.build.json`) clean, no barrel diff.
