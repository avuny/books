# Test plan — Deals (Opportunities)

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing;
record the command in PROGRESS verification log.

> **Reconciled 2026-11-29 against `deal/SPEC.md` v0.1 and canonical
> `../crm/SPEC.md` v0.1.** The DEAL-AC1–AC9 and DEAL-R1–DEAL-R8 ids below are
> this split's exact numbering: acceptance criteria from deal SPEC §11,
> business rules from deal SPEC §4. Each DEAL-AC / DEAL-R maps to the global
> AC / R in the cross-reference tables in SPEC §§4 and 11 — a test that cites
> a DEAL-AC / DEAL-R thereby covers the global criterion / rule. Do not tick
> a row on the basis of any other numbering. There is **no probability /
> expected-value field** in SPEC — do not test one. There are **no quotation
> fields** in CRM (D-CRM-10) — do not test for them.

> **Neon / proxy rollback caveat (docs/TESTING.md).** `db.transaction` is a
> pass-through on Neon HTTP: there is no BEGIN/COMMIT, so a failure in the
> middle of a "transaction" leaves the earlier writes in place, in production
> and in these tests. Any rule that relies on rollback (notably win, DEAL-R5)
> **cannot** be asserted as a rollback test until an interactive-transaction
> driver or `db.batch` lands. Until then, assert the observable equivalent:
> a failed win leaves the Deal in `NEGOTIATION` with no `won_at` and no Sales
> document, and reconciliation shows the Deal unchanged.

## Acceptance criteria to tests

Deal SPEC §11 defines DEAL-AC1–AC9. Each row maps to at least one unit and
one integration test; web/e2e rows are listed where SPEC §7 has UI for the
criterion.

| AC | Criterion (SPEC §11, short) | Layer | Test file > name | Status |
|---|---|---|---|---|
| DEAL-AC1 | Deal cannot be created without `lead_id`; `lead_id` cannot change after creation (DEAL-R2; global AC5) | unit | `opportunity.service.spec.ts` > create without lead_id rejected; update lead_id rejected | TODO |
| DEAL-AC1 | Deal cannot be created without `lead_id` (DEAL-R2) | integration | `crm.routes.int.test.ts` > create opportunity without lead_id is 422; PATCH lead_id is rejected | TODO |
| DEAL-AC2 | Deal in NEGOTIATION without converted Party cannot be won (`CRM_WIN_REQUIRES_CONVERTED_PARTY`); after conversion it can (DEAL-R5; global AC6) | unit | `opportunity.service.spec.ts` > win without party_id rejected; win with party_id succeeds | TODO |
| DEAL-AC2 | Win requires converted Party (DEAL-R5) | integration | `crm.routes.int.test.ts` > win before conversion is 409; win after conversion succeeds | TODO |
| DEAL-AC3 | Lose without reason rejected; with reason succeeds, records `lost_reason` / `lost_at`; LOST can reopen to NEGOTIATION; WON cannot reopen (DEAL-R5; global AC7) | unit | `opportunity.service.spec.ts` > lose without reason rejected; reopen LOST succeeds; reopen WON rejected | TODO |
| DEAL-AC3 | Lose / reopen rules (DEAL-R5) | integration | `crm.routes.int.test.ts` > lose without reason is 422; reopen WON is 409 | TODO |
| DEAL-AC4 | Generic PATCH supplying a stage rejected `CRM_INVALID_TRANSITION`; only lifecycle endpoints change stage (DEAL-R6; global AC8) | unit | `opportunity.service.spec.ts` > update with stage field is rejected | TODO |
| DEAL-AC4 | Generic PATCH stage rejected (DEAL-R6) | integration | `crm.routes.int.test.ts` > PATCH opportunity with stage is 409 | TODO |
| DEAL-AC5 | Money is `bigint` minor units; negative amounts rejected; pipeline sums grouped by currency, never mixed (DEAL-R3; global AC10) | unit | `opportunity.service.spec.ts` > negative amount_minor rejected; sums grouped by currency_code | TODO |
| DEAL-AC5 | Money minor units, grouped by currency (DEAL-R3) | integration | `crm.routes.int.test.ts` > pipeline sums are per currency; negative amount is 422 | TODO |
| DEAL-AC5 | Money minor units, grouped by currency (DEAL-R3) | web unit | `pipeline-board.test.tsx` > groups opportunities by stage, sums per currency, in stage order, empty stage renders | TODO |
| DEAL-AC6 | User from org A cannot read, list, update or delete org B's Deals (404 / empty) (DEAL-R1; global AC11) | integration | `crm.routes.int.test.ts` > get / list / update other-org opportunity are 404 / empty | TODO |
| DEAL-AC7 | CRM module disabled: writes rejected (`CRM_MODULE_DISABLED`, 403), data retained, re-enabling restores exact prior state (DEAL-R7; global AC12) | integration | `crm.routes.int.test.ts` > every deal write with module disabled is 403; data retained after re-enable | TODO |
| DEAL-AC7 | CRM module disabled rejects writes (DEAL-R7) | e2e | `crm.e2e.ts` > module-disabled journey: CRM nav hidden, direct route shows "Module not enabled", no deal data reachable | TODO |
| DEAL-AC8 | Sales disabled: full deal flow (create → advance → win, after Lead conversion) works; no Sales document created (global AC13) | integration | `crm.routes.int.test.ts` > win with Sales disabled succeeds; no Sales document is created | TODO |
| DEAL-AC8 | Sales disabled: full flow works | e2e | `crm.e2e.ts` > deal journey with Sales disabled: no invoice is offered; opportunity still wins | TODO |
| DEAL-AC9 | Every stage transition, win, loss and reopen writes an audit entry with actor, organization, previous and new values; audit metadata contains ids and field names only (DEAL-R8; global AC14) | integration | `crm.routes.int.test.ts` > each mutating deal route writes one activity-log/audit entry with actor, org, entity, previous and new values | TODO |

