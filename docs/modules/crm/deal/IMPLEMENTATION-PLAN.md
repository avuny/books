# Implementation plan — Deals (Opportunities)

> Source spec: [`SPEC.md`](./SPEC.md) v0.1 · 2026-11-29 · Status: Proposed
> Canonical spec: [`../crm/SPEC.md`](../crm/SPEC.md) v0.1 (the spec wins over
> this plan; log any deviation in [`PROGRESS.md`](./PROGRESS.md)).
> Shared rules: [`../README.md`](../README.md) — referenced, not copied.
> Pipeline configurability: [`../pipeline/SPEC.md`](../pipeline/SPEC.md) —
> owned there, not in this plan.
> Progress and resume point: [`PROGRESS.md`](./PROGRESS.md).
> Tests: [`TEST-PLAN.md`](./TEST-PLAN.md).
> Status: proposed · Owner: Avuny-Bot-005 · Date: 29 Nov 2026

## 1. What Deals are — and are not

Deals are the CRM opportunity slice: one Lead → one or more Deals, each with
an amount (`bigint` minor units + `currency_code`), a stage, an expected close
date and a single owner, tracked to `WON` or `LOST`. Deals do **not** own
quoting, sales orders, invoices, journals, or stock — those stay with Sales,
Inventory and Accounting, reached only through public interfaces or domain
events. A win is a CRM state change only (D-CRM-5, OPEN); the commercial
handoff is manual.

Deal scope only. Lead creation / qualification / conversion belong to the lead
split; activities and follow-ups belong to the activity split; pipeline-stage
configurability belongs to the pipeline split. This plan contains the deal
subset of the canonical P0–P5 phases only.

## 2. How an agent executes this plan

1. Read root `AGENTS.md`, `.agents/workflows/new-module.md`, then SPEC
   sections 1 to 3. Do the new-module phases **in order** (Phase 0 Clarify →
   1 Contracts → 2 Backend core → 3 RBAC → 4 API routes → 4b Route
   integration tests → 5 Web feature → 6 UI strings → 7 Routes → 8 Verify);
   each phase ends with a gate. A phase ends only when its gate is fully
   ticked with evidence.
2. DEAL-P0 first: answer every "Repository checks before implementation" item
   in SPEC §13 by reading the code, and record results in the PROGRESS
   decision log. Do not infer from table names. Resolve decisions D-CRM-1,
   D-CRM-4, D-CRM-5, D-CRM-6, D-CRM-10 (§3) — they block DEAL-P1.
3. Then DEAL-P1 to DEAL-P5 in order. Within a phase, do the new-module
   sub-phases in order for the `opportunity` resource (contracts → db →
   service → RBAC → routes → route tests → web → strings → routes → verify);
   do not start the next resource's web work before the current resource's
   route gate is green.
4. Every task: contracts first (`packages/contracts`), then db migration
   (append-only), server, `pnpm codegen` and `pnpm api:generate`, then web.
   Copy in locales (en, ar). Follow `.agents/rules/*` and the canonical
   module pattern in `apps/server/src/api/modules/party` (routes, deps, error
   maps; `inventory-adjustment` is the reference for state transitions).
5. Tests follow `docs/TESTING-PLAN.md` section 4. Fill `TEST-PLAN.md` from
   the SPEC acceptance criteria (§11, DEAL-AC1–AC9).
