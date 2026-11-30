# Test plan — CRM Lead split

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing; record the command in PROGRESS verification log.

> **Reconciled 2026-11-29 against `SPEC.md` v0.1 (this split) and canonical CRM
> SPEC v0.1.** The LEAD-AC1–LEAD-AC8 and LEAD-R1–LEAD-R10 ids below are this
> split's numbering (SPEC §4, §11); each maps to a global AC/R (see the
> cross-reference table in SPEC §11). Do not tick a row on the basis of any
> other numbering. Opportunity, Activity, money, and win/lose tests belong to
> the companion splits, not here.

> **Neon / proxy rollback caveat (docs/TESTING.md).** `db.transaction` is a pass-through on Neon HTTP: there is no BEGIN/COMMIT, so a failure in the middle of a "transaction" leaves the earlier writes in place, in production and in these tests. Any rule that relies on rollback (notably conversion, SPEC §3.3 step 5 / LEAD-R5) **cannot** be asserted as a rollback test until an interactive-transaction driver or `db.batch` lands. Until then, assert the observable equivalent: a second convert fails with `CRM_LEAD_ALREADY_CONVERTED` and creates no second Party, and reconciliation shows exactly one Party, one converted lead, and the Opportunities' `party_id` set — never a duplicate and never a half-converted lead. The same caveat applies to any multi-write flow below.

## Acceptance criteria to tests

SPEC §11 defines LEAD-AC1–LEAD-AC8. Each row maps to at least one unit and one integration test; web/e2e rows are listed where SPEC §7 has UI for the criterion.

| AC | Criterion (SPEC §11, short) | Layer | Test file > name | Status |
|---|---|---|---|---|
| LEAD-AC1 | Create a Lead creates no Party (LEAD-R2, LEAD-R3) | unit | `lead.service.spec.ts` > create lead stores snapshot only; Party service not called | TODO |
| LEAD-AC1 | Create a Lead creates no Party (LEAD-R2, LEAD-R3) | integration | `lead.routes.int.test.ts` > create lead happy path; zero new Parties via Party service; list is org-scoped | TODO |
| LEAD-AC2 | Lead cannot qualify without name + email or phone; service rejects (LEAD-R4) | unit | `lead.service.spec.ts` > qualify without contact name / without email and phone is rejected | TODO |
| LEAD-AC2 | Lead cannot qualify without name + email or phone (LEAD-R4) | integration | `lead.routes.int.test.ts` > qualify lead without a contact channel is rejected by the service, not only the UI | TODO |
| LEAD-AC3 | Disqualify without reason rejected `CRM_DISQUALIFY_REASON_REQUIRED`; with reason succeeds and reason visible (LEAD-R6) | unit | `lead.service.spec.ts` > disqualify without reason rejected; with reason stores it | TODO |
| LEAD-AC3 | Disqualify without reason rejected (LEAD-R6) | integration | `lead.routes.int.test.ts` > disqualify without reason is 422; with reason succeeds | TODO |
| LEAD-AC4 | Convert non-QUALIFIED rejected; convert QUALIFIED creates exactly one Party with active CUSTOMER role, sets `converted_party_id` and Opportunities' `party_id`, moves Lead to CONVERTED; second convert fails `CRM_LEAD_ALREADY_CONVERTED`, no second Party (LEAD-R5, §3.3) | unit | `lead.service.spec.ts` > convert non-qualified rejected; convert qualified calls Party service once and sets ids | TODO |
| LEAD-AC4 | Convert QUALIFIED creates exactly one Party (LEAD-R5, §3.3) | integration | `lead.routes.int.test.ts` > convert happy path; second convert is 409 and creates no second Party | TODO |
| LEAD-AC4 | Convert QUALIFIED creates exactly one Party (LEAD-R5, §3.3) | e2e | `crm-lead.e2e.ts` > convert flow: lead detail → convert → Party exists, lead shows converted | TODO |
| LEAD-AC5 | User from org A cannot read, list, update or delete org B's Leads (404 / empty) (LEAD-R1) | integration | `lead.routes.int.test.ts` > get / list / update / delete other-org lead are 404 / empty | TODO |
| LEAD-AC6 | CRM module disabled: Lead writes rejected (`CRM_MODULE_DISABLED`, 403), data retained, re-enabling restores exact prior state (LEAD-R9, §3.4) | integration | `lead.routes.int.test.ts` > every Lead write with module disabled is 403; data retained after re-enable | TODO |
| LEAD-AC6 | CRM module disabled rejects writes (LEAD-R9, §3.4) | e2e | `crm-lead.e2e.ts` > module-disabled journey: Lead nav hidden, direct route shows "Module not enabled", no Lead data reachable | TODO |
| LEAD-AC7 | Sales disabled: Lead flow (create → qualify → convert) works; no Sales document created (shared INV-CRM-8) | integration | `lead.routes.int.test.ts` > convert with Sales disabled succeeds; no Sales document is created | TODO |
| LEAD-AC7 | Sales disabled: Lead flow works (shared INV-CRM-8) | e2e | `crm-lead.e2e.ts` > convert flow with Sales disabled: no invoice is offered | TODO |
| LEAD-AC7 | Sales disabled: Lead flow works (shared INV-CRM-8) | web unit | `convert-dialog.test.tsx` > Sales-disabled state hides invoicing copy and shows the degraded notice | TODO |
| LEAD-AC8 | Every Lead status transition, conversion, and reopen writes an audit entry with actor, organization, previous and new values; audit metadata contains ids and field names only (LEAD-R10) | integration | `lead.routes.int.test.ts` > each mutating lead route writes one activity-log/audit entry with actor, org, entity, previous and new values | TODO |

