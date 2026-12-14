# PROGRESS — Deals (Opportunities)

> **Status 2026-12-05:** Deal (#237): shipped to `dev` via #298, #308, #320, #326, #327. The table below was not re-ticked; see the `opportunity.todo.md` files in the server and web modules.

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 · 2026-11-29 · Status: Proposed |
| Issue | [#237](https://github.com/avuny/books/issues/237) — implementation tracker |
| Plan | [`IMPLEMENTATION-PLAN.md`](./IMPLEMENTATION-PLAN.md) · 2026-11-29 · Status: Proposed |
| Test plan | [`TEST-PLAN.md`](./TEST-PLAN.md) · reconciled to SPEC v0.1 (DEAL-AC1–AC9, DEAL-R1–DEAL-R8) 2026-11-29 |
| Canonical spec | [`../crm/SPEC.md`](../crm/SPEC.md) v0.1 · 2026-11-29 · Status: Proposed |
| Shared rules | [`../README.md`](../README.md) — referenced, not copied |
| Pipeline | [`../pipeline/SPEC.md`](../pipeline/SPEC.md) — owns stage configurability |
| Last updated | 2026-11-30 |
| Current phase | **DEAL-P0 — Decisions and verification** |
| Tasks done | 1 / 15 |
| Gates passed | 0 / 6 |

> Docs-only so far. No code has been written for Deals. The spec is proposed,
> not approved, and this file is a tracker for the work in
> `crm-split/deal/`.
> It is drafted by Avuny-Bot-005 as a local draft; it is not yet a GitHub
> branch, file, or PR.
>
> Task structure: the IMPLEMENTATION-PLAN.md deal tasks exactly
> (DEAL-P0-01..03, DEAL-P1-01..03, DEAL-P2-01..03, DEAL-P3-01..02,
> DEAL-P4-01..02, DEAL-P5-01..02 = 15 tasks, gates DEAL-G0–DEAL-G5), and the
> decision log follows SPEC.md §14 (deal-specific D-CRM-1, D-CRM-4, D-CRM-5,
> D-CRM-6, D-CRM-10, all OPEN). Where the plan and the spec disagree, the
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
- A phase is complete only when its gate (DEAL-G#) is fully ticked. Do not
  start the next phase before.
- Record every decision, deviation and blocker below. Never silently change
  SPEC.md; propose changes under *Deviations*.
- Never tick a test group as written or passing without running it.
- Deals reuse the Party module for customer identity (`assertActiveRole`,
  customer role) via the Party service only. Do not create a separate
  Customer identity module or duplicate Party tables. See Decision log
  D-CRM-5 / D-CRM-10.
- Deals are part of the `crm` business product module in the Avuny Modular
  Multi-Industry Platform spec v0.2 (PR #226, not merged). Its manifest,
  registry entry and `productModule: crm` follow that spec once PR #226 is
  decided.

Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action

> **DEAL-P0-01 … DEAL-P0-03** — Record **D-CRM-1, D-CRM-4, D-CRM-5, D-CRM-6,
> D-CRM-10** as OPEN (SPEC §14), complete the SPEC §13 repository checks for
> deals (route prefix, permission-enum mechanism incl. `win`/`lose` actions,
> module gate, Party service surface, audit mechanism), and map the SPEC
> acceptance criteria DEAL-AC1–AC9 into TEST-PLAN.md. Do not start DEAL-P1
> until DEAL-G0 is ticked.

## Status board

| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| DEAL-P0 | Decisions and verification | 0 / 3 | DEAL-G0 | not started |
| DEAL-P1 | Contracts, database, registry | 0 / 3 | DEAL-G1 | not started |
| DEAL-P2 | Server: deals and pipeline endpoint | 1 / 3 | DEAL-G2 | not started |
| DEAL-P3 | Web: deal list, board, detail | 0 / 2 | DEAL-G3 | not started |
| DEAL-P4 | Reporting, disable, Sales-disabled hardening | 0 / 2 | DEAL-G4 | not started |
| DEAL-P5 | Hardening and acceptance | 0 / 2 | DEAL-G5 | not started |
| **Total** | | **1 / 15** | | |

---

## Tasks

### DEAL-P0 — Decisions and verification · SPEC §12 (DEAL-P0), PLAN §4

| ID | Task | Done when | Status |
|---|---|---|---|
| DEAL-P0-01 | Record D-CRM-1, D-CRM-4, D-CRM-5, D-CRM-6, D-CRM-10 as OPEN in `PROGRESS.md`; confirm the safe v1 interim for each (SPEC §14) with the product owner | Decisions table filled, interims confirmed | [ ] |
| DEAL-P0-02 | Complete the SPEC §13 repository checks for deals: Party service surface for `party_id` resolution, `MODULES` registry shape, permission-enum mechanism (incl. `win`/`lose` actions), route prefix (§6.1 ⚠ verify), module gate, audit mechanism | Each item answered in the decision log with file references; no answer inferred from a table name | [ ] |
| DEAL-P0-03 | Create this folder's `PROGRESS.md` and `TEST-PLAN.md` skeletons; map SPEC acceptance criteria DEAL-AC1–AC9 into TEST-PLAN.md | Files exist; TEST-PLAN.md has one row per DEAL-AC | [ ] |

**Gate DEAL-G0:** DEAL-P0-01..DEAL-P0-03 done; deal decisions recorded;
SPEC §§1–3 read by the implementing agent and signed off in PROGRESS.md.

### DEAL-P1 — Contracts, database, registry · PLAN §5

| ID | Task | Done when | Status |
|---|---|---|---|
| DEAL-P1-01 | Contracts: opportunity constants, error codes (`CRM_OPPORTUNITY_NOT_FOUND`, `CRM_WIN_REQUIRES_CONVERTED_PARTY`, `CRM_LOST_REASON_REQUIRED`, `CRM_AMOUNT_INVALID`, …), Zod schemas (`CreateOpportunitySchema`, `OpportunityDtoSchema`, `MoveStageSchema`), locales en/ar | Contracts build; locale parity script passes with `--errors` | [ ] |
| DEAL-P1-02 | DB: `crm_opportunities` table + migration (fields per SPEC §5: `lead_id` FK NOT NULL immutable, `party_id` soft ref, `title`, `amount_minor` bigint, `currency_code`, `stage`, `expected_close_date`, `lost_reason`, `won_at`/`lost_at`, `owner_id`, `organization_id`, timestamps, `deleted_at`) | Migration applies cleanly; tenant-scoped indexes present; `crm_pipeline_stages` is **not** created | [ ] |
| DEAL-P1-03 | Registry: resource `opportunity` in `packages/contracts/src/modules/registry.ts`; `productModule: "crm"` on the entry; default role grants drafted (§8) | `getCatalog([…, "crm"])` returns opportunity permissions; `validate:modules` passes | [ ] |

**Gate DEAL-G1:** contracts + migration + registry green; `validate:modules`
(if present) passes.

### DEAL-P2 — Server: deals and pipeline endpoint · PLAN §6

Dependencies: DEAL-G1, D-CRM-1, D-CRM-4 decided.

| ID | Task | Done when | Status |
|---|---|---|---|
| DEAL-P2-01 | Service: opportunity CRUD (six methods, SPEC §6.2) + lifecycle `advanceOpportunity`, `winOpportunity`, `loseOpportunity`, `reopenOpportunity` (§6.3) + unit tests; audit entries (DEAL-R8) | Unit tests green for DEAL-R2/R3/R5/R6/R8: forbidden / not-found / invalid-stage / happy path | [ ] |
| DEAL-P2-02 | Routes: list/get/create/update/delete + `POST …/advance`, `…/win`, `…/lose`, `…/reopen` + `GET …/crm/pipeline` (§6.4, §10); regenerate client (`pnpm codegen`, `pnpm api:generate`) | OpenAPI `operationId`s present; typecheck green; DEAL-AC1–AC5 pass in integration tests | [ ] |
| DEAL-P2-03 | **Only if D-CRM-1 approved:** pipeline-stage resolution via `../pipeline/SPEC.md`. If not approved, record the deferral and skip | Either stage resolution exists with tests, or the deferral is recorded | [x] |

> **2026-11-30 — DEAL-P2-03 done via Pipeline #239.** D-CRM-1 was
> decided as **fixed seeded stages** (user instruction, 2026-11-30), so
> no `crm_pipeline_stages` table is created. Stage resolution is the
> canonical contracts-first resolver in
> `packages/contracts/src/opportunity/stage-resolution.ts`
> (`resolveStage` / `isOpenStage` / `isTerminalStage` /
> `OPPORTUNITY_STAGE_ORDER`), wired through the server lifecycle rules
> and the web board — see `../pipeline/IMPLEMENTATION-PLAN.md`
> (PIP-P1–PIP-P3) and `../pipeline/PROGRESS.md`. Note: this tracker was
> never updated while Deal P0–P5 landed in `dev`, so the counts below
> still show the pre-implementation draft state except for this tick; do
> not read the 1/15 total as the state of the Deal work, which is fully
> merged.

> ⚠ SPEC note: `crm_pipeline_stages` (DEAL-P2-03) exists **only if D-CRM-1
> is approved** (SPEC §5.1 / §3.2). If D-CRM-1 is not approved, record the
> deferral and skip; the seeded fixed stages in SPEC §5.2 apply instead.
>
> ⚠ SPEC note: SPEC defines **no probability field** on Deals (§5:
> `amount_minor` + `currency_code` only). Do not implement probability or
> expected value as a deal requirement.

**Gate DEAL-G2:** a Deal can be created from a Lead, moved through the
stages, and closed won/lost with history; no deal action works when its stage
belongs to another organization; DEAL-AC1–AC5 green.

### DEAL-P3 — Web: deal list, board, detail · PLAN §7

Dependencies: DEAL-G2.

| ID | Task | Done when | Status |
|---|---|---|---|
| DEAL-P3-01 | Web: deal list + pipeline (kanban) board, drag/confirm stage move, details with stage history, amount + expected-close form | Board and list work against the real API; forbidden user blocked server-side | [ ] |
| DEAL-P3-02 | UI strings + routes + verify: en/ar strings, routes `opportunities/{index,$opportunityId}.tsx`, nav entry, RTL check, CHANGELOG + tracking checklist | Parity script passes; Phase 8 verify green | [ ] |

**Gate DEAL-G3:** deal list, board and detail work against the real API;
dragging a card calls `advanceOpportunity`; Win / Lose are explicit buttons;
`WON` cards offer no reopen.

### DEAL-P4 — Reporting, disable, Sales-disabled hardening · PLAN §8

Dependencies: DEAL-G3.

| ID | Task | Done when | Status |
|---|---|---|---|
| DEAL-P4-01 | Reporting (§10) + audit-trail visibility: pipeline value by stage/currency, win rate, average deal size, aging | Pipeline sums grouped by currency in tests; DEAL-AC9 verified end to end | [ ] |
| DEAL-P4-02 | Disable/suspend behaviour (§3.4), Sales-disabled flow: writes rejected with `CRM_MODULE_DISABLED` while disabled; full deal flow works with Sales disabled and creates no Sales document | DEAL-AC7, DEAL-AC8 green | [ ] |

**Gate DEAL-G4:** DEAL-AC7–AC9 green; no deal action creates a Sales document.

### DEAL-P5 — Hardening and acceptance · PLAN §9

Dependencies: DEAL-G4.

| ID | Task | Done when | Status |
|---|---|---|---|
| DEAL-P5-01 | Full verify (new-module Phase 8): `typecheck`, `lint`, `test` green; `pnpm --filter @avuny/books-server test:int` green (test DB up); e2e specs run; manual pass (create/edit/delete incl. blocking rules, search, tabs, pagination, empty state, forbidden user, Arabic/RTL) | All green with evidence in PROGRESS.md; `AGENTS.md` §6 definition of done fully ticked | [ ] |
| DEAL-P5-02 | Acceptance: every SPEC DEAL-AC (§11) has a passing named test; permission matrix, tenant-isolation, and concurrency suites include the deal routes; `TEST-PLAN.md` complete | DEAL-AC1–AC9 all green | [ ] |

**Gate DEAL-G5:** DEAL-AC1–AC9 green; all gates DEAL-G0–DEAL-G4 evidence
linked in PROGRESS.md.

---

## Decision log

Defaults are already applied in SPEC.md. Confirm each one or change it (and
update SPEC.md accordingly). All rows below are **OPEN** — none has been
answered yet. Meanings follow SPEC.md §14 (canonical). Deal-specific only;
decisions owned by other splits (D-CRM-2, D-CRM-3, D-CRM-7, D-CRM-8, D-CRM-9,
D-CRM-11) are NOT listed here.

| ID | Decision (SPEC §14) | Status | Owner response · date |
|---|---|---|---|
| D-CRM-1 | Pipeline stages: fixed seeded stages, or per-organization configurable stages (`crm_pipeline_stages`)? Safe v1 interim: fixed seeded stages (§5.2); table MUST NOT be created until approved. Owned by `../pipeline/SPEC.md`. | OPEN | — |
| D-CRM-4 | Deal currency: org base currency only, or any currency with no conversion in v1? Safe v1 interim: store `currency_code` per Deal, no FX conversion, sums grouped by currency (DEAL-R3). | OPEN | — |
| D-CRM-5 | Win handoff: manual handoff to Sales, or auto-create a Sales quote/order on win? Safe v1 interim: manual handoff only; a win creates no Sales document (§9). | OPEN | — |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? Safe v1 interim: single `owner_id` per Deal (DEAL-R4). | OPEN | — |
| D-CRM-10 | Quotations: estimate-only fields in CRM, or a separate sales-quotation module? Safe v1 interim: no quotation fields in CRM; quoting, orders, and invoices live in Sales (§9). | OPEN | — |
| PR-226 | Avuny Modular Multi-Industry Platform spec v0.2 (PR #226, branch `bot-005/modular-multi-industry-platform-spec`, docs-only, not merged) is the CRM product-module authority: CRM is a `business` module, depends on `core`, integrates with `sales`; do not implement the manifest / registry until PR #226 is reviewed or the owner confirms its direction | OPEN | — |

## Deviations

None yet.

| # | Date | Section | Deviation | Reason | Approved by |
|---|---|---|---|---|---|
| — | — | — | — | — | — |

## Verification log

Newest first. One row per command run that proves a task, gate or suite. No
verification commands have been run yet.

| Date | Task | Command | Result |
|---|---|---|---|
| 2026-11-30 | DEAL-P2-03 | Pipeline #239: D-CRM-1 decided fixed seeded stages; canonical stage resolver `packages/contracts/src/opportunity/stage-resolution.ts` + server/web wiring (see `../pipeline/PROGRESS.md`) | DEAL-P2-03 ticked; `crm_pipeline_stages` not created |
| 2026-11-29 | Draft | Drafted `crm-split/deal/` SPEC.md, IMPLEMENTATION-PLAN.md, PROGRESS.md, TEST-PLAN.md as local drafts from canonical `../crm/SPEC.md` v0.1 | Docs-only; no code written, no tests run, no GitHub branch/file/PR created |

## Discovery findings (fill during DEAL-P0)

| # | Task | Question | Finding | Source file |
|---|---|---|---|---|
| — | — | — | — | — |

## Commands (fill in DEAL-P0)

| Purpose | Command | Notes |
|---|---|---|
| Install | `pnpm install` | Root pnpm workspace |
| contracts: typecheck · lint · test · build | `pnpm --filter @avuny/contracts typecheck && pnpm --filter @avuny/contracts test && pnpm --filter @avuny/contracts build` | Vitest + tsc build |
| db: typecheck · lint | `pnpm --filter @avuny/db typecheck && pnpm --filter @avuny/db build` | No vitest in db |
| db: `drizzle-kit generate` | `pnpm --filter @avuny/db db:generate` | Drizzle Kit SQL generation |
| db: apply migrations to a local empty database | `pnpm --filter @avuny/db db:migrate` | Migrates target db |
| server: typecheck · lint · unit | `pnpm --filter @avuny/books-server test` | Hono server suite |
| server: integration | `pnpm --filter @avuny/books-server test:int` | Real app + real test DB |
| Orval generation | `pnpm api:generate` (or `pnpm openapi:generate && pnpm api:generate`) | OpenAPI spec -> Orval client |
| web: typecheck · lint · test | `pnpm --filter @avuny/books-web typecheck && pnpm --filter @avuny/books-web test` | Vite + Vitest |
| web: e2e | `pnpm --filter @avuny/books-web e2e` | Playwright browser suite |

## Acceptance checklist (SPEC §11 — DEAL-AC1–AC9)

- [ ] DEAL-AC1 Deal cannot be created without `lead_id`; `lead_id` immutable (AC5)
- [ ] DEAL-AC2 Win in NEGOTIATION requires converted Party (AC6)
- [ ] DEAL-AC3 Lose requires reason; LOST reopens, WON does not (AC7)
- [ ] DEAL-AC4 Generic PATCH stage rejected; only lifecycle endpoints change stage (AC8)
- [ ] DEAL-AC5 Money `bigint` minor units; sums grouped by currency (AC10)
- [ ] DEAL-AC6 Tenant isolation: org A cannot access org B's Deals (404 / empty) (AC11)
- [ ] DEAL-AC7 CRM disabled rejects writes, data retained, re-enable restores state (AC12)
- [ ] DEAL-AC8 Sales disabled: full deal flow works, no Sales document created (AC13)
- [ ] DEAL-AC9 Every transition audited, metadata ids/field names only (AC14)
