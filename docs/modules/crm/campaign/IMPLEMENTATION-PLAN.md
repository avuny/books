# Implementation plan — Campaigns (attribution + reporting only)

> Source spec: [`SPEC.md`](./SPEC.md) v1.0 · 2026-12-01 · Status: Proposed
> Canonical spec: [`../crm/SPEC.md`](../crm/SPEC.md) (the spec wins over
> this plan; log any deviation in [`PROGRESS.md`](./PROGRESS.md)).
> Shared rules: [`../README.md`](../README.md) — referenced, not copied.
> Progress and resume point: [`PROGRESS.md`](./PROGRESS.md).
> Tests: [`TEST-PLAN.md`](./TEST-PLAN.md).
> Status: proposed · Owner: Avuny-Bot-005 · Date: 1 Dec 2026

## 1. What Campaigns are — and are not

Campaigns are the CRM attribution slice: a campaign record (name, channel,
dates, cost, status), a static recipient list over Leads and converted
Parties, first-touch lead attribution (`campaign_id` set at lead creation,
never overwritten), and a per-campaign report (leads sourced, converted
leads, won opportunities, revenue grouped by currency). Campaigns do **not**
send anything: no send endpoint, no sequences, no delivery/open/click/
bounce tracking — v1 sends nothing, and sending is a phase-2 concern whose
prerequisite is platform email infrastructure (SPEC §6.6). Campaigns do
**not** own quoting, sales orders, invoices, journals, or stock — those
stay with Sales, Inventory and Accounting. Campaign-attributed revenue is
reporting-only.

Campaign scope only. Lead creation / qualification / conversion belong to
the lead split; opportunities and pipeline belong to the deal / pipeline
splits; activities belong to the activity split; support ticketing is
planned only (D-CRM-11b) and has no spec. This plan contains the campaign
subset of the CRM P0–P5 phases only.

## 2. How an agent executes this plan

1. Read root `AGENTS.md`, `.agents/workflows/new-module.md`, then SPEC
   sections 1 to 3. Do the new-module phases **in order** (Phase 0 Clarify →
   1 Contracts → 2 Backend core → 3 RBAC → 4 API routes → 4b Route
   integration tests → 5 Web feature → 6 UI strings → 7 Routes → 8 Verify);
   each phase ends with a gate. A phase ends only when its gate is fully
   ticked with evidence.
2. CAM-P0 first: answer every "Repository checks before implementation"
   item in SPEC §13 by reading the code, and record results in the PROGRESS
   decision log. Do not infer from table names. Record decisions D-CRM-11a
   (APPROVED), D-CRM-11b, D-CRM-9, D-CRM-10 (§3) — D-CRM-11a is decided;
   the others stay OPEN on their interims.
3. Then CAM-P1 to CAM-P5 in order. Within a phase, do the new-module
   sub-phases in order for the `campaign` resource (contracts → db →
   service → RBAC → routes → route tests → web → strings → routes → verify);
   do not start the next resource's web work before the current resource's
   route gate is green.
4. Every task: contracts first (`packages/contracts`), then db migration
   (append-only), server, `pnpm codegen` and `pnpm api:generate`, then web.
   Copy in locales (en, ar). Follow `.agents/rules/*` and the canonical
   module pattern in `apps/server/src/api/modules/party` (routes, deps, error
   maps; `inventory-adjustment` is the reference for state transitions).
5. Tests follow `docs/TESTING-PLAN.md` section 4. Fill `TEST-PLAN.md` from
   the SPEC acceptance criteria (§11, CAM-AC1–AC8).
