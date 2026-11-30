# Test plan — Pipeline (Pipeline & Stages Configuration)

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing;
record the command in PROGRESS verification log.

> **Reconciled 2026-11-30 against `pipeline/SPEC.md` v0.1 and canonical
> `../crm/SPEC.md` v0.1.** The PIP-AC1–PIP-AC11 ids below are this split's
> exact numbering: acceptance criteria from pipeline SPEC §11. Each PIP-AC
> maps to the global AC / R in the cross-reference table in SPEC §11 — a
> test that cites a PIP-AC thereby covers the global criterion / rule. Do
> not tick a row on the basis of any other numbering. There is **no
> probability field** in SPEC — do not test one. There are **no quotation
> fields** in CRM (D-CRM-10) — do not test for them.
>
> Most PIP-AC evidence already exists in `dev` from Deal P0–P5; this plan
> **maps** that evidence instead of re-testing everything. New tests are
> added only where a gap exists — the stage resolver (PIP-P1-02) and its
> server/web wiring (PIP-P2/PIP-P3).
>
> **Neon / proxy rollback caveat (docs/TESTING.md).** `db.transaction` is a
> pass-through on Neon HTTP: there is no BEGIN/COMMIT, so a failure in the
> middle of a "transaction" leaves the earlier writes in place, in
> production and in these tests. Any rule that relies on rollback (notably
> win, DEAL-R5) **cannot** be asserted as a rollback test until an
> interactive-transaction driver or `db.batch` lands. Until then, assert
> the observable equivalent: a failed win leaves the Deal in `NEGOTIATION`
> with no `won_at` and no Sales document, and reconciliation shows the
> Deal unchanged.

## Acceptance criteria to tests

Pipeline SPEC §11 defines PIP-AC1–PIP-AC11. Each row maps to at least one
unit and one integration test; web/e2e rows are listed where SPEC §7 has
UI for the criterion.

