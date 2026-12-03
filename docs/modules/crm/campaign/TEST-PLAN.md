# Test plan — Campaigns (attribution + reporting only)

Standard: docs/TESTING-PLAN.md section 4. Tick when written and passing;
record the command in PROGRESS verification log.

> **Reconciled 2026-12-01 against `campaign/SPEC.md` v1.0.** The CAM-AC1–
> CAM-AC8 and CAM-R1–CAM-R9 ids below are this split's exact numbering:
> acceptance criteria from campaign SPEC §11, business rules from campaign
> SPEC §4. Each CAM-AC / CAM-R maps to the global AC / R in the
> cross-reference tables in SPEC §§4 and 11 — a test that cites a CAM-AC /
> CAM-R thereby covers the global criterion / rule. Do not tick a row on
> the basis of any other numbering.
>
> **The planned v0.1 criteria do not carry over.** Planned CAM-AC1–AC8
> (v0.1 §11) described a sending implementation; v1 criteria are CAM-AC1–
> CAM-AC8 in SPEC §11, and the sending criteria are phase-2 criteria
> P2-AC1–P2-AC3 (SPEC §11.1) with **no tests in v1**. Do not write send /
> tracking tests.
>
> **There is no send endpoint, no sequence, and no tracking event in v1**
> (CAM-R4). Do not test for them.
>
> **Neon / proxy rollback caveat (docs/TESTING.md).** `db.transaction` is a
> pass-through on Neon HTTP: there is no BEGIN/COMMIT, so a failure in the
> middle of a "transaction" leaves the earlier writes in place, in
> production and in these tests. Any rule that relies on rollback
> **cannot** be asserted as a rollback test until an interactive-transaction
> driver or `db.batch` lands. Until then, assert the observable
> equivalent: a failed operation leaves the record unchanged and writes no
> audit entry for the failed change.

## Acceptance criteria to tests

Campaign SPEC §11 defines CAM-AC1–CAM-AC8. Each row maps to at least one
unit and one integration test; web/e2e rows are listed where SPEC §7 has UI
for the criterion.

