# Test plan — CRM

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

> **Reconciled 2026-11-29 against `SPEC.md` v0.1.** The AC1–AC14 and R1–R15 ids below are SPEC's exact numbering: acceptance criteria from SPEC §11, business rules from SPEC §4. Earlier drafts of this plan used a different numbering (duplicate detection, probability / expected value, convert-creates-opportunity); those concepts are **not** in SPEC and have been removed. Do not tick a row on the basis of any other numbering.

> **Neon / proxy rollback caveat (docs/TESTING.md).** `db.transaction` is a pass-through on Neon HTTP: there is no BEGIN/COMMIT, so a failure in the middle of a "transaction" leaves the earlier writes in place, in production and in these tests. Any rule that relies on rollback (notably conversion, SPEC §3.3 step 5 / R7, and win, R8) **cannot** be asserted as a rollback test until an interactive-transaction driver or `db.batch` lands. Until then, assert the observable equivalent: a second convert fails with `CRM_LEAD_ALREADY_CONVERTED` and creates no second Party, and reconciliation shows exactly one Party, one converted lead, and the Opportunities' `party_id` set — never a duplicate and never a half-converted lead. The same caveat applies to win (R8) and to any multi-write flow below.

## Acceptance criteria to tests

SPEC §11 defines AC1–AC14. Each row maps to at least one unit and one integration test; web/e2e rows are listed where SPEC §7 has UI for the criterion.

