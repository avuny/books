# PROGRESS — Pipeline (Pipeline & Stages Configuration)

> **Status 2026-12-05:** Pipeline (#239): canonical stage resolution shipped via #357 (docs #351). Deal owns the pipeline endpoints (#308). The table below is the source for task detail; final acceptance is not re-verified here.

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 · 2026-11-29 · Status: Proposed |
| Issue | [#239](https://github.com/avuny/books/issues/239) — implementation tracker |
| Plan | [`IMPLEMENTATION-PLAN.md`](./IMPLEMENTATION-PLAN.md) · 2026-11-30 |
| Test plan | [`TEST-PLAN.md`](./TEST-PLAN.md) · reconciled to SPEC v0.1 (PIP-AC1–PIP-AC11) 2026-11-30 |
| Canonical spec | [`../crm/SPEC.md`](../crm/SPEC.md) v0.1 · 2026-11-29 · Status: Proposed |
| Shared rules | [`../README.md`](../README.md) — referenced, not copied |
| Deal (owns the pipeline endpoints) | [`../deal/`](../deal/) — issue #237, merged to `dev` |
| Last updated | 2026-11-30 |
| Current phase | **PIP-P4 — Verification and acceptance** |
| Tasks done | 10 / 11 |
| Gates passed | 4 / 5 |

> Created 2026-11-30 when SPEC §12's conditional trigger fired: D-CRM-1
> was decided (fixed seeded stages), so pipeline gained its own plan /
> progress / tests in this folder. Most pipeline behaviour was already
> built inside Deal P0–P5 (PRs #298, #308, #320, #326, #327, all merged
> to `dev`); this tracker records that as done with evidence and tracks
> only the remaining work: canonical stage resolution (DEAL-P2-03).
>
> Task structure: the IMPLEMENTATION-PLAN.md pipeline tasks exactly
> (PIP-P0-01..03, PIP-P1-01..02, PIP-P2-01..02, PIP-P3-01..02,
> PIP-P4-01..02 = 11 tasks, gates PIP-G0–PIP-G4). The decision log
> follows SPEC.md §14. Where the plan and the spec disagree, the
> canonical CRM spec wins — see Deviations.

## How to use this file

**Resume protocol (every session).** 1) Read the `AGENTS.md` files, SPEC.md
§0–§3 and the SPEC section of the current phase. 2) Read this file top to
bottom. 3) Continue at **Next action**.

**While working**

- Tick a task only when its *done when* is true **and** evidence is recorded
  (command + result, or file list) in the Verification log.
- After every task update *Tasks done*, *Gates passed*, *Last updated*, the
  Status board and **Next action**.
