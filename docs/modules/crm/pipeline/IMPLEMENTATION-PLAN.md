# Implementation plan — Pipeline (Pipeline & Stages Configuration)

> Source spec: [`SPEC.md`](./SPEC.md) v0.1 · 2026-11-29 · Status: Proposed
> Canonical spec: [`../crm/SPEC.md`](../crm/SPEC.md) v0.1 (the spec wins over
> this plan; log any deviation in [`PROGRESS.md`](./PROGRESS.md)).
> Shared rules: [`../README.md`](../README.md) — referenced, not copied.
> Deal plan (owns the pipeline endpoints): [`../deal/IMPLEMENTATION-PLAN.md`](../deal/IMPLEMENTATION-PLAN.md).
> Progress and resume point: [`PROGRESS.md`](./PROGRESS.md).
> Tests: [`TEST-PLAN.md`](./TEST-PLAN.md).
> Status: proposed · Owner: Avuny-Bot-005 · Date: 2026-11-30

## 0. Why this plan exists now

Pipeline SPEC §12 fires its conditional trigger only when D-CRM-1 is
approved. D-CRM-1 was decided 2026-11-30 — **fixed seeded stages** (see
SPEC §14.1 and [`PROGRESS.md`](./PROGRESS.md) decision log). The approved
outcome is the safe v1 interim itself, so the conditional
`crm_pipeline_stages` table (§5.2) is **not** created, seeded, or
referenced in v1, and there is no stage CRUD / reorder / settings UI.