| AC | Criterion (SPEC §11, short) | Layer | Test file > name | Status |
|---|---|---|---|---|
| AC1 | Create a Lead creates no Party (R2, R5) | unit | `lead.service.spec.ts` > create lead stores snapshot only; Party service not called | TODO |
| AC1 | Create a Lead creates no Party (R2, R5) | integration | `crm.routes.int.test.ts` > create lead happy path; zero new Parties via Party service; list is org-scoped | TODO |
| AC2 | Lead cannot qualify without name + email or phone; service rejects (R6) | unit | `lead.service.spec.ts` > qualify without contact name / without email and phone is rejected | TODO |
| AC2 | Lead cannot qualify without name + email or phone (R6) | integration | `crm.routes.int.test.ts` > qualify lead without a contact channel is rejected by the service, not only the UI | TODO |
| AC3 | Disqualify without reason rejected `CRM_DISQUALIFY_REASON_REQUIRED`; with reason succeeds and reason visible (R9) | unit | `lead.service.spec.ts` > disqualify without reason rejected; with reason stores it | TODO |
| AC3 | Disqualify without reason rejected (R9) | integration | `crm.routes.int.test.ts` > disqualify without reason is 422; with reason succeeds | TODO |
| AC4 | Convert non-QUALIFIED rejected; convert QUALIFIED creates exactly one Party with active CUSTOMER role, sets `converted_party_id` and Opportunities' `party_id`, moves Lead to CONVERTED; second convert fails `CRM_LEAD_ALREADY_CONVERTED`, no second Party (R7, §3.3) | unit | `lead.service.spec.ts` > convert non-qualified rejected; convert qualified calls Party service once and sets ids | TODO |
| AC4 | Convert QUALIFIED creates exactly one Party (R7, §3.3) | integration | `crm.routes.int.test.ts` > convert happy path; second convert is 409 and creates no second Party | TODO |
| AC4 | Convert QUALIFIED creates exactly one Party (R7, §3.3) | e2e | `crm.e2e.ts` > convert flow: lead detail → convert → Party exists, lead shows converted | TODO |
| AC5 | Opportunity cannot be created without `lead_id`; `lead_id` cannot change after creation (R3) | unit | `opportunity.service.spec.ts` > create without lead_id rejected; update lead_id rejected | TODO |
| AC5 | Opportunity cannot be created without `lead_id` (R3) | integration | `crm.routes.int.test.ts` > create opportunity without lead_id is 422; PATCH lead_id is rejected | TODO |
| AC6 | Opportunity in NEGOTIATION without converted Party cannot be won (`CRM_WIN_REQUIRES_CONVERTED_PARTY`); after conversion it can (R8) | unit | `opportunity.service.spec.ts` > win without party_id rejected; win with party_id succeeds | TODO |
| AC6 | Win requires converted Party (R8) | integration | `crm.routes.int.test.ts` > win before conversion is 409; win after conversion succeeds | TODO |
| AC7 | Lose without reason rejected; with reason succeeds, records `lost_reason` / `lost_at`; LOST can reopen to NEGOTIATION; WON cannot reopen (R8, §3.2) | unit | `opportunity.service.spec.ts` > lose without reason rejected; reopen LOST succeeds; reopen WON rejected | TODO |
| AC7 | Lose / reopen rules (R8, §3.2) | integration | `crm.routes.int.test.ts` > lose without reason is 422; reopen WON is 409 | TODO |
| AC8 | Generic PATCH supplying status/stage rejected `CRM_INVALID_TRANSITION`; only lifecycle endpoints change status/stage (R10) | unit | `lead.service.spec.ts` / `opportunity.service.spec.ts` > update with status / stage field is rejected | TODO |
| AC8 | Generic PATCH status/stage rejected (R10) | integration | `crm.routes.int.test.ts` > PATCH lead with status is 409; PATCH opportunity with stage is 409 | TODO |
| AC9 | Activity with zero or two parents rejected (`CRM_ACTIVITY_PARENT_REQUIRED`); TASK without `due_at` rejected; completing a TASK does not change parent status/stage (R11, R12) | unit | `activity.service.spec.ts` > create with zero / two parents rejected; TASK without due_at rejected; completeTask leaves parent unchanged | TODO |
| AC9 | Activity parent + TASK rules (R11, R12) | integration | `crm.routes.int.test.ts` > create activity with two parents is 422; complete TASK leaves parent status/stage unchanged | TODO |
| AC10 | Money is `bigint` minor units; negative amounts rejected; pipeline sums grouped by currency, never mixed (R4, INV-CRM-6) | unit | `opportunity.service.spec.ts` > negative amount_minor rejected; sums grouped by currency_code | TODO |
| AC10 | Money minor units, grouped by currency (R4) | integration | `crm.routes.int.test.ts` > pipeline sums are per currency; negative amount is 422 | TODO |
| AC10 | Money minor units, grouped by currency (R4) | web unit | `pipeline-board.test.tsx` > groups opportunities by stage, sums per currency, in stage order, empty stage renders | TODO |
| AC11 | User from org A cannot read, list, update or delete org B's Leads, Opportunities or Activities (404 / empty) (R1, INV-CRM-5) | integration | `crm.routes.int.test.ts` > get / list / update other-org lead, opportunity and activity are 404 / empty | TODO |
| AC12 | CRM module disabled: writes rejected (`CRM_MODULE_DISABLED`, 403), data retained, re-enabling restores exact prior state (R14, §3.4) | integration | `crm.routes.int.test.ts` > every CRM write with module disabled is 403; data retained after re-enable | TODO |
| AC12 | CRM module disabled rejects writes (R14, §3.4) | e2e | `crm.e2e.ts` > module-disabled journey: CRM nav hidden, direct route shows "Module not enabled", no CRM data reachable | TODO |
| AC13 | Sales disabled: full CRM flow (create → qualify → convert → win) works; no Sales document created (INV-CRM-8, §9) | integration | `crm.routes.int.test.ts` > convert and win with Sales disabled succeed; no Sales document is created | TODO |
| AC13 | Sales disabled: full flow works (INV-CRM-8, §9) | e2e | `crm.e2e.ts` > convert flow with Sales disabled: no invoice is offered; opportunity still wins | TODO |
| AC13 | Sales disabled: full flow works (INV-CRM-8, §9) | web unit | `convert-dialog.test.tsx` > Sales-disabled state hides invoicing copy and shows the degraded notice | TODO |
| AC14 | Every status/stage transition, conversion, win, loss and reopen writes an audit entry with actor, organization, previous and new values; audit metadata contains ids and field names only (R15) | integration | `crm.routes.int.test.ts` > each mutating route writes one activity-log/audit entry with actor, org, entity, previous and new values | TODO |

## Business rules to tests

SPEC §4 defines R1–R15. Each rule gets at least one passing case and one rejecting case; each state transition gets a legal-move case and an illegal-move case.