## Business rules to tests

Deal SPEC §4 defines DEAL-R1–DEAL-R8. Each rule gets at least one passing
case and one rejecting case; each state transition gets a legal-move case and
an illegal-move case.

| Rule | Layer | Test file > name | Status |
|---|---|---|---|
| DEAL-R1 Tenant isolation | unit | `opportunity.service.spec.ts` > service receives organization from session, never from a client-supplied tenant id | TODO |
| DEAL-R1 Tenant isolation | integration | `crm.routes.int.test.ts` > org B sees 404 / empty for org A deals (see DEAL-AC6) | TODO |
| DEAL-R2 One Lead per Deal | unit | `opportunity.service.spec.ts` > create without lead_id rejected; lead_id immutable (see DEAL-AC1) | TODO |
| DEAL-R3 Amount is minor units | unit | `opportunity.service.spec.ts` > amount_minor bigint >= 0; no float; sums grouped by currency (see DEAL-AC5) | TODO |
| DEAL-R4 Owner is a single user | unit | `opportunity.service.spec.ts` > create without owner_id rejected; owner change allowed | TODO |
| DEAL-R5 Win / lose rules | unit | `opportunity.service.spec.ts` > win only from NEGOTIATION with party_id; lose only from NEGOTIATION with reason (see DEAL-AC2, DEAL-AC3) | TODO |
| DEAL-R6 No silent stage writes | unit | `opportunity.service.spec.ts` > generic update with stage rejected (see DEAL-AC4) | TODO |
| DEAL-R7 Disable never deletes | unit | `opportunity.service.spec.ts` > service rejects writes when `crm` is disabled/suspended (see DEAL-AC7) | TODO |
| DEAL-R8 Every transition is audited | integration | `crm.routes.int.test.ts` > each transition writes an audit entry with ids and field names only, no personal data in metadata (see DEAL-AC9) | TODO |

## Unit tests

- One spec per service, named after the SPEC rule id:
  `opportunity.service.spec.ts` (DEAL-R1–DEAL-R8). Conversion
  (`convertLead`) is a Lead lifecycle method and is tested in the lead
  split's `lead.service.spec.ts`; there is no separate conversion service in
  this split. Activities are tested in the activity split.
- Services under test are built with fakes from the module's `testing.ts`
  (in-memory repositories, fake Party adapter). **Never import production
  `deps.ts` in a unit test** — a unit test that needs the real container is
  an integration test and belongs in `*.routes.int.test.ts`.
- Each rule gets at least one passing case and one rejecting case; each state
  transition gets a legal-move case and an illegal-move case (stage moves:
  DEAL-R5/R6; win/lose/reopen: DEAL-R5).