Most pipeline behaviour was already built inside Deal P0–P5 (PRs #298,
#308, #320, #326, #327, all merged to `dev`): the pipeline board
endpoint, the board UI, the lifecycle endpoints, reporting, and audit.
This plan therefore does **not** re-plan that work. It records what is
already done (with evidence), and plans the one remaining item:
**canonical stage resolution** — DEAL-P2-03, the deferred item from the
deal plan — a single contracts-first resolver for the seeded stages that
the server lifecycle validation and the web board both use instead of
scattered inline checks.

## 1. What Pipeline is — and is not

Pipeline is the stage model and board view over Opportunities: six fixed
seeded stages in order, the transition rules, the board payload
(`GET /organizations/{orgId}/crm/pipeline`), the kanban board, and
pipeline reporting. It does **not** own Opportunity creation, fields, or
ownership (see `../deal/`), Lead lifecycle (`../lead/`), or Activities
(`../activity/`). It adds **no** permission resource and **no** permission
action in v1; pipeline actions use the `opportunity` resource. There is
**no probability field** in v1 (SPEC §2.3).

## 2. How an agent executes this plan

1. Read root `AGENTS.md`, `.agents/workflows/new-module.md`, then SPEC
   sections 1 to 3. Do the new-module phases **in order**; each phase ends
   with a gate. A phase ends only when its gate is fully ticked with
   evidence.
2. PIP-P0 first: confirm D-CRM-1 is recorded as APPROVED with the fixed
   seeded stages outcome, and confirm the §13 repository checks already
   answered by Deal P0 (route prefix, module gate, audit mechanism).
3. Then PIP-P1 to PIP-P4 in order. Contracts first
   (`packages/contracts`), then server, then web. Copy in locales
   (en, ar) — this work adds no user-facing strings, so no locale change
   is expected; if one appears, update both files together.
4. Every task: follow `.agents/rules/*` and the canonical module pattern
   in `apps/server/src/api/modules/party`. Behaviour MUST stay identical
   — the resolver consolidates existing checks, it does not change what
   is allowed.
5. Tests follow `docs/TESTING-PLAN.md` section 4. Fill `TEST-PLAN.md`
   from the SPEC acceptance criteria (§11, PIP-AC1–PIP-AC11).
6. **Commit per task** (`docs/GIT.md`, Conventional Commits). Push to a
   **feature branch off `dev`**. **Never merge to `main`. No self-merge**:
   open a PR to `dev` and wait for review.
7. Add a `CHANGELOG.md` entry under `Unreleased` for every user-visible
   change. This work changes no user-visible behaviour, so no CHANGELOG
   entry is expected; record that explicitly in PROGRESS.md.
8. Money is bigint minor units; every tenant row carries non-null
   `organization_id`; every route is org-scoped
   (`/organizations/{orgId}/...`); services return `Result` (`ok` /
   `fail`); errors are `UPPER_SNAKE` codes in `@avuny/contracts`.

## 3. Decisions

| ID | Decision | Status |
|---|---|---|
| D-CRM-1 | Pipeline stages: fixed seeded stages, or per-organization configurable stages (`crm_pipeline_stages`)? | **APPROVED 2026-11-30 — fixed seeded stages.** No table, no seed, no reference in v1. Recorded in SPEC §14.1 and PROGRESS.md. |
| D-CRM-4 | Opportunity currency: org base currency only, or any currency with no conversion in v1? | OPEN — safe v1 interim applies: store `currency_code` per deal, no FX, sums grouped by currency. Pipeline sums are grouped by currency either way. |
| D-CRM-5 | Win handoff: manual handoff to Sales, or auto-create a Sales quote/order on win? | OPEN — safe v1 interim applies: manual handoff only; a win creates no Sales document (§9). |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? | OPEN — safe v1 interim applies: single `owner_id` per deal. The board shows it; pipeline adds no assignment. |
| D-CRM-10 | Quotations: estimate-only fields in CRM, or a separate sales-quotation module? | OPEN — safe v1 interim applies: no quotation fields in CRM. |

Only D-CRM-1 is decided here. Do not silently decide anything else; if a
genuinely open choice appears, pick the SPEC interim and record it.

## 4. Phase PIP-P0 — Decision record and verification

Dependencies: none. Files to touch: `pipeline/SPEC.md`,
`pipeline/PROGRESS.md`, `pipeline/TEST-PLAN.md`.

| ID | Task | Done when | Status |
|---|---|---|---|
| PIP-P0-01 | Record D-CRM-1 as APPROVED (fixed seeded stages, decided 2026-11-30 by user instruction — logical decisions need no confirmation) in SPEC §14.1, in the PROGRESS.md decision log, and in the progress comment on issue #239 | All three records exist and agree | [x] |
| PIP-P0-02 | Confirm the SPEC §13 repository checks already answered by Deal P0–P5 (route prefix `/organizations/{orgId}/crm/…`, module gate, audit mechanism, `Result` / `fail` / `handleResult` pattern, web board conventions) and confirm `crm_pipeline_stages` does not exist in code (grep evidence) | Each item answered in the PROGRESS decision log with file references | [x] |
| PIP-P0-03 | Create this folder's `IMPLEMENTATION-PLAN.md`, `PROGRESS.md`, and `TEST-PLAN.md`; map SPEC acceptance criteria PIP-AC1–PIP-AC11 into TEST-PLAN.md | Files exist; TEST-PLAN.md has one row per PIP-AC | [x] |

**Gate PIP-G0:** PIP-P0-01..PIP-P0-03 done; D-CRM-1 recorded as APPROVED;
SPEC §§1–3 read by the implementing agent and signed off in PROGRESS.md.

## 5. Phase PIP-P1 — Contracts: canonical stage resolution

Dependencies: PIP-G0. Files to touch:
`packages/contracts/src/opportunity/stage-resolution.ts`,
`packages/contracts/src/opportunity/stage-resolution.test.ts`,
`packages/contracts/src/opportunity/index.ts`.

| ID | Task | Done when | Status |
|---|---|---|---|
| PIP-P1-01 | Contracts: one canonical stage-resolution module for the seeded stages — `resolveStage(value)` returning stage metadata `{ stage, position 1–6, kind: "open" \| "terminal", isClosable }`, plus `isOpenStage`, `isTerminalStage`, and `stageOrder` (the seeded order). Derived from `OPPORTUNITY_STAGES` / `OPPORTUNITY_OPEN_STAGES` / `OPPORTUNITY_CLOSABLE_STAGE` in `constants.ts`; no new stage values, no new error codes, no probability | Contracts build; module exported from `@avuny/contracts/opportunity` | [ ] |
| PIP-P1-02 | Unit tests for the resolver: unknown stage rejected (`null`), positions 1–6 in seeded order, terminal kinds (`WON`, `LOST`), `isClosable` true only for `NEGOTIATION`, `stageOrder` matches `OPPORTUNITY_STAGES` | `pnpm --filter @avuny/contracts test` green, new tests passing | [ ] |

**Gate PIP-G1:** resolver + tests green; no other contract surface changed.

## 6. Phase PIP-P2 — Server: wire lifecycle validation through the resolver

Dependencies: PIP-G1. Files to touch:
`apps/server/src/api/modules/opportunity/opportunity.rules.ts`,
`apps/server/src/api/modules/opportunity/__tests__/opportunity.rules.spec.ts`
(extend), `opportunity.service.ts` only if a call site needs the resolver
to keep behaviour identical.

| ID | Task | Done when | Status |
|---|---|---|---|
| PIP-P2-01 | Server rules: `canAdvance` / `canWin` / `canLose` / `canReopen` derive their open/terminal/closable checks from the contracts resolver instead of hardcoded stage comparisons; unknown stages are rejected (return `false`) instead of throwing. The allowed-transition table itself is unchanged | Rules spec green; behaviour identical (see PIP-P2-02) | [ ] |
| PIP-P2-02 | Regression proof: existing `opportunity.service.spec.ts` lifecycle tests and `opportunity.routes.int.test.ts` lifecycle + pipeline tests pass unmodified (no test weakened to pass) | `pnpm --filter @avuny/books-server test` green; int suite green on the PR branch | [ ] |

**Gate PIP-G2:** server lifecycle validation goes through the resolver;
all existing lifecycle/integration tests pass unmodified.

> ⚠ SPEC note: `crm_pipeline_stages` (SPEC §12 P3-03) exists **only if
> D-CRM-1 approved per-organization configurability**. D-CRM-1 was
> decided the other way (fixed seeded stages), so P3-03 is closed as
> **not created** — see PROGRESS.md decision log. Stage resolution in
> v1 validates against the seeded enum only (SPEC §5.1).

## 7. Phase PIP-P3 — Web: wire the board through the resolver

Dependencies: PIP-G1 (PIP-G2 not required — web and server wire
independently through the same contracts module). Files to touch:
`apps/web/src/features/opportunity-module/lib/opportunity-transitions.ts`,
`apps/web/src/features/opportunity-module/lib/pipeline-columns.ts`, their
tests, and `types.ts` re-exports if the feature barrel needs them.

| ID | Task | Done when | Status |
|---|---|---|---|
| PIP-P3-01 | Web: `allowedOpportunityActions` / `isOpenStage` in `opportunity-transitions.ts` and the column builder in `pipeline-columns.ts` use the contracts resolver (`resolveStage`, `isOpenStage`, `isClosableStage`, `stageOrder`) instead of local inline checks (`OPPORTUNITY_OPEN_STAGES.includes`, `stage === "LOST"`, `OPPORTUNITY_STAGES.map`) | Web typecheck green; existing web unit tests pass unmodified or extended only | [ ] |
| PIP-P3-02 | Web tests: extend `opportunity-transitions.test.ts` / `pipeline-columns.test.ts` where the resolver adds signal (unknown stage offers no actions; columns follow `stageOrder`) | `pnpm --filter @avuny/books-web test` green | [ ] |

**Gate PIP-G3:** board and detail actions derive from the resolver; the
server remains the authority (UI hiding is cosmetic only).

## 8. Phase PIP-P4 — Verification and acceptance

Dependencies: PIP-G2, PIP-G3. Files to touch: `pipeline/PROGRESS.md`,
`pipeline/TEST-PLAN.md`, `../deal/PROGRESS.md` (DEAL-P2-03 tick).

| ID | Task | Done when | Status |
|---|---|---|---|
| PIP-P4-01 | Full verify: `typecheck`, `lint`, contracts + server unit tests green; `pnpm --filter @avuny/books-server test:int` green (test DB up); web unit tests green | All green with evidence in PROGRESS.md | [ ] |
| PIP-P4-02 | Acceptance: every SPEC PIP-AC (§11) has a passing named test or code-inspection evidence (PIP-AC9, PIP-AC11); `TEST-PLAN.md` complete; tick DEAL-P2-03 in `../deal/PROGRESS.md` with evidence link; tick the #239 issue tasks and close #239 with a completion comment (decision recorded, PRs merged, PIP-AC1–PIP-AC11 status) — only after its PRs are merged | PIP-AC1–PIP-AC11 all green/evidenced; #239 closed | [ ] |

**Gate PIP-G4:** PIP-AC1–PIP-AC11 green/evidenced; all gates PIP-G0–
PIP-G3 evidence linked in PROGRESS.md. The module is ready for review —
**not** for self-merge.

## 9. Already done — inside Deal P0–P5 (do not redo)

Recorded here so a reader does not re-plan them; evidence lives in the
deal PROGRESS.md / TEST-PLAN.md and the merged PRs.

| SPEC §12 anchor | Scope | Evidence |
|---|---|---|
| P3-01 | Opportunity service + lifecycle: `advanceOpportunity`, `winOpportunity`, `loseOpportunity`, `reopenOpportunity` | Deal PR #308 (DEAL-P2), merged to `dev`; `opportunity.service.spec.ts` lifecycle tests |
| P3-02 | Opportunity routes + `GET …/crm/pipeline` | Deal PR #308 (DEAL-P2), merged; `opportunity.routes.int.test.ts` pipeline + lifecycle suites |
| P3-03 | `crm_pipeline_stages` migration, seeding, stage resolution | **Not created** — D-CRM-1 decided fixed seeded stages 2026-11-30. Stage resolution is PIP-P1–PIP-P3 of this plan (DEAL-P2-03). |
| P5-01 (web) | Pipeline board (kanban, drag-and-drop, stage history) | Deal PR #320 (DEAL-P3), merged; `pipeline-columns.test.ts`, `crm-deal.e2e.ts` |
| P5-02 | Reporting (win rate, avg deal size, aging) + audit-trail visibility | Deal PRs #326/#327 (DEAL-P4/P5), merged; `opportunity.routes.int.test.ts` reporting + audit suites |

## 10. Acceptance criteria (map to TEST-PLAN.md)

SPEC §11 defines PIP-AC1–PIP-AC11. Short form here; TEST-PLAN.md maps
each to tests.

| ID | Criterion (SPEC §11) |
|---|---|
| PIP-AC1 | Exactly the six seeded stages in order; a new Opportunity starts in `PROSPECTING`. |
| PIP-AC2 | Forward and backward moves between open stages; each move audited with actor, organization, previous and new stage. |
| PIP-AC3 | `NEGOTIATION` without a converted Party cannot be won (`CRM_WIN_REQUIRES_CONVERTED_PARTY`, 409); after conversion it can, and `won_at` is set. |
| PIP-AC4 | Losing without a reason is rejected (`CRM_LOST_REASON_REQUIRED`, 422); with a reason it succeeds and records `lost_reason` and `lost_at`. |
| PIP-AC5 | `LOST` reopens to `NEGOTIATION` (clearing `lost_reason` / `lost_at`); `WON` cannot be reopened (`CRM_INVALID_TRANSITION`). |
| PIP-AC6 | Generic `PATCH` supplying a stage field is rejected (`CRM_INVALID_TRANSITION`, 409); only lifecycle endpoints change stage. |
| PIP-AC7 | `GET …/crm/pipeline` returns all six stages in order with counts and sums grouped by stage **and** currency; sums never mixed across currencies. |
| PIP-AC8 | Org A cannot see org B's pipeline data or move org B's Opportunities (404 / empty). |
| PIP-AC9 | `crm_pipeline_stages` does not exist in v1: no table, no seed, no reference. |
| PIP-AC10 | Every stage change, win, loss, and reopen writes an audit entry with actor, organization, record id, previous and new values, and timestamp; audit metadata contains ids and field names only. |
| PIP-AC11 | No probability field ships in v1: no probability column, contract field, API field, or board column. |

## 11. Risks and non-goals

- **Resolver drift:** a second stage model in the web or server would
  silently disagree with the contracts one. Mitigation: exactly one
  resolver (PIP-P1); server rules and web lib both import it; no local
  stage-kind checks remain in the wired files.
- **Behaviour change disguised as refactor:** the resolver must not
  change what is allowed. Mitigation: PIP-P2-02 — existing lifecycle
  and integration tests pass unmodified.
- **Non-goals:** per-organization stages (D-CRM-1 decided against, v1),
  stage CRUD / reorder / settings UI, probability / weighted pipeline,
  quoting, Sales documents on win, stage automation. If any is
  requested, write a new SPEC section and a new phase — do not bolt it
  onto PIP-P1–PIP-P4.

---

*Avuny-Bot-005 · 2026-11-30 · Branch off `dev`, PR to `dev`, never to `main`, no self-merge.*