| Rule | Layer | Test file > name | Status |
|---|---|---|---|
| R1 Tenant isolation | unit | `lead.service.spec.ts` / `opportunity.service.spec.ts` / `activity.service.spec.ts` > service receives organization from session, never from a client-supplied tenant id | TODO |
| R1 Tenant isolation | integration | `crm.routes.int.test.ts` > org B sees 404 / empty for org A rows (see AC11) | TODO |
| R2 Lead creation creates no Party | unit | `lead.service.spec.ts` > create lead does not call Party service (see AC1) | TODO |
| R3 One Lead per Opportunity | unit | `opportunity.service.spec.ts` > create without lead_id rejected; lead_id immutable (see AC5) | TODO |
| R4 Amount is minor units | unit | `opportunity.service.spec.ts` > amount_minor bigint >= 0; no float; sums grouped by currency (see AC10) | TODO |
| R5 Owner is a single user | unit | `lead.service.spec.ts` / `opportunity.service.spec.ts` > create without owner_id rejected; owner change allowed | TODO |
| R6 Qualification bar | unit | `lead.service.spec.ts` > qualify without name / without email or phone rejected (see AC2) | TODO |
| R7 Conversion requires qualification | unit | `lead.service.spec.ts` > convert non-qualified rejected; convert sets converted_party_id + Opportunities' party_id in one transaction (see AC4) | TODO |
| R8 Win / lose rules | unit | `opportunity.service.spec.ts` > win only from NEGOTIATION with party_id; lose only from NEGOTIATION with reason (see AC6, AC7) | TODO |
| R9 Disqualify needs a reason | unit | `lead.service.spec.ts` > disqualify without reason rejected (see AC3) | TODO |
| R10 No silent status writes | unit | `lead.service.spec.ts` / `opportunity.service.spec.ts` > generic update with status / stage rejected (see AC8) | TODO |
| R11 Exactly one activity parent | unit | `activity.service.spec.ts` > zero / two parents rejected (see AC9) | TODO |
| R12 Follow-ups do not drive status | unit | `activity.service.spec.ts` > completing / creating / missing a TASK does not change parent status/stage (see AC9) | TODO |
| R13 No duplicate customer identity | unit | `lead.service.spec.ts` > conversion uses Party service only; no customer table or sync is created | TODO |
| R14 Disable never deletes | unit | `lead.service.spec.ts` / `opportunity.service.spec.ts` > service rejects writes when `crm` is disabled/suspended (see AC12) | TODO |
| R15 Every transition is audited | integration | `crm.routes.int.test.ts` > each transition writes an audit entry with ids and field names only, no personal data in metadata (see AC14) | TODO |

## Unit tests

- One spec per service, named after the SPEC rule id: `lead.service.spec.ts` (R1, R2, R5, R6, R7, R9, R10, R13), `opportunity.service.spec.ts` (R1, R3, R4, R5, R8, R10), `activity.service.spec.ts` (R1, R11, R12), plus the module-gate rule (R14) and audit rule (R15) in each service spec where they apply. Conversion (`convertLead`) is a Lead lifecycle method (SPEC §6.3) and is tested in `lead.service.spec.ts`; there is no separate conversion service in SPEC.
- Services under test are built with fakes from the module's `testing.ts` (in-memory repositories, fake Party adapter). **Never import production `deps.ts` in a unit test** — a unit test that needs the real container is an integration test and belongs in `*.routes.int.test.ts`.
- Each rule gets at least one passing case and one rejecting case; each state transition gets a legal-move case and an illegal-move case (lead: R6/R9/R10; opportunity stage: R8/R10; activity completion: R12).
- Money: amounts are bigint minor units, strings in DTOs. There is **no probability / expected-value field in SPEC** — do not test one.
- Run: `pnpm --filter @avuny/books-server test`. Services at least 85% lines (TESTING-PLAN §4); do not chase a global number.

## Integration tests — per endpoint

File: `apps/server/src/modules/crm/crm.routes.int.test.ts` (split per resource — `lead.routes.int.test.ts`, `opportunity.routes.int.test.ts`, `activity.routes.int.test.ts` — only if the single file grows past a readable size; the per-endpoint matrix below stays the same either way). Real app + real test DB (`pnpm --filter @avuny/books-server test:int`). Every test creates its own user and organization through the real endpoints; no direct DB inserts except seed data; no per-test rollback exists, so tests never share rows and can run in parallel. Do not run integration tests and e2e at the same time against the same database.

Endpoints are SPEC §6.4 exactly (prefix `/organizations/{orgId}/crm/…`, permissions as listed). For **each** endpoint below, cover: 401 unauthenticated, 403 without the permission, tenant isolation (org B sees 404/403, never data), 422 validation, each domain error code, happy path, and one audit/activity-log entry.