| AC | Criterion (SPEC §11, short) | Layer | Test file > name | Status |
|---|---|---|---|---|
| CAM-AC1 | Campaign created in `DRAFT`; no send, no enrolment, no Party write on creation (CAM-R4) | unit | `campaign.service.spec.ts` > create returns DRAFT; no recipient rows; no Party call recorded | TODO |
| CAM-AC1 | Campaign created in `DRAFT` (CAM-R4) | integration | `crm.routes.int.test.ts` > create campaign is 201 with status DRAFT; no send endpoint exists (POST …/send is 404) | TODO |
| CAM-AC2 | First-touch attribution: set at creation, never overwritten, update rejected, unattributed stays NULL, attribution to `COMPLETED` / `CANCELLED` rejected (CAM-R2) | unit | `campaign.service.spec.ts` + `lead.service.spec.ts` > create lead with campaign_id stores it; second attribution attempt rejected; update with campaign_id rejected; create without campaign_id stores NULL | TODO |
| CAM-AC2 | First-touch attribution (CAM-R2) | integration | `crm.routes.int.test.ts` > create lead with campaign_id is 201 and returns it; PATCH lead with campaign_id is 409; create lead with COMPLETED campaign is 409 | TODO |
| CAM-AC3 | Static recipient list: enrol a Lead or a converted Party, exactly one addressee; duplicate enrolment rejected; snapshot not re-resolved (CAM-R3) | unit | `campaign.service.spec.ts` > add lead recipient succeeds; add party recipient succeeds; add with both ids rejected; add same addressee twice rejected | TODO |
| CAM-AC3 | Static recipient list (CAM-R3) | integration | `crm.routes.int.test.ts` > enrol lead is 201; enrol same lead again is 409; enrol with neither id is 422; enrol non-converted party is 409 | TODO |
| CAM-AC4 | Reporting-only revenue: report shows leads sourced, converted, won, revenue grouped by currency; no campaign action creates a Sales document (CAM-R7) | unit | `campaign.service.spec.ts` > report counts sourced / converted / won; revenue grouped by currency_code; cost shown side by side | done (report test in `campaign.service.spec.ts`; 80/80 service spec green locally 2026-12-03) |
| CAM-AC4 | Reporting-only revenue (CAM-R7) | integration | `crm.routes.int.test.ts` > report endpoint returns the aggregates; no invoice / journal created by any campaign route | done (report endpoint int test + `no sales effects` int test, written in CAM-P4; runs in P4 PR CI) |
| CAM-AC4 | Reporting-only revenue (CAM-R7) | web unit | `campaign-api.test.ts` > `normalizeCampaignReport` keeps counts and per-currency revenue grouped; `format-money.test.ts` > minor-unit amounts format per currency; report view renders counts + revenue by currency + cost side by side, no ROI | done (50/50 web campaign+lead tests green locally 2026-12-02) |
| CAM-AC5 | User from org A cannot read, list, update or delete org B's campaigns (404 / empty) (CAM-R1) | integration | `crm.routes.int.test.ts` > get / list / update / delete other-org campaign are 404 / empty | TODO |
| CAM-AC6 | CRM module disabled: writes rejected (`CRM_MODULE_DISABLED`, 403), data retained, re-enabling restores exact prior state (CAM-R6) | integration | `crm.routes.int.test.ts` > every campaign write with module disabled is 403; data retained after re-enable | done (extended `module gate` int tests: every write 403 + data retained + re-enable restores writes, written in CAM-P4; runs in P4 PR CI) |
| CAM-AC6 | CRM module disabled rejects writes (CAM-R6) | e2e | `crm-campaign.e2e.ts` > with CRM disabled the sidebar has no Campaigns entry, the list is empty, and create is rejected (reads are not gated, so the list renders empty; the server rejects the create with `CRM_MODULE_DISABLED`; nothing is created) | written — runs in CI (cannot run locally: needs the test DB + server) |
| CAM-AC7 | Sales disabled: full campaign flow (create → activate → enrol → attribute → complete → report) works; no Sales document created (§9) | integration | `crm.routes.int.test.ts` > full flow with Sales disabled succeeds; no Sales document is created | done (`sales disabled` int test, written in CAM-P4; runs in P4 PR CI) |
| CAM-AC7 | Sales disabled: full flow works | e2e | `crm-campaign.e2e.ts` > campaign journey with Sales disabled: report renders; no sales order is created | written — `test.fixme`, gated on CRM entitlement (same gate as the other campaign journeys) |
| CAM-AC8 | Every status change, recipient add/remove, and mutation writes an audit entry with actor, organization, previous and new values; audit metadata contains ids and field names only (CAM-R9) | integration | `crm.routes.int.test.ts` > each mutating campaign route writes one activity-log/audit entry with actor, org, entity, previous and new values | done (`audit trail` int test: one entry per mutation, ids/field names only, written in CAM-P4; runs in P4 PR CI) |

## Business rules to tests

Campaign SPEC §4 defines CAM-R1–CAM-R9. Each rule gets at least one
passing case and one rejecting case; each state transition gets a legal-move
case and an illegal-move case.

| Rule | Layer | Test file > name | Status |
|---|---|---|---|
| CAM-R1 Tenant isolation | unit | `campaign.service.spec.ts` > service receives organization from session, never from a client-supplied tenant id | TODO |
| CAM-R1 Tenant isolation | integration | `crm.routes.int.test.ts` > org B sees 404 / empty for org A campaigns (see CAM-AC5) | TODO |
| CAM-R2 First-touch attribution | unit | `campaign.service.spec.ts` + `lead.service.spec.ts` > campaign_id set at creation only; never overwritten (see CAM-AC2) | TODO |
| CAM-R3 Static recipient lists | unit | `campaign.service.spec.ts` > enrolment is a snapshot; exactly one addressee; converted Party only (see CAM-AC3) | TODO |
| CAM-R4 No sending in v1 | integration | `crm.routes.int.test.ts` > no send / schedule / tracking endpoint exists (404 on POST …/send) | TODO |
| CAM-R5 No silent status writes | unit | `campaign.service.spec.ts` > generic update with status rejected (see CAM-AC2 pattern) | TODO |
| CAM-R5 No silent status writes | integration | `crm.routes.int.test.ts` > PATCH campaign with status is 409; lifecycle endpoints change status | TODO |
| CAM-R6 Disable never deletes | unit | `campaign.service.spec.ts` > service rejects writes when `crm` is disabled/suspended (see CAM-AC6) | done (disable `it.each` extended to complete/cancel/restore; 80/80 service spec green locally 2026-12-03) |
| CAM-R7 No Sales / accounting effects | integration | `crm.routes.int.test.ts` > no campaign route creates a Sales document (see CAM-AC4, CAM-AC7) | done (`no sales effects` int test, written in CAM-P4; runs in P4 PR CI) |
| CAM-R8 Money minor units | unit | `campaign.service.spec.ts` > negative cost_minor rejected; cost without currency rejected; currency without cost rejected; sums grouped by currency (see CAM-AC4) | TODO |
| CAM-R9 Every mutation is audited | integration | `crm.routes.int.test.ts` > each mutation writes an audit entry with ids and field names only, no personal data in metadata (see CAM-AC8) | done (`audit trail` int test, written in CAM-P4; runs in P4 PR CI) |