| AC | Criterion (SPEC §11, short) | Layer | Test file > name | Status |
|---|---|---|---|---|
| PIP-AC1 | Exactly the six seeded stages in order; new Opportunity starts in `PROSPECTING` | unit | `packages/contracts/src/opportunity/constants.test.ts` > defines the opportunity stage lifecycle; `opportunity.service.spec.ts` > creates a deal in PROSPECTING with the lead's converted party when converted | PASS (in `dev`) |
| PIP-AC1 | Seeded order is the board column order | web unit | `pipeline-columns.test.ts` > renders one column per stage in OPPORTUNITY_STAGES order | PASS (in `dev`) |
| PIP-AC1 | Resolver: positions 1–6 in seeded order | unit (new) | `stage-resolution.test.ts` > resolveStage returns positions 1–6 in seeded order | TODO (PIP-P1-02) |
| PIP-AC2 | Forward and backward moves between open stages; each move audited with actor, org, previous and new stage | unit | `opportunity.service.spec.ts` > advances forward and backward between open stages, audited | PASS (in `dev`) |
| PIP-AC2 | Forward/backward moves; never into a terminal stage via advance | integration | `opportunity.routes.int.test.ts` > advances forward and backward through open stages, never into a terminal stage | PASS (in `dev`) |
| PIP-AC3 | `NEGOTIATION` without a converted Party cannot be won (`CRM_WIN_REQUIRES_CONVERTED_PARTY`, 409); after conversion it can, and `won_at` is set | unit | `opportunity.service.spec.ts` > wins a NEGOTIATION deal with a converted party and sets won_at; refuses to win without a converted party | PASS (in `dev`) |
| PIP-AC3 | Win requires converted Party | integration | `opportunity.routes.int.test.ts` > refuses to win without a converted party, then wins after lead conversion — and creates no Sales document; refuses to win from an open stage that is not NEGOTIATION | PASS (in `dev`) |
| PIP-AC4 | Losing without a reason is rejected (`CRM_LOST_REASON_REQUIRED`, 422); with a reason it succeeds and records `lost_reason` and `lost_at` | unit | `opportunity.service.spec.ts` > loses with a reason, records lost_reason and lost_at; rejects without a reason | PASS (in `dev`) |
| PIP-AC4 | Lose without reason rejected | integration | `opportunity.routes.int.test.ts` > rejects a missing lose reason with 422 VALIDATION_ERROR; loses with a reason and reopens to NEGOTIATION; WON never reopens | PASS (in `dev`) |
| PIP-AC5 | `LOST` reopens to `NEGOTIATION` (clearing `lost_reason` / `lost_at`); `WON` cannot be reopened (`CRM_INVALID_TRANSITION`) | unit | `opportunity.service.spec.ts` > reopens a LOST deal to NEGOTIATION and clears the reason; WON never reopens | PASS (in `dev`) |
| PIP-AC5 | Reopen rules | integration | `opportunity.routes.int.test.ts` > loses with a reason and reopens to NEGOTIATION; WON never reopens | PASS (in `dev`) |
| PIP-AC6 | Generic `PATCH` supplying a stage field is rejected (`CRM_INVALID_TRANSITION`, 409); only lifecycle endpoints change stage | unit | `opportunity.service.spec.ts` > rejects a stage field in the update body with 409 | PASS (in `dev`) |
| PIP-AC6 | Generic `PATCH` stage rejected | integration | `opportunity.routes.int.test.ts` > rejects stage and leadId in the update body with 409 | PASS (in `dev`) |
| PIP-AC7 | `GET …/crm/pipeline` returns all six stages in order with counts and sums grouped by stage **and** currency; sums never mixed across currencies | unit | `opportunity.service.spec.ts` > groups pipeline sums by stage and currency, never mixed | PASS (in `dev`) |
| PIP-AC7 | Board payload grouped by stage and currency | integration | `opportunity.routes.int.test.ts` > groups sums by stage and currency and returns all deals in stage order | PASS (in `dev`) |
| PIP-AC7 | Board columns: counts and per-currency totals | web unit | `pipeline-columns.test.ts` > takes counts and per-currency totals from the server summaries; renders stages without a summary as empty columns | PASS (in `dev`) |
| PIP-AC8 | Org A cannot see org B's pipeline data or move org B's Opportunities (404 / empty) | integration | `opportunity.routes.int.test.ts` > keeps Org A's deal out of Org B's list, options and get; rejects a user outside the organization on every read and write | PASS (in `dev`) |
| PIP-AC8 | Tenant isolation at the service layer | unit | `opportunity.service.spec.ts` > returns 404 for a missing or other-org deal | PASS (in `dev`) |
| PIP-AC9 | `crm_pipeline_stages` does not exist in v1: no table, no seed, no reference | inspection | `grep -rn crm_pipeline_stages packages/db/src/schema/crm/ apps/server/src/ packages/contracts/src/` → only a comment in `crm-opportunities.ts:70` and a todo note; no table, seed, or reference (PROGRESS.md decision log #6, 2026-11-30) | PASS (in `dev`) |
| PIP-AC10 | Every stage change, win, loss, and reopen writes an audit entry with actor, organization, record id, previous and new values, and timestamp; audit metadata contains ids and field names only | integration | `opportunity.routes.int.test.ts` > writes one audit row per mutation with actor, org, entity and previous/new values | PASS (in `dev`) |
| PIP-AC10 | Audit metadata has no personal data | unit | `opportunity.service.spec.ts` > never exposes personal data in audit metadata | PASS (in `dev`) |
| PIP-AC11 | No probability field ships in v1: no probability column, contract field, API field, or board column | inspection | `grep -rn probability packages/contracts/src/opportunity/ apps/server/src/api/modules/opportunity/ apps/web/src/features/opportunity-module/ packages/db/src/schema/crm/` → only a comment in `crm-opportunities.ts:69` (PROGRESS.md decision log #7, 2026-11-30) | PASS (in `dev`) |

## Stage resolver — new tests (PIP-P1-02, PIP-P2, PIP-P3)

The resolver is the only new behaviour in this tracker; everything else
is mapped evidence. New tests:

| Rule | Layer | Test file > name | Status |
|---|---|---|---|
| Resolver rejects unknown stages | unit (contracts) | `stage-resolution.test.ts` > resolveStage returns null for an unknown stage, a non-string, and an empty string | PASS (local, 2026-11-30) |
| Resolver positions and order | unit (contracts) | `stage-resolution.test.ts` > resolveStage returns positions 1–6 in seeded order; stageOrder matches OPPORTUNITY_STAGES | PASS (local, 2026-11-30) |
| Resolver kinds | unit (contracts) | `stage-resolution.test.ts` > isOpenStage is true for the four open stages and false for WON/LOST; isTerminalStage is true only for WON/LOST | PASS (local, 2026-11-30) |
| Resolver closable | unit (contracts) | `stage-resolution.test.ts` > isClosable is true only for NEGOTIATION | PASS (local, 2026-11-30) |
| Server rules use the resolver | unit (server) | `opportunity.rules.spec.ts` > canAdvance/canWin/canLose/canReopen return false (not throw) for an unknown stage; transition table unchanged | PASS (local, 2026-11-30) |
| Server behaviour identical | regression | Existing `opportunity.service.spec.ts` lifecycle tests + `opportunity.routes.int.test.ts` lifecycle/pipeline suites pass unmodified | Unit part PASS (local, 2026-11-30); int part in CI |
| Web actions use the resolver | web unit | `opportunity-transitions.test.ts` > an unknown stage offers no actions; `pipeline-columns.test.ts` > columns follow stageOrder | PASS (local, 2026-11-30) — transitions test extended; columns test unchanged, still green |

## Unit tests

- One spec per service, named after the SPEC rule id:
  `opportunity.service.spec.ts` (DEAL-R1–DEAL-R8, already in `dev`).
  The resolver gets its own colocated spec,
  `packages/contracts/src/opportunity/stage-resolution.test.ts`.
- Services under test are built with fakes from the module's `testing.ts`
  (in-memory repositories, fake Party adapter). **Never import production
  `deps.ts` in a unit test** — a unit test that needs the real container is
  an integration test and belongs in `*.routes.int.test.ts`.
- Each rule gets at least one passing case and one rejecting case; each
  state transition gets a legal-move case and an illegal-move case.
- Money: amounts are bigint minor units, strings in DTOs. There is **no
  probability / expected-value field** in SPEC — do not test one.
- Run: `pnpm --filter @avuny/contracts test` and
  `pnpm --filter @avuny/books-server test`.

## Integration tests — per endpoint

File: `apps/server/src/api/modules/opportunity/opportunity.routes.int.test.ts`
(real app + real test DB, `pnpm --filter @avuny/books-server test:int`).
Every test creates its own user and organization through the real
endpoints; no direct DB inserts except seed data; no per-test rollback
exists, so tests never share rows and can run in parallel. The
pipeline-relevant endpoints are SPEC §6.3–§6.4 exactly:

| Endpoint | Permission | Notes |
|---|---|---|
| `GET /organizations/{orgId}/crm/pipeline` | `list:opportunity` | Board data grouped by stage, sums grouped by currency (PIP-AC7) |
| `POST /organizations/{orgId}/crm/opportunities/{id}/advance` | `update:opportunity` | Body: `stage` (open stages only); backward moves allowed, audited (PIP-AC2) |
| `POST /organizations/{orgId}/crm/opportunities/{id}/win` | `win:opportunity` | PIP-AC3; sets `won_at`; no Sales document |
| `POST /organizations/{orgId}/crm/opportunities/{id}/lose` | `lose:opportunity` | PIP-AC4; body: `reason` |
| `POST /organizations/{orgId}/crm/opportunities/{id}/reopen` | `update:opportunity` | `LOST` → `NEGOTIATION`; `WON` must not reopen (PIP-AC5) |

Cross-cutting, in the same file: tenancy isolation (PIP-AC8), permission
matrix, contract conformance, audit (PIP-AC10), module gate (writes
rejected while `crm` disabled; data retained; re-enable restores state).

## Web unit + e2e

Web unit (`apps/web/src/**/*.test.ts(x)`,
`pnpm --filter @avuny/books-web test`, no DB):

- `pipeline-columns.test.ts` — PIP-AC7 grouping/order; sums grouped by
  currency; drag handler calls advance with the target stage.
- `opportunity-transitions.test.ts` — PIP-AC2/AC3/AC4/AC5 action
  availability per stage (advance / win / lose / reopen; `WON` never
  reopens).

E2E (`apps/web/e2e/specs/crm-deal.e2e.ts`, Playwright chromium,
`pnpm test:e2e`, real API on the test DB):

- **Module-disabled journey:** with CRM disabled the pipeline board and
  report render empty; the sidebar has no Opportunities entry.
- **Main journey (deal):** create a Deal from a Lead → advance it through
  the pipeline by drag → win it (see deal TEST-PLAN.md).

## Locales, a11y, regression, codegen

- **Locales en/ar parity:** the resolver adds no user-facing strings, so
  no locale change is expected; if one appears, `pnpm --filter
  @avuny/books-web sync:i18n:check` must pass and contracts
  `locales.test.ts` must pass.
- **A11y:** axe scan on the pipeline board (see e2e above); fix
  violations in the component, not in the test.
- **Regression:** every bug fixed during the build gets a test that fails
  before the fix, named with the issue id.
- **Codegen / typecheck / lint:** `pnpm codegen` with no diff, server +
  web typecheck clean, lint clean. Record the exact commands and their
  output in the module PROGRESS verification log.

## Checklist

- [x] PIP-AC1–PIP-AC8, PIP-AC10 mapped to passing tests in `dev` (Deal P0–P5)
- [x] PIP-AC9, PIP-AC11 evidenced by code inspection + grep (2026-11-30)
- [x] Stage resolver unit tests written and passing (PIP-P1-02)
- [x] Server rules wired through the resolver; existing lifecycle unit tests pass unmodified (PIP-P2, int suite in CI)
- [x] Web board/actions wired through the resolver; web unit tests green (PIP-P3)
- [x] Full verify green on the final pipeline PR branch; PIP-AC1–PIP-AC11 re-verified (PIP-P4-01)
- [ ] DEAL-P2-03 ticked in `../deal/PROGRESS.md`; #239 closed with a completion comment