| Endpoint | Permission | Notes |
|---|---|---|
| `GET /organizations/{orgId}/crm/leads` (offset-paginated list) | `list:lead` | Filters: status, owner_id, source, search; empty list; pagination |
| `GET /organizations/{orgId}/crm/leads/options` (cursor-paginated) | `list:lead` | `{ id, name }` options for selectors |
| `POST /organizations/{orgId}/crm/leads` | `create:lead` | R2, R5; 422; no Party created |
| `GET /organizations/{orgId}/crm/leads/{id}` | `read:lead` | 404 for other-org lead; with opportunities summary |
| `PATCH /organizations/{orgId}/crm/leads/{id}` | `update:lead` | R10: status field rejected (AC8) |
| `POST /organizations/{orgId}/crm/leads/{id}/qualify` | `update:lead` | R6; AC2 |
| `POST /organizations/{orgId}/crm/leads/{id}/disqualify` | `update:lead` | R9; AC3; body: `reason` |
| `POST /organizations/{orgId}/crm/leads/{id}/convert` | `update:lead` | R7, §3.3; AC4; second convert is 409 |
| `POST /organizations/{orgId}/crm/leads/{id}/reopen` | `update:lead` | DISQUALIFIED → NEW; clears reason |
| `GET /organizations/{orgId}/crm/opportunities` | `list:opportunity` | Filters: stage, owner_id, lead_id, party_id, close-date range |
| `GET /organizations/{orgId}/crm/opportunities/options` | `list:opportunity` | `{ id, name }` options |
| `POST /organizations/{orgId}/crm/opportunities` | `create:opportunity` | R3, R4; 422 |
| `GET /organizations/{orgId}/crm/opportunities/{id}` | `read:opportunity` | 404 for other-org opportunity; with activities |
| `PATCH /organizations/{orgId}/crm/opportunities/{id}` | `update:opportunity` | R10: stage field rejected (AC8) |
| `POST /organizations/{orgId}/crm/opportunities/{id}/advance` | `update:opportunity` | R8/R10; body: `stage`; backward moves between open stages allowed, audited |
| `POST /organizations/{orgId}/crm/opportunities/{id}/win` | `update:opportunity` | R8; AC6; sets `won_at`; no Sales document (AC13) |
| `POST /organizations/{orgId}/crm/opportunities/{id}/lose` | `update:opportunity` | R8; AC7; body: `reason` |
| `POST /organizations/{orgId}/crm/opportunities/{id}/reopen` | `update:opportunity` | LOST → NEGOTIATION; WON must not reopen (AC7) |
| `GET /organizations/{orgId}/crm/activities` | `list:crm_activity` | Filters: lead_id / opportunity_id, type, completed, overdue |
| `POST /organizations/{orgId}/crm/activities` | `create:crm_activity` | R11; TASK requires `due_at` (AC9) |
| `POST /organizations/{orgId}/crm/activities/{id}/complete` | `update:crm_activity` | TASK only; R12 (AC9) |
| `GET /organizations/{orgId}/crm/pipeline` | `list:opportunity` | Board data grouped by stage, sums grouped by currency (AC10, §10) |

SPEC §6.4 defines **no** `DELETE` routes and no `convert:lead`, `move-stage`, or `follow-ups` endpoints in v1; do not test for them. Soft-delete permissions (`delete:lead`, `delete:opportunity`, `delete:crm_activity`, SPEC §8) are service/permission behaviour, not routes in this table.

Cross-cutting, in the same file:

- **Tenancy isolation (TESTING-PLAN §3.1):** for each route above, data created in org A is invisible to org B (404 or 403, never data). Generate from the OpenAPI document so new routes are covered automatically.
- **Permission matrix (§3.2):** table of route × role (owner, admin, viewer, custom, no membership, other tenant) expecting 200/403/404. Fails if a route has no declared permission.
- **Contract conformance (§3.3):** validate real responses against the OpenAPI schema (zod parse).
- **Audit (§3.8):** each mutation emits exactly one entry with actor, org, entity (AC14).
- **Module gate (AC12 / R14):** with `crm` disabled, every route above is rejected; with `crm` suspended, writes are rejected and only explicitly approved recovery reads (if the SPEC defines any) are allowed. These cases run with the module state toggled through the real organization-module endpoints, not by mocking the gate.

## Conversion and win — concurrency and reconciliation

CRM has no posting document with a stock/journal reconciliation, so the "posting documents" checklist item maps to conversion and win instead:

- **Conversion is not idempotent-replay (R7, §3.3).** SPEC defines no idempotency key for conversion. A second `convertLead` on a `CONVERTED` lead MUST fail with `CRM_LEAD_ALREADY_CONVERTED` (409) and MUST NOT create a second Party. Do not test for a same-key replay returning the same result.
- **Concurrency:** two parallel converts of the same lead; exactly one wins, the other gets the already-converted domain error, and reconciliation shows exactly one Party + one converted lead.
- **Reconciliation:** after convert, `lead.status = CONVERTED`, `lead.converted_party_id` points at the created Party, and every open Opportunity of that Lead has its `party_id` set to the new Party. After win with Sales enabled, no Sales document is created by CRM (SPEC §9, D-CRM-5 OPEN); with Sales disabled, no Sales record exists either. SPEC defines no `converted_opportunity_id` field — do not assert one.
- **Rollback caveat:** because `db.transaction` is a pass-through on Neon HTTP (see the note at the top), a mid-conversion failure cannot be asserted to roll back. If the interactive-transaction driver lands, add a test that injects a failure at the Party-creation step and asserts no Party and no converted lead persist. Until then, the second-convert-409 + reconciliation tests above are the acceptance bar, and any conversion failure path must be covered by a regression test showing the lead is left in a recoverable state (not half-converted).