## Business rules to tests

SPEC §4 defines LEAD-R1–LEAD-R10. Each rule gets at least one passing case and one rejecting case; each state transition gets a legal-move case and an illegal-move case.

| Rule | Layer | Test file > name | Status |
|---|---|---|---|
| LEAD-R1 Tenant isolation | unit | `lead.service.spec.ts` > service receives organization from session, never from a client-supplied tenant id | TODO |
| LEAD-R1 Tenant isolation | integration | `lead.routes.int.test.ts` > org B sees 404 / empty for org A leads (see LEAD-AC5) | TODO |
| LEAD-R2 Lead creation creates no Party | unit | `lead.service.spec.ts` > create lead does not call Party service (see LEAD-AC1) | TODO |
| LEAD-R3 Owner is a single user | unit | `lead.service.spec.ts` > create without owner_id rejected; owner change allowed | TODO |
| LEAD-R4 Qualification bar | unit | `lead.service.spec.ts` > qualify without name / without email or phone rejected (see LEAD-AC2) | TODO |
| LEAD-R5 Conversion requires qualification | unit | `lead.service.spec.ts` > convert non-qualified rejected; convert sets converted_party_id + Opportunities' party_id in one transaction (see LEAD-AC4) | TODO |
| LEAD-R6 Disqualify needs a reason | unit | `lead.service.spec.ts` > disqualify without reason rejected (see LEAD-AC3) | TODO |
| LEAD-R7 No silent status writes | unit | `lead.service.spec.ts` > generic update with status field is rejected (lead part of global AC8) | TODO |
| LEAD-R7 No silent status writes | integration | `lead.routes.int.test.ts` > PATCH lead with status is 409 (lead part of global AC8) | TODO |
| LEAD-R8 No duplicate customer identity | unit | `lead.service.spec.ts` > conversion uses Party service only; no customer table or sync is created | TODO |
| LEAD-R9 Disable never deletes | unit | `lead.service.spec.ts` > service rejects writes when `crm` is disabled/suspended (see LEAD-AC6) | TODO |
| LEAD-R10 Every transition is audited | integration | `lead.routes.int.test.ts` > each transition writes an audit entry with ids and field names only, no personal data in metadata (see LEAD-AC8) | TODO |

## Unit tests

- One spec for the Lead service: `lead.service.spec.ts` (LEAD-R1–LEAD-R10).
  Conversion (`convertLead`) is a Lead lifecycle method (SPEC §6.3) and is tested
  in `lead.service.spec.ts`; there is no separate conversion service in SPEC.
- Services under test are built with fakes from the module's `testing.ts` (in-memory
  repository, fake Party adapter). **Never import production `deps.ts` in a unit test** —
  a unit test that needs the real container is an integration test and belongs in
  `*.routes.int.test.ts`.
- Each rule gets at least one passing case and one rejecting case; each state transition
  gets a legal-move case and an illegal-move case (lead: LEAD-R4/R6/R7).