## Unit tests

- One spec per service, named after the SPEC rule id:
  `campaign.service.spec.ts` (CAM-R1–CAM-R9). Attribution
  (`campaign_id` at lead creation) is a Lead lifecycle concern and is
  tested in the lead split's `lead.service.spec.ts` alongside the
  campaign service spec; there is no separate attribution service.
- Services under test are built with fakes from the module's `testing.ts`
  (in-memory repositories, fake Party adapter). **Never import production
  `deps.ts` in a unit test** — a unit test that needs the real container is
  an integration test and belongs in `*.routes.int.test.ts`.
- Each rule gets at least one passing case and one rejecting case; each
  state transition gets a legal-move case and an illegal-move case.

## Integration tests

- `crm.routes.int.test.ts` (campaign routes section): every route in SPEC
  §6.1, happy path + forbidden + not-found + invalid-transition + disabled
  module. Attribution hook tests live in the same file's lead section.
- No send / schedule / tracking route exists to test (CAM-R4) — assert the
  absence (404) once, so a future accidental addition fails loudly.

## Web unit tests

No component render tests, following the lead-module precedent (pure
logic + normalizers + schemas only). Actual files, all passing locally
2026-12-02 (web campaign+lead modules 50/50):

- `campaign-api.test.ts` > `normalizeCampaign` / `normalizeCampaignRecipient`
  / `normalizeCampaignReport` (counts, per-currency revenue, cost pairing);
  list/detail/recipients/report query-key and invalidation behaviour.
- `lib/campaign-transitions.test.ts` > lifecycle buttons show only legal
  moves (DRAFT→ACTIVE/CANCELLED, ACTIVE→COMPLETED/CANCELLED, terminal
  states none).
- `lib/campaign-permissions.test.ts` > abilities (`create/read/update/delete:campaign`;
  recipient add/remove is `update:campaign`).
- `lib/format-money.test.ts` > minor-unit amounts format per currency,
  display only, no float arithmetic.
- `forms/campaign-form-schema.test.ts` > cost+currency pairing, end date ≥
  start date, blank optionals become null.
- `forms/lead-form-schema.test.ts` (lead module) > `campaignId` accepted on
  create, blank becomes undefined, rejected on update (`toUpdateLeadInput`
  strips it, CAM-R2); attributed Lead shows the campaign name (details
  view renders the campaign link when `campaignName` is set); the campaign
  picker is hidden once a Lead has a `campaign_id` (create form only
  renders the picker via props; the edit form never passes them).

## E2E tests

- `crm-campaign.e2e.ts` (per-area file, following the `crm-lead.e2e.ts`
  precedent — not a single `crm.e2e.ts`): module-disabled journey runs as
  a normal test (sidebar has no Campaigns entry, list renders empty,
  create rejected with `CRM_MODULE_DISABLED`, nothing created); the full
  journey (create campaign → activate → enrol a Lead → create a Lead
  attributed to the campaign → complete → report renders) and the
  attribution journey (attributed Lead shows its campaign as a link;
  campaign picker hidden on edit) are `test.fixme`, gated on CRM
  entitlement — no system plan includes `module.crm` and no endpoint
  enables a module per-org, so every `createCampaign` arrange answers
  403. A fixme test that passes fails the suite, which is the tripwire
  that the flag must come off once CRM is entitled. Sales-disabled
  journey and permission-denied (viewer) journey are written as
  `test.fixme` in CAM-P4, same entitlement gate.
- Arrange helpers in `apps/web/e2e/support/api.ts`: `createCampaign`,
  `listCampaigns`, `activateCampaign`, `completeCampaign`,
  `addCampaignRecipient`; `createLead` takes an optional `campaignId`.

## Manual verification

- Create/edit/delete a campaign incl. blocking rules (frozen campaign,
  duplicate enrolment, attribution to a completed campaign); search, tabs,
  pagination, empty state; forbidden user; Arabic/RTL; cost with and
  without currency; campaign with unknown cost (NULL).