## Web unit + e2e

Web unit (`apps/web/src/**/*.test.ts(x)`, `pnpm --filter @avuny/books-web test`, no DB):

- `lead-form.test.tsx` — validation messages, duplicate warning copy from locales, never hardcoded. (No Party picker that creates a Party: lead creation creates no Party, R2.)
- `pipeline-board.test.tsx` — AC10 grouping/order; sums grouped by currency; drag handler calls advance with the target stage; optimistic update rolls back on failure.
- `convert-dialog.test.tsx` — AC4/AC13: shows the Party that will be created (name, email, phone from the Lead snapshot) and that conversion cannot be undone; Sales-disabled state hides invoicing copy and shows the degraded notice. It does **not** create an Opportunity — conversion sets `party_id` on the Lead's existing Opportunities (R7).
- `opportunity-form.test.tsx` — amount input in minor units, currency, expected-close date.
- `follow-ups-list.test.tsx` — overdue badge, complete action in place (R12: completing a TASK does not change parent status).
- `use-crm-permissions.test.ts` — permission-gated actions hide when the role lacks them (UI only; the server still enforces).

E2E (`apps/web/e2e/specs/crm.e2e.ts`, Playwright chromium, `pnpm test:e2e`, real API on the test DB; copy from contracts locales via `e2e/support/copy.ts`, never hardcoded):

- **Main journey:** create a lead → log an activity and set a follow-up TASK → qualify the lead → convert to customer → advance the opportunity through the pipeline by drag → win it. Assert each step in the UI and that the pipeline board reflects it.
- **Convert flow journey:** same as above from the lead detail, including the Sales-disabled variant (no invoice is offered; the opportunity still wins).
- **Permission-denied journey:** a viewer/restricted user cannot create, edit, convert, or win; forbidden screens show the denied state and no CRM write action is reachable.
- **Module-disabled journey:** with `crm` disabled, the CRM nav entry is hidden and a direct route shows "Module not enabled"; with `crm` suspended, the suspended page is shown and no write action is offered.
- **A11y:** axe scan (`@axe-core/playwright`) on the leads list, the pipeline board, and the lead form dialog.
- **RTL:** Arabic switch with an RTL screenshot of the leads list and the pipeline board.

## Test builders

- Add seeded builders to `apps/server/src/api/test-support`: `createLead`, `createOpportunity`, `createActivity` — each built **through the real endpoints** (create org, user first), never by direct DB insert except seed data. Builders accept overrides (status, stage, due date, owner) and return the created ids.
- E2E reuses the same builders via the API where the journey needs pre-existing data, so journeys start from a known state without duplicating setup in the spec.

## Locales, a11y, regression, codegen

- **Locales en/ar parity:** `pnpm --filter @avuny/books-web sync:i18n:check` passes; contracts `locales.test.ts` passes; no raw keys rendered anywhere in CRM screens (list, board, forms, convert dialog, denied/suspended pages).
- **A11y:** axe scan on the leads list, pipeline board, and lead form (see e2e above); fix violations in the component, not in the test.
- **Regression:** every bug fixed during the build gets a test that fails before the fix, named with the issue id (for example `crm.routes.int.test.ts > #<issue> convert twice creates one opportunity`).
- **Codegen / typecheck / lint:** `pnpm codegen` with no diff, server + web typecheck clean, lint clean. Record the exact commands and their output in the module PROGRESS verification log.

## Checklist

- [ ] Unit: each service rule and state transition (by SPEC rule id R1–R15)
- [ ] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry (SPEC §6.4 endpoints)
- [ ] Conversion/win: second-convert 409, concurrency (exactly one Party), reconciliation (converted lead + Opportunities' party_id; no Sales document)
- [ ] Test builders added to test-support (through real endpoints)
- [ ] e2e main journey + permission-denied journey (plus module-disabled journey)
- [ ] Locales en/ar parity, no raw keys
- [ ] a11y scan on list, pipeline board, and form
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint
- [ ] AC1–AC14 all green with evidence (SPEC §11)