6. **Commit per task** (`docs/GIT.md`, Conventional Commits, e.g.
   `feat(crm): add campaign contracts`). Push to a **feature branch off
   `dev`**. **Never merge to `main`. No self-merge** (see
   `docs/no-self-merge`, PR #190): open a PR to `dev` and wait for review.
7. Add a `CHANGELOG.md` entry under `Unreleased` for every user-visible
   change. Update the tracking checklist as each task lands.
8. Money is bigint minor units; every tenant row carries non-null
   `organization_id`; every route is org-scoped
   (`/organizations/{orgId}/...`); services return `Result` (`ok` / `fail`);
   errors are `UPPER_SNAKE` codes in `@avuny/contracts`.
9. **Never dispatch the CI & Deploy workflow** (production-incident rule,
   2026-11-30: a dispatch deploys to production). Tests workflow only, or
   prefer real git pushes from the local clone, which run CI in PR mode
   where the deploy job is skipped.

## 3. Decisions — CAM-P0

| ID | Decision | Status (record the final choice in PROGRESS.md) |
|---|---|---|
| D-CRM-11a | Campaigns: in CRM scope, narrowly (attribution + reporting only, no sending)? | **APPROVED 2026-12-01** — in scope as SPEC §1. |
| D-CRM-11b | Support ticketing: in CRM scope, or planned only? | OPEN — planned only, no spec, no build. |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? | **APPROVED 2026-12-02** (Khaled 00:31: contact-person management deferred to Party, no CRM contact directory; tags and segments were covered earlier by the 2026-12-01 19:51 summary) — static recipient lists only (CAM-R3); no segment engine in v1. |
| D-CRM-10 | Quotations: estimate-only fields in CRM, or a separate sales-quotation module? | OPEN — no quotation fields in CRM; campaign-attributed revenue is reporting-only (CAM-R7). |

**Gate CAM-G0:** all CAM-P0 tasks done; campaign decisions recorded;
SPEC §§1–3 read by the implementing agent and signed off in PROGRESS.md.

## 4. Phase CAM-P0 — Discovery and decisions

Dependencies: none (first phase). Files to touch: `campaign/SPEC.md`,
`campaign/PROGRESS.md`, `campaign/TEST-PLAN.md`.

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P0-01 | Record D-CRM-11a (APPROVED), D-CRM-11b, D-CRM-9, D-CRM-10 (OPEN) in `PROGRESS.md`; confirm the interim for each (SPEC §14) with the product owner | Decisions table filled, interims confirmed | [ ] |
| CAM-P0-02 | Complete the SPEC §13 repository checks for campaigns: `crm` module registration + permission-registry mechanism, route prefix (§6.1 ⚠ verify), module gate, Party service surface for converted-Party resolution, Lead service surface for the attribution hook (§6.4), audit mechanism | Each item answered in the PROGRESS decision log with file references; no answer inferred from a table name | [ ] |
| CAM-P0-03 | Create this folder's `PROGRESS.md` and `TEST-PLAN.md` skeletons; map SPEC acceptance criteria CAM-AC1–AC8 into TEST-PLAN.md | Files exist; TEST-PLAN.md has one row per CAM-AC | [ ] |

**Gate CAM-G0:** CAM-P0-01..CAM-P0-03 done; campaign decisions recorded;
SPEC §§1–3 read by the implementing agent and signed off in PROGRESS.md.

## 5. Phase CAM-P1 — Contracts, database, registry

Dependencies: CAM-G0. New-module mapping: Phase 1 Contracts → 2 Backend
core → 3 RBAC, for the `campaign` resource. Files to touch:

- `packages/contracts/src/crm/` — `constants.ts` (`CampaignStatus`,
  `CampaignChannel`), `errors.ts`, `schemas.ts`, `index.ts`, `campaign/`
  schemas/types, `locales/en.json` + `locales/ar.json` (errors/labels/msgs)
- `packages/contracts/src/modules/registry.ts` — resource `campaign` with
  `productModule: "crm"` (permissions §8)
- `packages/db/src/schema/crm/` — `crm_campaigns` + `crm_campaign_recipients`
  tables (Drizzle) + append-only migration, **including the nullable
  `campaign_id` column on `crm_leads`** (SPEC §5.3); rebuild the db barrel;
  `organization_id` non-null, indexed, first in tenant indexes
- `apps/server/src/api/modules/crm/` — `campaign.types.ts`,
  `campaign.repository.ts`, `campaign.mapper.ts`, `campaign.errors.ts`
  (`as const satisfies Record<Code, ErrorMeta>`),
  `campaign.error-map.ts`, `campaign.permissions.ts`

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P1-01 | Contracts: campaign constants, error codes (`CRM_CAMPAIGN_NOT_FOUND`, `CRM_CAMPAIGN_NOT_ATTRIBUTABLE`, `CRM_CAMPAIGN_RECIPIENT_REQUIRED`, `CRM_CAMPAIGN_RECIPIENT_INVALID`, `CRM_CAMPAIGN_RECIPIENT_DUPLICATE`, `CRM_CAMPAIGN_FROZEN`, `CRM_CAMPAIGN_COST_INVALID`, …), Zod schemas (`CreateCampaignSchema`, `CampaignDtoSchema`, `AddRecipientSchema`, `CampaignReportSchema`), locales en/ar | Contracts build; locale parity script passes with `--errors` | [ ] |
| CAM-P1-02 | DB: `crm_campaigns` + `crm_campaign_recipients` tables + migration (fields per SPEC §5: `name`, `channel`, `status`, `start_date` / `end_date` with CHECK, `cost_minor` bigint + `currency_code` with CHECK, `owner_id`, `organization_id`, timestamps, `deleted_at`; recipient XOR CHECK + unique enrolment indexes; nullable `campaign_id` on `crm_leads` with index) | Migration applies cleanly; tenant-scoped indexes present; no send / tracking / segment / suppression table is created | [ ] |
| CAM-P1-03 | Registry: resource `campaign` in `packages/contracts/src/modules/registry.ts`; `productModule: "crm"` on the entry; default role grants drafted (§8) | `getCatalog([…, "crm"])` returns campaign permissions; `validate:modules` passes | [ ] |

**Gate CAM-G1:** contracts + migration + registry green; `validate:modules`
(if present) passes.

## 6. Phase CAM-P2 — Server: campaigns, recipients, attribution

Dependencies: CAM-G1. Same new-module order as CAM-P1, for `campaign`.
Files to touch: as CAM-P1 plus
`apps/server/src/api/modules/crm/campaign.*` (service, routes, lifecycle,
report query); the Lead service attribution hook (SPEC §6.4).

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P2-01 | Service: campaign CRUD (six methods, SPEC §6.2) + lifecycle `activateCampaign`, `completeCampaign`, `cancelCampaign` (§6.3) + recipients `listRecipients` / `addRecipient` / `removeRecipient` + `getCampaignReport` (§10) + unit tests; audit entries (CAM-R9) | Unit tests green for CAM-R2/R3/R5/R8/R9: forbidden / not-found / invalid-transition / happy path | [ ] |
| CAM-P2-02 | Routes: list/get/create/update/delete + `POST …/activate`, `…/complete`, `…/cancel` + recipients list/add/remove + `GET …/campaigns/{id}/report` (§6.1, §10); regenerate client (`pnpm codegen`, `pnpm api:generate`) | OpenAPI `operationId`s present; typecheck green; CAM-AC1–AC4 pass in integration tests | [ ] |
| CAM-P2-03 | Attribution hook: lead creation accepts optional `campaign_id` (same-org, `DRAFT` / `ACTIVE` only, else `CRM_CAMPAIGN_NOT_ATTRIBUTABLE` 409); lead update rejects `campaign_id` (`CRM_INVALID_TRANSITION` 409); conversion does not touch `campaign_id` | CAM-AC2 green in unit + integration tests; no other write path sets `campaign_id` | [ ] |

**Gate CAM-G2:** a campaign can be created, activated, enrolled, attributed
to, completed and reported on; no campaign action works when its campaign
belongs to another organization; CAM-AC1–AC4 green.

> ⚠ SPEC note: there is **no send endpoint** in v1 (CAM-R4). Do not add
> `POST …/send`, a schedule endpoint, or any tracking-event endpoint.
> Do not add a send / tracking / segment / suppression table.

## 7. Phase CAM-P3 — Web: campaign list, detail, recipients

Dependencies: CAM-G2. Same new-module order, for the `campaign` web
feature. Files to touch: `apps/web/src/features/campaign-module/` —
types → `campaign-api.ts` (+ test) → lib → components → forms → list →
details → barrels; routes
`routes/organization/$orgId/crm/campaigns/{index,$campaignId}.tsx`; nav
entry under the CRM sidebar group; web strings en + ar; Lead detail
attribution display + Lead create-form campaign picker (SPEC §7).

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P3-01 | Web: campaign list + detail, status lifecycle buttons (only legal moves), recipient list with add/remove, report section, Lead attribution display + campaign picker on Lead create | List, detail and recipients work against the real API; forbidden user blocked server-side | [ ] |
| CAM-P3-02 | UI strings + routes + verify: en/ar strings, routes `crm/campaigns/{index,$campaignId}.tsx`, nav entry, RTL check, CHANGELOG + tracking checklist | Parity script passes; Phase 8 verify green | [ ] |

**Gate CAM-G3:** campaign list, detail, recipients and report work against
the real API; lifecycle buttons call the lifecycle endpoints; a Lead
attributed to a campaign shows it, and the picker is hidden once a Lead
has a `campaign_id`.

## 8. Phase CAM-P4 — Reporting, disable, Sales-disabled hardening

Dependencies: CAM-G3. Files to touch: `campaign/PROGRESS.md`,
`campaign/TEST-PLAN.md`, reporting queries, `apps/web/e2e/specs/*crm*`
(campaign parts only).

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P4-01 | Reporting (§10) + audit-trail visibility: per-campaign report (leads sourced, converted leads, won opportunities, revenue grouped by currency, cost side by side, no ROI) | Revenue sums grouped by currency in tests; CAM-AC4 verified end to end; recipients are never counted as sourced leads | [ ] |
| CAM-P4-02 | Disable/suspend behaviour (§3.4), Sales-disabled flow: writes rejected with `CRM_MODULE_DISABLED` while disabled; full campaign flow works with Sales disabled and creates no Sales document | CAM-AC6, CAM-AC7 green | [ ] |

**Gate CAM-G4:** CAM-AC4, CAM-AC6, CAM-AC7 green; no campaign action
creates a Sales document.

## 9. Phase CAM-P5 — Hardening and acceptance

Dependencies: CAM-G4. Files to touch: `campaign/PROGRESS.md`,
`campaign/TEST-PLAN.md`, `apps/web/e2e/specs/*crm*` (campaign parts only).

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P5-01 | Full verify (new-module Phase 8): `typecheck`, `lint`, `test` green; `pnpm --filter @avuny/books-server test:int` green (test DB up); e2e specs run; manual pass (create/edit/delete incl. blocking rules, search, tabs, pagination, empty state, forbidden user, Arabic/RTL) | All green with evidence in PROGRESS.md; `AGENTS.md` §6 definition of done fully ticked | [ ] |
| CAM-P5-02 | Acceptance: every SPEC CAM-AC (§11) has a passing named test; permission matrix, tenant-isolation, and first-touch attribution suites include the campaign routes; `TEST-PLAN.md` complete | CAM-AC1–AC8 all green | [ ] |

**Gate CAM-G5:** CAM-AC1–AC8 green; all gates CAM-G0–CAM-G4 evidence
linked in PROGRESS.md. The module is ready for review — **not** for
self-merge.

## 10. Acceptance criteria (map to TEST-PLAN.md)

SPEC §11 defines CAM-AC1–AC8. The table below repeats them in short form;
TEST-PLAN.md maps each to tests.

| ID | Criterion (SPEC §11) |
|---|---|
| CAM-AC1 | A campaign can be created in `DRAFT`; no send, no enrolment, no Party write occurs on creation (CAM-R4). |
| CAM-AC2 | First-touch attribution: `campaign_id` set at lead creation, never overwritten, update rejected, unattributed stays NULL, attribution to `COMPLETED` / `CANCELLED` rejected (CAM-R2). |
| CAM-AC3 | Static recipient list: enrol a Lead or a converted Party, exactly one addressee; duplicate enrolment rejected; snapshot not re-resolved (CAM-R3). |
| CAM-AC4 | Reporting-only revenue: report shows leads sourced, converted, won, revenue grouped by currency; no campaign action creates a Sales document (CAM-R7). |
| CAM-AC5 | Tenant isolation: org A cannot access org B's campaigns (404 / empty) (CAM-R1). |
| CAM-AC6 | CRM disabled rejects writes, data retained, re-enable restores state (CAM-R6). |
| CAM-AC7 | Sales disabled: full campaign flow works end to end; no Sales document created (§9). |
| CAM-AC8 | Every mutation audited, metadata ids/field names only (CAM-R9). |

## 11. Risks and non-goals

- **Scope creep into sending (D-CRM-11a):** the most likely failure is a
  send endpoint, a sequence, or a tracking event slipping in because "the
  table is almost there". Mitigation: CAM-P1-02 and CAM-G2 gates explicitly
  forbid send / tracking / segment / suppression tables and endpoints;
  SPEC §6.6 makes sending a phase-2 prerequisite.
- **Attribution overwrite:** a later campaign or a lead update rewriting
  `campaign_id` silently breaks every report's one definition.
  Mitigation: CAM-R2 enforced at service + route layers (CAM-P2-03);
  CAM-AC2 tests the overwrite and update paths explicitly.
- **Recipients counted as sourced leads:** the two are separate facts
  (§2.3). Mitigation: the report counts Lead rows only (CAM-P4-01 gate).
- **Money as float / mixed currencies:** a float cost or a cross-currency
  revenue sum breaks reconciliation. Mitigation: `bigint` minor units
  enforced at contract, DB CHECK, and service layers (CAM-R8); sums
  grouped by currency.
- **Non-goals:** support ticketing (D-CRM-11b), sending / sequences /
  tracking, segmentation engine (D-CRM-9), quotations (D-CRM-10), lead
  scoring, telephony/email providers, customer portal, industry CRM
  flavours. If any is requested, write a new SPEC section and a new phase
  — do not bolt it onto CAM-P1–P5.

---

*Avuny-Bot-005 · 1 Dec 2026 · Branch off `dev`, PR to `dev`, never to `main`, no self-merge.*