- Leads carry no money fields — there is **no probability / expected-value field
  and no amount field** in this split; do not test one.
- Run: `pnpm --filter @avuny/books-server test`. Services at least 85% lines (TESTING-PLAN §4); do not chase a global number.

## Integration tests — per endpoint

File: `apps/server/src/api/modules/crm/lead.routes.int.test.ts` (split from the flat
`crm.routes.int.test.ts` — Lead routes only). Real app + real test DB
(`pnpm --filter @avuny/books-server test:int`). Every test creates its own user and
organization through the real endpoints; no direct DB inserts except seed data; no
per-test rollback exists, so tests never share rows and can run in parallel. Do not run
integration tests and e2e at the same time against the same database.

Endpoints are SPEC §6.4 exactly (prefix `/organizations/{orgId}/crm/leads…`, permissions
as listed). For **each** endpoint below, cover: 401 unauthenticated, 403 without the
permission, tenant isolation (org B sees 404/403, never data), 422 validation, each domain
error code, happy path, and one audit/activity-log entry.

| Endpoint | Permission | Notes |
|---|---|---|
| `GET /organizations/{orgId}/crm/leads` (offset-paginated list) | `list:lead` | Filters: status, owner_id, source, search; empty list; pagination |
| `GET /organizations/{orgId}/crm/leads/options` (cursor-paginated) | `list:lead` | `{ id, name }` options for selectors |
| `POST /organizations/{orgId}/crm/leads` | `create:lead` | LEAD-R2, LEAD-R3; 422; no Party created |
| `GET /organizations/{orgId}/crm/leads/{id}` | `read:lead` | 404 for other-org lead; with opportunities summary |
| `PATCH /organizations/{orgId}/crm/leads/{id}` | `update:lead` | LEAD-R7: status field rejected (lead part of global AC8) |
| `DELETE /organizations/{orgId}/crm/leads/{id}` | `delete:lead` | Soft-delete only; rejected when the Lead has Opportunities (SPEC §5.3) — route convention to be confirmed at P0 (SPEC §6.4) |
| `POST /organizations/{orgId}/crm/leads/{id}/qualify` | `qualify:lead` | LEAD-R4; LEAD-AC2 |
| `POST /organizations/{orgId}/crm/leads/{id}/disqualify` | `update:lead` | LEAD-R6; LEAD-AC3; body: `reason` |
| `POST /organizations/{orgId}/crm/leads/{id}/convert` | `convert:lead` | LEAD-R5, §3.3; LEAD-AC4; second convert is 409 |
| `POST /organizations/{orgId}/crm/leads/{id}/reopen` | `update:lead` | DISQUALIFIED → NEW; clears reason |

Cross-cutting, in the same file:

- **Tenancy isolation (TESTING-PLAN §3.1):** for each route above, data created in org A is invisible to org B (404 or 403, never data). Generate from the OpenAPI document so new routes are covered automatically.
- **Permission matrix (§3.2):** table of route × role (owner, admin, viewer, custom, no membership, other tenant) expecting 200/403/404. Fails if a route has no declared permission.
- **Contract conformance (§3.3):** validate real responses against the OpenAPI schema (zod parse).
- **Audit (§3.8):** each mutation emits exactly one entry with actor, org, entity (LEAD-AC8).
- **Module gate (LEAD-AC6 / LEAD-R9):** with `crm` disabled, every route above is rejected; with `crm` suspended, writes are rejected and only explicitly approved recovery reads (if the SPEC defines any) are allowed. These cases run with the module state toggled through the real organization-module endpoints, not by mocking the gate.

## Conversion — concurrency and reconciliation

CRM has no posting document with a stock/journal reconciliation, so the "posting documents" checklist item maps to conversion instead:

- **Conversion is not idempotent-replay (LEAD-R5, §3.3).** SPEC defines no idempotency key for conversion. A second `convertLead` on a `CONVERTED` lead MUST fail with `CRM_LEAD_ALREADY_CONVERTED` (409) and MUST NOT create a second Party. Do not test for a same-key replay returning the same result.
- **Concurrency:** two parallel converts of the same lead; exactly one wins, the other gets the already-converted domain error, and reconciliation shows exactly one Party + one converted lead.
- **Reconciliation:** after convert, `lead.status = CONVERTED`, `lead.converted_party_id` points at the created Party, and every open Opportunity of that Lead has its `party_id` set to the new Party. With Sales disabled, no Sales record exists. SPEC defines no `converted_opportunity_id` field — do not assert one.
- **Rollback caveat:** because `db.transaction` is a pass-through on Neon HTTP (see the note at the top), a mid-conversion failure cannot be asserted to roll back. If the interactive-transaction driver lands, add a test that injects a failure at the Party-creation step and asserts no Party and no converted lead persist. Until then, the second-convert-409 + reconciliation tests above are the acceptance bar, and any conversion failure path must be covered by a regression test showing the lead is left in a recoverable state (not half-converted).

## Web unit + e2e

Web unit (`apps/web/src/**/*.test.ts(x)`, `pnpm --filter @avuny/books-web test`, no DB):

- `lead-form.test.tsx` — validation messages, never hardcoded. (No Party picker that creates a Party: lead creation creates no Party, LEAD-R2.)
- `convert-dialog.test.tsx` — LEAD-AC4/LEAD-AC7: shows the Party that will be created (name, email, phone from the Lead snapshot) and that conversion cannot be undone; Sales-disabled state hides invoicing copy and shows the degraded notice. It does **not** offer linking to an existing Party (D-CRM-2).
- `use-crm-permissions.test.ts` — permission-gated actions hide when the role lacks them (UI only; the server still enforces).

E2E (`apps/web/e2e/specs/crm-lead.e2e.ts`, Playwright chromium, `pnpm test:e2e`, real API on the test DB; copy from contracts locales via `e2e/support/copy.ts`, never hardcoded):

- **Main journey:** create a lead → qualify the lead → convert to customer. Assert each step in the UI and that the lead detail reflects it. (The opportunity/pipeline continuation lives in the companion split's e2e.)
- **Convert flow journey:** same as above from the lead detail, including the Sales-disabled variant (no invoice is offered).
- **Permission-denied journey:** a viewer/restricted user cannot create, edit, convert, or disqualify; forbidden screens show the denied state and no Lead write action is reachable.
- **Module-disabled journey:** with `crm` disabled, the Lead nav entry is hidden and a direct route shows "Module not enabled"; with `crm` suspended, the suspended page is shown and no write action is offered.
- **A11y:** axe scan (`@axe-core/playwright`) on the leads list and the lead form dialog.
- **RTL:** Arabic switch with an RTL screenshot of the leads list.

## Test builders

- Add a seeded builder to `apps/server/src/api/test-support`: `createLead` — built
  **through the real endpoints** (create org, user first), never by direct DB insert except seed data. The builder accepts overrides (status, source, owner) and returns the created id.
- E2E reuses the same builder via the API where the journey needs pre-existing data, so journeys start from a known state without duplicating setup in the spec.

## Locales, a11y, regression, codegen

- **Locales en/ar parity:** `pnpm --filter @avuny/books-web sync:i18n:check` passes; contracts `locales.test.ts` passes; no raw keys rendered anywhere in Lead screens (list, forms, convert dialog, denied/suspended pages).
- **A11y:** axe scan on the leads list and the lead form (see e2e above); fix violations in the component, not in the test.
- **Regression:** every bug fixed during the build gets a test that fails before the fix, named with the issue id (for example `lead.routes.int.test.ts > #<issue> convert twice creates one party`).
- **Codegen / typecheck / lint:** `pnpm codegen` with no diff, server + web typecheck clean, lint clean. Record the exact commands and their output in the module PROGRESS verification log.

## Checklist

- [ ] Unit: each service rule and state transition (by SPEC rule id LEAD-R1–LEAD-R10)
- [ ] Integration per endpoint: 401, 403, tenant isolation, 422, domain errors, happy path, audit entry (SPEC §6.4 endpoints)
- [ ] Conversion: second-convert 409, concurrency (exactly one Party), reconciliation (converted lead + Opportunities' party_id; no Sales document)
- [ ] Test builders added to test-support (through real endpoints)
- [ ] e2e main journey + permission-denied journey (plus module-disabled journey)
- [ ] Locales en/ar parity, no raw keys
- [ ] a11y scan on list and form
- [ ] Regression tests for bugs found during build
- [ ] codegen clean, typecheck, lint
- [ ] LEAD-AC1–LEAD-AC8 all green with evidence (SPEC §11)