6. **Commit per task** (`docs/GIT.md`, Conventional Commits, e.g.
   `feat(crm): add opportunity contracts`). Push to a **feature branch off
   `dev`**. **Never merge to `main`. No self-merge** (see
   `docs/no-self-merge`, PR #190): open a PR to `dev` and wait for review.
7. Add a `CHANGELOG.md` entry under `Unreleased` for every user-visible
   change. Update the tracking checklist as each task lands.
8. Money is bigint minor units; every tenant row carries non-null
   `organization_id`; every route is org-scoped
   (`/organizations/{orgId}/...`); services return `Result` (`ok` / `fail`);
   errors are `UPPER_SNAKE` codes in `@avuny/contracts`.

## 3. Open decisions — DEAL-P0 blockers

These are **blockers for DEAL-P1**. Do not start DEAL-P1 with any of them
`open`.

| ID | Decision | Recommendation (record the final choice in PROGRESS.md) |
|---|---|---|
| D-CRM-1 | Pipeline stages: fixed seeded stages, or per-organization configurable stages (`crm_pipeline_stages`)? | Fixed seeded stages in v1 (SPEC §5.2). The table MUST NOT be created until D-CRM-1 is approved (DEAL-P2-03). Owned by `../pipeline/SPEC.md`. |
| D-CRM-4 | Deal currency: org base currency only, or any currency with no conversion in v1? | Store `currency_code` per Deal, no FX conversion, sums grouped by currency (DEAL-R3). Confirm the restriction, if any, at DEAL-G0. |
| D-CRM-5 | Win handoff: manual handoff to Sales, or auto-create a Sales quote/order on win? | Manual handoff only; a win creates no Sales document (SPEC §9). Auto-creation is deferred. |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? | Single `owner_id` per Deal (DEAL-R4). Team assignment is out of v1. |
| D-CRM-10 | Quotations: estimate-only fields in CRM, or a separate sales-quotation module? | No quotation fields in CRM. Quoting, orders, and invoices live in Sales (SPEC §9). |

**Gate DEAL-G0:** all DEAL-P0 tasks done, D-CRM-1 / D-CRM-4 / D-CRM-5 /
D-CRM-6 / D-CRM-10 recorded as `decided` (or explicitly deferred with a named
owner and a date), no `open` decision blocking DEAL-P1.

## 4. Phase DEAL-P0 — Discovery and decisions

Dependencies: none (first phase). Files to touch: `deal/SPEC.md`,
`deal/PROGRESS.md`, `deal/TEST-PLAN.md`.

| ID | Task | Done when | Status |
|---|---|---|---|
| DEAL-P0-01 | Record D-CRM-1, D-CRM-4, D-CRM-5, D-CRM-6, D-CRM-10 as OPEN in `PROGRESS.md`; confirm the safe v1 interim for each (SPEC §14) with the product owner | Decisions table filled, interims confirmed | [ ] |
| DEAL-P0-02 | Complete the SPEC §13 repository checks for deals: Party service surface for `party_id` resolution, `MODULES` registry shape, permission-enum mechanism (incl. `win`/`lose` actions), route prefix (§6.1 ⚠ verify), module gate, audit mechanism | Each item answered in the PROGRESS decision log with file references; no answer inferred from a table name | [ ] |
| DEAL-P0-03 | Create this folder's `PROGRESS.md` and `TEST-PLAN.md` skeletons; map SPEC acceptance criteria DEAL-AC1–AC9 into TEST-PLAN.md | Files exist; TEST-PLAN.md has one row per DEAL-AC | [ ] |

**Gate DEAL-G0:** DEAL-P0-01..DEAL-P0-03 done; deal decisions recorded;
SPEC §§1–3 read by the implementing agent and signed off in PROGRESS.md.

## 5. Phase DEAL-P1 — Contracts, database, registry

Dependencies: DEAL-G0. New-module mapping: Phase 1 Contracts → 2 Backend
core → 3 RBAC, for the `opportunity` resource. Files to touch:

- `packages/contracts/src/crm/` — `constants.ts` (`OpportunityStage`),
  `errors.ts`, `schemas.ts`, `index.ts`, `opportunity/` schemas/types,
  `locales/en.json` + `locales/ar.json` (errors/labels/msgs)
- `packages/contracts/src/modules/registry.ts` — resource `opportunity` with
  `productModule: "crm"` (permissions §8, incl. `win:opportunity` /
  `lose:opportunity` as proposed lifecycle actions)
- `packages/db/src/schema/crm/` — `crm_opportunities` table (Drizzle) +
  append-only migration; rebuild the db barrel; `organization_id` non-null,
  indexed, first in tenant indexes
- `apps/server/src/api/modules/crm/` — `opportunity.types.ts`,
  `opportunity.repository.ts`, `opportunity.mapper.ts`,
  `opportunity.errors.ts`
  (`as const satisfies Record<Code, ErrorMeta>`),
  `opportunity.error-map.ts`, `opportunity.permissions.ts`

| ID | Task | Done when | Status |
|---|---|---|---|
| DEAL-P1-01 | Contracts: opportunity constants, error codes (`CRM_OPPORTUNITY_NOT_FOUND`, `CRM_WIN_REQUIRES_CONVERTED_PARTY`, `CRM_LOST_REASON_REQUIRED`, `CRM_AMOUNT_INVALID`, …), Zod schemas (`CreateOpportunitySchema`, `OpportunityDtoSchema`, `MoveStageSchema`), locales en/ar | Contracts build; locale parity script passes with `--errors` | [ ] |
| DEAL-P1-02 | DB: `crm_opportunities` table + migration (fields per SPEC §5: `lead_id` FK NOT NULL immutable, `party_id` soft ref, `title`, `amount_minor` bigint, `currency_code`, `stage`, `expected_close_date`, `lost_reason`, `won_at`/`lost_at`, `owner_id`, `organization_id`, timestamps, `deleted_at`) | Migration applies cleanly; tenant-scoped indexes present; `crm_pipeline_stages` is **not** created | [ ] |
| DEAL-P1-03 | Registry: resource `opportunity` in `packages/contracts/src/modules/registry.ts`; `productModule: "crm"` on the entry; default role grants drafted (§8) | `getCatalog([…, "crm"])` returns opportunity permissions; `validate:modules` passes | [ ] |

**Gate DEAL-G1:** contracts + migration + registry green; `validate:modules`
(if present) passes.

## 6. Phase DEAL-P2 — Server: deals and pipeline endpoint

Dependencies: DEAL-G1, D-CRM-1, D-CRM-4 decided. Same new-module order as
DEAL-P1, for `opportunity`. Files to touch: as DEAL-P1 plus
`packages/contracts/src/crm/opportunity/` + `pipeline/` (board-data shapes
only — stage definition stays in the pipeline split),
`apps/server/src/api/modules/crm/opportunity.*`,
`apps/web/src/features/opportunity-module/` (in DEAL-P3, not here).

| ID | Task | Done when | Status |
|---|---|---|---|
| DEAL-P2-01 | Service: opportunity CRUD (six methods, SPEC §6.2) + lifecycle `advanceOpportunity`, `winOpportunity`, `loseOpportunity`, `reopenOpportunity` (§6.3) + unit tests; audit entries (DEAL-R8) | Unit tests green for DEAL-R2/R3/R5/R6/R8: forbidden / not-found / invalid-stage / happy path | [ ] |
| DEAL-P2-02 | Routes: list/get/create/update/delete + `POST …/advance`, `…/win`, `…/lose`, `…/reopen` + `GET …/crm/pipeline` (§6.4, §10); regenerate client (`pnpm codegen`, `pnpm api:generate`) | OpenAPI `operationId`s present; typecheck green; DEAL-AC1–AC5 pass in integration tests | [ ] |
| DEAL-P2-03 | **Only if D-CRM-1 approved:** pipeline-stage resolution via `../pipeline/SPEC.md`. If not approved, record the deferral and skip | Either stage resolution exists with tests, or the deferral is recorded | [ ] |

**Gate DEAL-G2:** a Deal can be created from a Lead, moved through the
stages, and closed won/lost with history; no deal action works when its stage
belongs to another organization; DEAL-AC1–AC5 green.

> ⚠ SPEC note: SPEC defines **no probability field** on Deals (§5:
> `amount_minor` + `currency_code` only). Do not implement probability or
> expected value as a deal requirement.

## 7. Phase DEAL-P3 — Web: deal list, board, detail

Dependencies: DEAL-G2. Same new-module order, for the `opportunity` web
feature. Files to touch: `apps/web/src/features/opportunity-module/` —
types → `opportunity-api.ts` (+ test) → lib → components → forms → list →
details → pipeline board → barrels; routes
`routes/organization/$orgId/opportunities/{index,$opportunityId}.tsx` and
`routes/organization/$orgId/crm/pipeline.tsx`; nav entry; web strings en + ar.

| ID | Task | Done when | Status |
|---|---|---|---|
| DEAL-P3-01 | Web: deal list + pipeline (kanban) board, drag/confirm stage move, details with stage history, amount + expected-close form | Board and list work against the real API; forbidden user blocked server-side | [ ] |
| DEAL-P3-02 | UI strings + routes + verify: en/ar strings, routes `opportunities/{index,$opportunityId}.tsx`, nav entry, RTL check, CHANGELOG + tracking checklist | Parity script passes; Phase 8 verify green | [ ] |

**Gate DEAL-G3:** deal list, board and detail work against the real API;
dragging a card calls `advanceOpportunity`; Win / Lose are explicit buttons;
`WON` cards offer no reopen.

## 8. Phase DEAL-P4 — Reporting, disable, Sales-disabled hardening

Dependencies: DEAL-G3. Files to touch: `deal/PROGRESS.md`,
`deal/TEST-PLAN.md`, reporting queries, `apps/web/e2e/specs/*crm*` (deal
parts only).

| ID | Task | Done when | Status |
|---|---|---|---|
| DEAL-P4-01 | Reporting (§10) + audit-trail visibility: pipeline value by stage/currency, win rate, average deal size, aging | Pipeline sums grouped by currency in tests; DEAL-AC9 verified end to end | [ ] |
| DEAL-P4-02 | Disable/suspend behaviour (§3.4), Sales-disabled flow: writes rejected with `CRM_MODULE_DISABLED` while disabled; full deal flow works with Sales disabled and creates no Sales document | DEAL-AC7, DEAL-AC8 green | [ ] |

**Gate DEAL-G4:** DEAL-AC7–AC9 green; no deal action creates a Sales document.

## 9. Phase DEAL-P5 — Hardening and acceptance

Dependencies: DEAL-G4. Files to touch: `deal/PROGRESS.md`,
`deal/TEST-PLAN.md`, `apps/web/e2e/specs/*crm*` (deal parts only).

| ID | Task | Done when | Status |
|---|---|---|---|
| DEAL-P5-01 | Full verify (new-module Phase 8): `typecheck`, `lint`, `test` green; `pnpm --filter @avuny/books-server test:int` green (test DB up); e2e specs run; manual pass (create/edit/delete incl. blocking rules, search, tabs, pagination, empty state, forbidden user, Arabic/RTL) | All green with evidence in PROGRESS.md; `AGENTS.md` §6 definition of done fully ticked | [ ] |
| DEAL-P5-02 | Acceptance: every SPEC DEAL-AC (§11) has a passing named test; permission matrix, tenant-isolation, and concurrency suites include the deal routes | DEAL-AC1–AC9 all green; `TEST-PLAN.md` complete | [ ] |

**Gate DEAL-G5:** DEAL-AC1–AC9 green; all gates DEAL-G0–DEAL-G4 evidence
linked in PROGRESS.md. The module is ready for review — **not** for
self-merge.

## 10. Acceptance criteria (map to TEST-PLAN.md)

SPEC §11 defines DEAL-AC1–AC9 (canonical AC5–AC8, AC10–AC14). The table below
repeats them in short form; TEST-PLAN.md maps each to tests.

| ID | Criterion (SPEC §11) |
|---|---|
| DEAL-AC1 | A Deal cannot be created without a `lead_id`; its `lead_id` cannot change after creation (AC5, DEAL-R2). |
| DEAL-AC2 | A Deal in `NEGOTIATION` without a converted Party cannot be won (`CRM_WIN_REQUIRES_CONVERTED_PARTY`); after conversion it can (AC6, DEAL-R5). |
| DEAL-AC3 | Losing without a reason is rejected; with a reason it succeeds and records `lost_reason` and `lost_at`. A `LOST` Deal can be reopened to `NEGOTIATION`; a `WON` Deal cannot be reopened (AC7, DEAL-R5). |
| DEAL-AC4 | A generic `PATCH` supplying a stage is rejected with `CRM_INVALID_TRANSITION`; only the lifecycle endpoints change stage (AC8, DEAL-R6). |
| DEAL-AC5 | Money is stored as `bigint` minor units; negative amounts are rejected; pipeline sums are grouped by currency and never mixed (AC10, DEAL-R3). |
| DEAL-AC6 | A user from organization A cannot read, list, update or delete organization B's Deals (all four return 404 / empty) (AC11, DEAL-R1). |
| DEAL-AC7 | With the CRM module disabled, writes are rejected (`CRM_MODULE_DISABLED`, 403), data is retained, and re-enabling restores the exact prior state (AC12, DEAL-R7). |
| DEAL-AC8 | With Sales disabled, the full deal flow works end to end; no Sales document is created on win (AC13, DEAL-INV-8). |
| DEAL-AC9 | Every stage transition, win, loss and reopen writes an audit entry with actor, organization, previous and new values; audit metadata contains ids and field names only (AC14, DEAL-R8). |

## 11. Risks and non-goals

- **Sales coupling (D-CRM-5):** if deal code imports Sales internals, every
  CRM-only tenant breaks. Mitigation: DEAL-P4-02 gate + `validate:modules` +
  import-boundary lint; win creates no Sales document, ever, in v1.
- **Pipeline divergence:** org-configurable stages make reporting hard.
  Mitigation: stage configurability is owned by the pipeline split
  (D-CRM-1); deal reporting aggregates by stage and currency, never by
  stage name alone.
- **Money as float:** a float amount anywhere breaks reconciliation.
  Mitigation: `bigint` minor units enforced at contract, DB CHECK, and
  service layers (DEAL-R3); sums grouped by currency.
- **Non-goals:** quotations (D-CRM-10), campaigns, lead scoring,
  telephony/email providers, customer portal, industry CRM flavours. If any
  is requested, write a new SPEC section and a new phase — do not bolt it
  onto DEAL-P1–P5.

---

*Avuny-Bot-005 · 29 Nov 2026 · Branch off `dev`, PR to `dev`, never to `main`, no self-merge.*