- Money: amounts are bigint minor units, strings in DTOs. There is **no
  probability / expected-value field** in SPEC — do not test one.
- Run: `pnpm --filter @avuny/books-server test`. Services at least 85% lines
  (TESTING-PLAN §4); do not chase a global number.

## Integration tests — per endpoint

File: `apps/server/src/modules/crm/crm.routes.int.test.ts` (split per
resource — `opportunity.routes.int.test.ts` — only if the single file grows
past a readable size; the per-endpoint matrix below stays the same either
way). Real app + real test DB
(`pnpm --filter @avuny/books-server test:int`). Every test creates its own
user and organization through the real endpoints; no direct DB inserts
except seed data; no per-test rollback exists, so tests never share rows and
can run in parallel. Do not run integration tests and e2e at the same time
against the same database.

Endpoints are SPEC §6.4 exactly (prefix `/organizations/{orgId}/crm/…`,
permissions as listed). For **each** endpoint below, cover: 401
unauthenticated, 403 without the permission, tenant isolation (org B sees
404/403, never data), 422 validation, each domain error code, happy path, and
one audit/activity-log entry.

| Endpoint | Permission | Notes |
|---|---|---|
| `GET /organizations/{orgId}/crm/opportunities` (offset-paginated list) | `list:opportunity` | Filters: stage, owner_id, lead_id, party_id, close-date range |
| `GET /organizations/{orgId}/crm/opportunities/options` (cursor-paginated) | `list:opportunity` | `{ id, name }` options |
| `POST /organizations/{orgId}/crm/opportunities` | `create:opportunity` | DEAL-R2, DEAL-R3; 422 |
| `GET /organizations/{orgId}/crm/opportunities/{id}` | `read:opportunity` | 404 for other-org deal; with activities |
| `PATCH /organizations/{orgId}/crm/opportunities/{id}` | `update:opportunity` | DEAL-R6: stage field rejected (DEAL-AC4); DEAL-R2: lead_id change rejected |
| `POST /organizations/{orgId}/crm/opportunities/{id}/advance` | `update:opportunity` | DEAL-R5/R6; body: `stage`; backward moves between open stages allowed, audited |
| `POST /organizations/{orgId}/crm/opportunities/{id}/win` | `win:opportunity` | DEAL-R5; DEAL-AC2; sets `won_at`; no Sales document (DEAL-AC8) |
| `POST /organizations/{orgId}/crm/opportunities/{id}/lose` | `lose:opportunity` | DEAL-R5; DEAL-AC3; body: `reason` |
| `POST /organizations/{orgId}/crm/opportunities/{id}/reopen` | `update:opportunity` | LOST → NEGOTIATION; WON must not reopen (DEAL-AC3) |
| `GET /organizations/{orgId}/crm/pipeline` | `list:opportunity` | Board data grouped by stage, sums grouped by currency (DEAL-AC5, §10) |

SPEC §6.4 defines **no** `DELETE` routes in v1; do not test for them.
Soft-delete permission (`delete:opportunity`, SPEC §8) is service/permission
behaviour, not a route in this table.

Cross-cutting, in the same file:

- **Tenancy isolation (TESTING-PLAN §3.1):** for each route above, data
  created in org A is invisible to org B (404 or 403, never data). Generate
  from the OpenAPI document so new routes are covered automatically.
- **Permission matrix (§3.2):** table of route × role (owner, admin, viewer,
  custom, no membership, other tenant) expecting 200/403/404. Fails if a
  route has no declared permission.
- **Contract conformance (§3.3):** validate real responses against the
  OpenAPI schema (zod parse).
- **Audit (§3.8):** each mutation emits exactly one entry with actor, org,
  entity (DEAL-AC9).
- **Module gate (DEAL-AC7 / DEAL-R7):** with `crm` disabled, every route
  above is rejected; with `crm` suspended, writes are rejected and only
  explicitly approved recovery reads (if the SPEC defines any) are allowed.
  These cases run with the module state toggled through the real
  organization-module endpoints, not by mocking the gate.

## Win — concurrency and reconciliation

Deals have no posting document with a stock/journal reconciliation, so the
"posting documents" checklist item maps to win instead:

- **Win is not idempotent-replay.** A second `winOpportunity` on a `WON`
  Deal MUST fail with `CRM_INVALID_TRANSITION` (409) and MUST NOT create a
  Sales document. Do not test for a same-key replay returning the same result.
- **Concurrency:** two parallel wins of the same Deal; exactly one wins, the
  other gets the invalid-transition domain error, and reconciliation shows
  exactly one `WON` Deal with one `won_at`.
- **Reconciliation:** after win, `stage = WON`, `won_at` is set, and no Sales
  document exists (SPEC §9, D-CRM-5 OPEN); with Sales disabled, no Sales
  record exists either.
- **Rollback caveat:** because `db.transaction` is a pass-through on Neon
  HTTP (see the note at the top), a mid-win failure cannot be asserted to
  roll back. If the interactive-transaction driver lands, add a test that
  injects a failure at the win step and asserts no `won_at` and no Sales
  document persist. Until then, the failed-win-leaves-Deal-unchanged +
  reconciliation tests above are the acceptance bar.

## Web unit + e2e

Web unit (`apps/web/src/**/*.test.ts(x)`,
`pnpm --filter @avuny/books-web test`, no DB):

- `pipeline-board.test.tsx` — DEAL-AC5 grouping/order; sums grouped by
  currency; drag handler calls advance with the target stage; optimistic
  update rolls back on failure.
- `opportunity-form.test.tsx` — amount input in minor units, currency,
  expected-close date.
- `use-crm-permissions.test.ts` — permission-gated actions hide when the role
  lacks them (UI only; the server still enforces).

E2E (`apps/web/e2e/specs/crm.e2e.ts`, Playwright chromium,
`pnpm test:e2e`, real API on the test DB; copy from contracts locales via
`e2e/support/copy.ts`, never hardcoded):

- **Main journey:** create a Deal from a Lead → advance it through the
  pipeline by drag → win it. Assert each step in the UI and that the
  pipeline board reflects it.
- **Deal journey with Sales disabled:** same as above (after Lead
  conversion); no invoice is offered; the Deal still wins.
- **Permission-denied journey:** a viewer/restricted user cannot create,
  edit, advance, or win; forbidden screens show the denied state and no deal
  write action is reachable.
- **Module-disabled journey:** with `crm` disabled, the CRM nav entry is
  hidden and a direct route shows "Module not enabled"; with `crm`
  suspended, the suspended page is shown and no write action is offered.
- **A11y:** axe scan (`@axe-core/playwright`) on the deal list, the pipeline
  board, and the deal form dialog.
- **RTL:** Arabic switch with an RTL screenshot of the deal list and the
  pipeline board.

## Test builders

- Add a seeded builder to `apps/server/src/api/test-support`:
  `createOpportunity` — built **through the real endpoints** (create org,
  user, Lead first), never by direct DB insert except seed data. The builder
  accepts overrides (stage, amount, currency, due date, owner) and returns
  the created id.
- E2E reuses the same builder via the API where the journey needs
  pre-existing data, so journeys start from a known state without duplicating
  setup in the spec.

## Locales, a11y, regression, codegen

- **Locales en/ar parity:** `pnpm --filter @avuny/books-web sync:i18n:check`
  passes; contracts `locales.test.ts` passes; no raw keys rendered anywhere
  in deal screens (list, board, forms, denied/suspended pages).
- **A11y:** axe scan on the deal list, pipeline board, and form (see e2e
  above); fix violations in the component, not in the test.
- **Regression:** every bug fixed during the build gets a test that fails
  before the fix, named with the issue id.
- **Codegen / typecheck / lint:** `pnpm codegen` with no diff, server + web
  typecheck clean, lint clean. Record the exact commands and their output in
  the module PROGRESS verification log.

## Checklist

- [ ] Unit: each service rule and state transition (by SPEC rule id DEAL-R1–DEAL-R8)
- [ ] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry (SPEC §6.4 endpoints)
- [ ] Win: second-win 409, concurrency (exactly one WON), reconciliation (WON + `won_at`; no Sales document)
- [ ] Test builders added to test-support (through real endpoints)
- [ ] e2e main journey + permission-denied journey (plus module-disabled journey)
- [ ] Locales en/ar parity, no raw keys
- [ ] a11y scan on list, pipeline board, and form
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint
- [ ] DEAL-AC1–AC9 all green with evidence (SPEC §11)