- A phase is complete only when its gate (PIP-G#) is fully ticked. Do not
  start the next phase before.
- Record every decision, deviation and blocker below. Never silently change
  SPEC.md; propose changes under *Deviations*.
- Never tick a test group as written or passing without running it.
- Pipeline adds no permission resource and no permission action in v1; it
  uses the `opportunity` resource. There is no probability field in v1.

Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action

> **PIP-P4-02** — Close-out: tick the #239 issue tasks and close #239
> with a completion comment (decision recorded, PRs merged,
> PIP-AC1–PIP-AC11 status) — only after PRs #351 and #357 are merged.
> Both PRs are 7/7 green on their rebased heads and await review/merge.

## Status board

| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| PIP-P0 | Decision record and verification | 3 / 3 | PIP-G0 | done |
| PIP-P1 | Contracts: canonical stage resolution | 2 / 2 | PIP-G1 | done |
| PIP-P2 | Server: wire lifecycle validation through the resolver | 2 / 2 | PIP-G2 | done |
| PIP-P3 | Web: wire the board through the resolver | 2 / 2 | PIP-G3 | done |
| PIP-P4 | Verification and acceptance | 1 / 2 | PIP-G4 | in progress (close-out after merge) |
| **Total** | | **10 / 11** | | |

---

## Tasks

### PIP-P0 — Decision record and verification · PLAN §4

| ID | Task | Done when | Status |
|---|---|---|---|
| PIP-P0-01 | Record D-CRM-1 as APPROVED (fixed seeded stages, decided 2026-11-30 by user instruction — logical decisions need no confirmation) in SPEC §14.1, in the PROGRESS.md decision log, and in the progress comment on issue #239 | All three records exist and agree | [x] |
| PIP-P0-02 | Confirm the SPEC §13 repository checks already answered by Deal P0–P5 (route prefix, module gate, audit mechanism) and confirm `crm_pipeline_stages` does not exist in code (grep evidence) | Each item answered in the decision log with file references | [x] |
| PIP-P0-03 | Create this folder's `IMPLEMENTATION-PLAN.md`, `PROGRESS.md`, and `TEST-PLAN.md`; map SPEC acceptance criteria PIP-AC1–PIP-AC11 into TEST-PLAN.md | Files exist; TEST-PLAN.md has one row per PIP-AC | [x] |

**Gate PIP-G0:** PIP-P0-01..PIP-P0-03 done; D-CRM-1 recorded as APPROVED;
SPEC §§1–3 read by the implementing agent and signed off in PROGRESS.md.

### PIP-P1 — Contracts: canonical stage resolution · PLAN §5

| ID | Task | Done when | Status |
|---|---|---|---|
| PIP-P1-01 | Contracts: one canonical stage-resolution module for the seeded stages — `resolveStage(value)` returning `{ stage, position 1–6, kind: "open" \| "terminal", isClosable }`, plus `isOpenStage`, `isTerminalStage`, `stageOrder` | Contracts build; module exported from `@avuny/contracts/opportunity` | [x] |
| PIP-P1-02 | Unit tests for the resolver: unknown stage rejected, positions 1–6, terminal kinds, `isClosable` only for `NEGOTIATION`, `stageOrder` matches `OPPORTUNITY_STAGES` | `pnpm --filter @avuny/contracts test` green, new tests passing | [x] |

**Gate PIP-G1:** resolver + tests green; no other contract surface changed.

### PIP-P2 — Server: wire lifecycle validation through the resolver · PLAN §6

| ID | Task | Done when | Status |
|---|---|---|---|
| PIP-P2-01 | Server rules: `canAdvance` / `canWin` / `canLose` / `canReopen` derive open/terminal/closable checks from the contracts resolver; unknown stages rejected instead of throwing | Rules spec green; behaviour identical (see PIP-P2-02) | [x] |
| PIP-P2-02 | Regression proof: existing `opportunity.service.spec.ts` lifecycle tests and `opportunity.routes.int.test.ts` lifecycle + pipeline tests pass unmodified | `pnpm --filter @avuny/books-server test` green; int suite green on the PR branch | [x] |

**Gate PIP-G2:** server lifecycle validation goes through the resolver;
all existing lifecycle/integration tests pass unmodified.

### PIP-P3 — Web: wire the board through the resolver · PLAN §7

| ID | Task | Done when | Status |
|---|---|---|---|
| PIP-P3-01 | Web: `opportunity-transitions.ts` and `pipeline-columns.ts` use the contracts resolver instead of local inline checks | Web typecheck green; existing web unit tests pass unmodified or extended only | [x] |
| PIP-P3-02 | Web tests: extend `opportunity-transitions.test.ts` / `pipeline-columns.test.ts` where the resolver adds signal (unknown stage offers no actions; columns follow `stageOrder`) | `pnpm --filter @avuny/books-web test` green | [x] |

**Gate PIP-G3:** board and detail actions derive from the resolver; the
server remains the authority.

### PIP-P4 — Verification and acceptance · PLAN §8

| ID | Task | Done when | Status |
|---|---|---|---|
| PIP-P4-01 | Full verify: `typecheck`, `lint`, contracts + server unit tests green; `pnpm --filter @avuny/books-server test:int` green; web unit tests green | All green with evidence in PROGRESS.md | [x] |
| PIP-P4-02 | Acceptance: every SPEC PIP-AC (§11) has a passing named test or code-inspection evidence; `TEST-PLAN.md` complete; tick DEAL-P2-03 in `../deal/PROGRESS.md` with evidence link; tick the #239 issue tasks and close #239 with a completion comment — only after its PRs are merged | PIP-AC1–PIP-AC11 all green/evidenced; #239 closed | [ ] |

**Gate PIP-G4:** PIP-AC1–PIP-AC11 green/evidenced; all gates PIP-G0–
PIP-G3 evidence linked in PROGRESS.md.

---

## Already done — inside Deal P0–P5 (do not redo)

| SPEC §12 anchor | Scope | Evidence |
|---|---|---|
| P3-01 | Opportunity service + lifecycle (`advance` / `win` / `lose` / `reopen`) | Deal PR #308 (DEAL-P2), merged to `dev`; `apps/server/src/api/modules/opportunity/opportunity.service.ts`, `__tests__/opportunity.service.spec.ts` lifecycle tests |
| P3-02 | Opportunity routes + `GET …/crm/pipeline` | Deal PR #308 (DEAL-P2), merged; `apps/server/src/api/modules/opportunity/hono-routes/pipeline.route.ts`, `opportunity.routes.int.test.ts` pipeline + lifecycle suites |
| P3-03 | `crm_pipeline_stages` migration, seeding, stage resolution | **Not created** — D-CRM-1 decided fixed seeded stages 2026-11-30. Stage resolution is PIP-P1–PIP-P3 (DEAL-P2-03). |
| P5-01 (web) | Pipeline board (kanban, drag-and-drop, stage history) | Deal PR #320 (DEAL-P3), merged; `apps/web/src/features/opportunity-module/lib/pipeline-columns.ts` (+ test), `apps/web/e2e/specs/crm-deal.e2e.ts` |
| P5-02 | Reporting (win rate, avg deal size, aging) + audit-trail visibility | Deal PRs #326/#327 (DEAL-P4/P5), merged; `opportunity.routes.int.test.ts` reporting + audit suites |

## Decision log

| ID | Decision (SPEC §14) | Status | Owner response · date |
|---|---|---|---|
| D-CRM-1 | Pipeline stages: fixed seeded stages, or per-organization configurable stages (`crm_pipeline_stages`)? | **APPROVED — fixed seeded stages** | Decided 2026-11-30 by user instruction (logical decisions need no confirmation). The safe v1 interim is the decision: the six `OpportunityStage` values in order, no table, no seed, no reference in v1. Recorded in pipeline SPEC §14.1 and in the progress comment on #239. |
| D-CRM-4 | Opportunity currency: org base currency only, or any currency with no conversion in v1? | OPEN | Safe v1 interim applies: store `currency_code` per deal, no FX, sums grouped by currency. |
| D-CRM-5 | Win handoff: manual handoff to Sales, or auto-create a Sales quote/order on win? | OPEN | Safe v1 interim applies: manual handoff only; a win creates no Sales document. |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? | OPEN | Safe v1 interim applies: single `owner_id` per deal. |
| D-CRM-10 | Quotations: estimate-only fields in CRM, or a separate sales-quotation module? | OPEN | Safe v1 interim applies: no quotation fields in CRM. |

### Repository checks (SPEC §13, confirmed via Deal P0–P5 implementation)

| # | Check | Finding | Source file |
|---|---|---|---|
| 1 | Route prefix / organization segment (§6.1) | `/organizations/{orgId}/crm/…`, `orgId` is a UUID path param | `apps/server/src/api/modules/opportunity/hono-routes/pipeline.route.ts`, `advance-opportunity.route.ts` |
| 2 | Module gate (`requireModule`) / registration | CRM routes are module-gated; `crm` registered (INV-CRM-1 closed by Deal P0–P2) | `apps/server/src/api/modules/opportunity/opportunity.service.ts` (`assertModuleEnabled`) |
| 3 | Audit mechanism (§3.3) | Activity-log entries written after commit with actor, org, record id, previous/new values; metadata ids and field names only | `opportunity.service.ts` lifecycle methods; `opportunity.routes.int.test.ts` > audit trail suite |
| 4 | `Result` / `fail` / `handleResult`, closure factories, `.js` imports, no `any` | Followed throughout the opportunity module | `apps/server/src/api/modules/opportunity/` |
| 5 | Web conventions: board in the Opportunities feature, `crm` locale namespace | Board lives in `features/opportunity-module/pipeline/`; copy in `@avuny/contracts` opportunity locales en/ar | `apps/web/src/features/opportunity-module/` |
| 6 | `crm_pipeline_stages` does not exist | No table, no seed, no reference in code — only comments/docs saying NOT created | `grep -rn crm_pipeline_stages packages/db/src/schema/crm/ apps/server/src/ packages/contracts/src/` → only `packages/db/src/schema/crm/crm-opportunities.ts:70` (comment) and `packages/db/src/schema/crm/crm.todo.md` |
| 7 | No probability field exists | No probability column, contract field, API field, or board column in code — only stale mentions in the superseded flat `docs/modules/crm/IMPLEMENTATION-PLAN.md` / `PROGRESS.md` drafts | `grep -rn probability packages/contracts/src/opportunity/ apps/server/src/api/modules/opportunity/ apps/web/src/features/opportunity-module/ packages/db/src/schema/crm/` → only `crm-opportunities.ts:69` (comment: "No probability field") |

## Deviations

None yet.

| # | Date | Section | Deviation | Reason | Approved by |
|---|---|---|---|---|---|
| — | — | — | — | — | — |

## Verification log

Newest first. One row per command run that proves a task, gate or suite.

| Date | Task | Command | Result |
|---|---|---|---|
| 2026-11-30 | PIP-P4-01 | CI on rebased heads (dev 9654a5b7): PR #351 head `47d3d78f` and PR #357 head `e9de4c4b` — 7 check-runs each | 7/7 green on both (5 success + Deploy/Smoke skipped). Rebased cleanly: dev moved 8 commits (platform/data-exchange/sidebar/sales-invoice work), no file overlap with pipeline files |
| 2026-11-30 | PIP-P1-01/02 | Contracts: `stage-resolution.ts` + `stage-resolution.test.ts`; `vitest run src/opportunity/` then full `vitest run`; `tsc --noEmit`; `eslint` | 24/24 opportunity tests, 560/560 contracts tests pass; typecheck + lint clean |
| 2026-11-30 | PIP-P2-01 | Server rules via resolver; `vitest run --project unit src/api/modules/opportunity/__tests__/opportunity.rules.spec.ts src/api/modules/opportunity/__tests__/opportunity.service.spec.ts` | 40/40 pass, lifecycle tests unmodified |
| 2026-11-30 | PIP-P2/PIP-P3 | Server typecheck `tsc -p tsconfig.json --noEmit` (exit 0, 0 errors); web `vitest run src/features/opportunity-module/` with `VITE_API_URL=http://localhost:3000` (55/55); web `tsc -b --noEmit` clean except pre-existing `e2e/specs/dashboard.e2e.ts` `@axe-core/playwright` errors (uninstalled dep, untouched file); web `eslint` on the 4 touched files clean; `prettier --check` fixed 2 files | Local verify green except int/e2e, which run in CI (no Docker/Postgres/Playwright in this VM) |
| 2026-11-30 | PIP-P0-02 | `grep -rn crm_pipeline_stages packages/db/src/schema/crm/ apps/server/src/ packages/contracts/src/` | Only a comment in `crm-opportunities.ts:70` and a todo note; no table, seed, or reference (PIP-AC9 evidence) |
| 2026-11-30 | PIP-P0-02 | `grep -rn probability packages/contracts/src/opportunity/ apps/server/src/api/modules/opportunity/ apps/web/src/features/opportunity-module/ packages/db/src/schema/crm/` | Only a comment in `crm-opportunities.ts:69`; no probability field anywhere in code (PIP-AC11 evidence) |
| 2026-11-30 | PIP-P0-01/03 | Created `docs/modules/crm/pipeline/{IMPLEMENTATION-PLAN,PROGRESS,TEST-PLAN}.md`; updated pipeline SPEC §14.1 (D-CRM-1 APPROVED) | Docs PR (branch `bot-005/crm-pipeline-docs`) |

## Commands

| Purpose | Command | Notes |
|---|---|---|
| Install | `pnpm install` | Root pnpm workspace |
| contracts: typecheck · lint · test · build | `pnpm --filter @avuny/contracts typecheck && pnpm --filter @avuny/contracts test && pnpm --filter @avuny/contracts build` | Vitest + tsc build |
| server: typecheck · lint · unit | `pnpm --filter @avuny/books-server test` | Hono server suite |
| server: integration | `pnpm --filter @avuny/books-server test:int` | Real app + real test DB |
| web: typecheck · lint · test | `pnpm --filter @avuny/books-web typecheck && pnpm --filter @avuny/books-web test` | Vite + Vitest |
| web: e2e | `pnpm --filter @avuny/books-web e2e` | Playwright browser suite |

## Acceptance checklist (SPEC §11 — PIP-AC1–PIP-AC11)

- [x] PIP-AC1 Six seeded stages in order; new Opportunity starts in `PROSPECTING` — covered by Deal P2 tests (see TEST-PLAN.md)
- [x] PIP-AC2 Forward/backward moves between open stages, audited — covered by Deal P2 tests
- [x] PIP-AC3 Win requires converted Party; `won_at` set — covered by Deal P2 tests
- [x] PIP-AC4 Lose requires a reason; `lost_reason` / `lost_at` recorded — covered by Deal P2 tests
- [x] PIP-AC5 `LOST` reopens to `NEGOTIATION`; `WON` never reopens — covered by Deal P2 tests
- [x] PIP-AC6 Generic `PATCH` stage rejected; only lifecycle endpoints change stage — covered by Deal P2 tests
- [x] PIP-AC7 `GET …/crm/pipeline` returns all six stages in order, sums grouped by stage and currency — covered by Deal P2/P4 tests
- [x] PIP-AC8 Tenant isolation: org A cannot see org B's pipeline data or move org B's deals — covered by Deal P2 tests
- [x] PIP-AC9 `crm_pipeline_stages` does not exist in v1 — grep evidence 2026-11-30 (see decision log #6)
- [x] PIP-AC10 Every stage change, win, loss, reopen audited with actor/org/record/previous/new — covered by Deal P5 tests
- [x] PIP-AC11 No probability field in v1 — grep evidence 2026-11-30 (see decision log #7)

> Note: the checklist above records the evidence already in `dev` from
> Deal P0–P5. PIP-P4-02 re-verifies the full set on the final pipeline
> PR branch before #239 is closed.
