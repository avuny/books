# Implementation plan — CRM (Leads, Opportunities, Activities)

> Source spec: [`SPEC.md`](./SPEC.md) v0.1 · 2026-11-29 · Status: Proposed
> ([`docs/templates/MODULE-SPEC.md`](../templates/MODULE-SPEC.md)) and the platform spec
> [`../MODULAR-MULTI-INDUSTRY-PLATFORM.md`](../MODULAR-MULTI-INDUSTRY-PLATFORM.md) §3.3
> (CRM: leads, opportunities, pipelines, interactions, follow-up activities; tier `business`,
> hard dependency `core`, optional integration `sales`).
> **The spec wins over this plan; log any deviation in [`PROGRESS.md`](./PROGRESS.md).**
> Progress and resume point: [`PROGRESS.md`](./PROGRESS.md). Tests: [`TEST-PLAN.md`](./TEST-PLAN.md).
> Tracking checklist: [`crm.todo.md`](./crm.todo.md) (one checklist per touched package/app, per
> `AGENTS.md` §17 of the platform spec).
> Build order across modules: [`../COMMERCE-IMPLEMENTATION-PLAN.md`](../COMMERCE-IMPLEMENTATION-PLAN.md).
> Depends on: Party / shared contacts (core), `organizations` + membership, entitlements
> (`module.crm` feature key). Integrates with (optional): Sales (quotes / sales orders),
> Inventory only via Sales, HR only via assigned owner (no duplication of employee master).
> Status: proposed · Owner: Avuny-Bot-005 · Date: 29 Nov 2026

## 1. What CRM is — and is not

CRM is a reusable **business** product module (`crm`), not an industry vertical and not a
second sales engine. It owns the pre-sale relationship: who a prospect is, where they are
in the pipeline, what was said and promised, and what happens next. It does **not** own
invoicing, stock, journals, or employee records — those stay with Sales, Inventory,
Accounting, and HR, reached only through public interfaces or domain events.

Resources in scope (coordinator analysis §2.4):

| Resource | Owns | Must not own |
|---|---|---|
| `lead` | Prospect record, source, status, qualification, owner | The person's master identity — reuse Party / shared contacts |
| `opportunity` | Deal, pipeline stage, amount, probability, expected close, owner | Quotes, orders, invoices — Sales owns those |
| `pipeline-stage` | Ordered stages of one pipeline (seeded defaults; org-configurable only if D-CRM-1 is approved — SPEC §5.1) | Pricing or discount rules |
| `activity` | Call / email / meeting / task / note, due date, outcome, follow-up | Calendar invites, email sending — notify via platform notification infrastructure |

Coordinator analysis §2.6 (integration boundary): CRM → Sales is an **optional integration**,
never a hard dependency. A service-only or CRM-only organization must be able to run CRM
without Sales enabled. Conversion creates a Party customer role and, only when Sales is
active, may offer to create a quote / sales order from the opportunity. No CRM code imports
a Sales repository, schema, or private service; no Sales code imports CRM internals.
Cross-module effects go through the public service interface or a versioned domain event
(`crm.lead.converted`, `crm.opportunity.won`, `crm.opportunity.lost`).

Out of scope for this plan: marketing campaigns / bulk email, lead scoring models,
telephony / email-provider integrations, customer portal, and any industry-specific
CRM flavour (e.g. lead-to-member conversion for Gym — that belongs to the Gym module,
consuming CRM's public interface).

## 2. How an agent executes this plan

1. Read root `AGENTS.md`, `.agents/workflows/new-module.md`, then SPEC sections 1 to 3.
   Do the new-module phases **in order** (Phase 0 Clarify → 1 Contracts → 2 Backend core →
   3 RBAC → 4 API routes → 4b Route integration tests → 5 Web feature → 6 UI strings →
   7 Routes → 8 Verify); each phase ends with a gate. A phase ends only when its gate
   is fully ticked with evidence.
2. Phase 0 first: answer every "Repository checks before implementation" item in the SPEC
   by reading the code, and record results in the PROGRESS decision log. Do not infer
   from table names. Resolve decisions D-CRM-1..D-CRM-6 (§3) — they block Phase 1.
3. Then Phases P1 to P5 in order. Within a phase, do the new-module sub-phases in order
   for each resource (contracts → db → service → RBAC → routes → route tests → web →
   strings → routes → verify); do not start the next resource's web work before the
   current resource's route gate is green.
4. Every task: contracts first (`packages/contracts`), then db migration (append-only),
   server, `pnpm codegen` and `pnpm api:generate`, then web. Copy in locales (en, ar).
   Follow `.agents/rules/*` and the canonical module pattern in
   `apps/server/src/api/modules/party` (routes, deps, error maps; draft/confirm/cancel
   documents with lines: `inventory-adjustment` is the reference for state transitions).
5. Tests follow `docs/TESTING-PLAN.md` section 4. Copy `docs/templates/TEST-PLAN.md` to
   `TEST-PLAN.md` and fill the AC table from the SPEC acceptance criteria (§11).
6. **Commit per task** (`docs/GIT.md`, Conventional Commits, e.g.
   `feat(crm): add lead contracts`, `feat(crm): add opportunity service`).
   Push to a **feature branch off `dev`** (e.g. `bot-005/crm-leads-p1`,
   `bot-005/crm-opportunities-p2`). **Never merge to `main`. No self-merge**
   (see `docs/no-self-merge`, PR #190): open a PR to `dev` and wait for review.
7. Add a `CHANGELOG.md` entry under `Unreleased` for every user-visible change.
   Update `crm.todo.md` (and the touched package/app checklists) as each task lands.
8. Money is bigint minor units; every tenant row carries non-null `organization_id`;
   every route is org-scoped (`/organizations/{orgId}/...`); services return
   `Result` (`ok` / `fail`); errors are `UPPER_SNAKE` codes in `@avuny/contracts`.

## 3. Open decisions — Phase 0 blockers

> **Approved 2026-12-01 19:51 (Khaled, relayed by Main):** D-CRM-1 to D-CRM-11 below are approved as recommended. Treat the Recommendation column as the decision. See `KICKOFF.md` section 2.

These are **blockers for Phase 1**. Do not start P1 with any of them `open`.

| ID | Decision | Recommendation (record the final choice in PROGRESS.md) |
|---|---|---|
| D-CRM-1 | Pipeline stages: fixed seeded stages, or per-organization configurable stages (`crm_pipeline_stages`)? | Fixed seeded stages in v1 (SPEC §5.2). The `crm_pipeline_stages` table MUST NOT be created until D-CRM-1 is approved (P3-03 in SPEC §12). |
| D-CRM-2 | Conversion linking: when a Lead converts, always create a new Party, or allow linking to an existing Party? | Always create a new Party via the Party service; no automatic matching, no linking UI in v1 (Party SPEC §2.2, SPEC §3.3). |
| D-CRM-3 | Follow-ups: `crm_activities` of type `TASK`, or a separate task / follow-up module? | Follow-ups are `TASK` activities (SPEC §5.4). Confirm at G0 that no separate task module is required for v1. |
| D-CRM-4 | Opportunity currency: org base currency only, or any currency with no conversion in v1? | Store `currency_code` per opportunity, no FX conversion, sums grouped by currency (R4). Confirm the restriction, if any, at G0. |
| D-CRM-5 | Win handoff: manual handoff to Sales, or auto-create a Sales quote/order on win? | Manual handoff only; a win creates no Sales document (SPEC §9). Auto-creation is deferred. |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? | Single `owner_id` per Lead/Opportunity (R5). Team assignment is out of v1. |
| D-CRM-7 | Product module: is `crm` a standalone business product module, or part of `sales`? | Standalone `crm` business module, `dependsOn: ["core"]`, `integratesWith: ["sales"]`, as proposed in PR #226 (not merged). The on-dev catalog has no `crm` (SPEC INV-CRM-1). |
| D-CRM-8 | Registry granularity: one `crm` resource, or three resources `lead` / `opportunity` / `crm_activity`? | Three resources as in SPEC §8, each with `productModule: 'crm'`. |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? | Deferred to Party. CRM stores only the Lead contact snapshot; no tags / segmentation tables in v1. |
| D-CRM-10 | Quotations: estimate-only fields in CRM, or a separate sales-quotation module? | No quotation fields in CRM. Quoting, orders, and invoices live in Sales (SPEC §9). |
| D-CRM-11 | Campaigns / marketing automation and support ticketing: in CRM scope, or planned only? | Planned only. Both are out of v1 (SPEC §1.2). |

**Gate G0:** all P0 tasks done, D-CRM-1..D-CRM-6 recorded as `decided` (or explicitly
deferred with a named owner and a date), no `open` decision blocking Phase 1.

## 4. Phase 0 — Discovery and decisions

Dependencies: none (first phase). Files to touch: `docs/modules/crm/SPEC.md`,
`docs/modules/crm/PROGRESS.md`, `docs/modules/crm/TEST-PLAN.md`,
`docs/modules/crm/crm.todo.md`.

| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Complete the SPEC "Repository checks before implementation" list: Party module capability/role API, `MODULES` registry shape, numbering, `organizations.modules_version` / `module.crm` entitlement, existing `lead`/`opportunity`/`activity` names in code and locales | Each item answered in the PROGRESS decision log with file references; no answer inferred from a table name | [ ] |
| P0-02 | Write `SPEC.md` from `docs/templates/MODULE-SPEC.md`: goals/non-goals, domain model (§2.4), lifecycle/status model, business rules R1.., DB design, contracts/API, UI, permissions, reporting, acceptance criteria AC1.. | SPEC reviewed against the platform spec §§6–10 (dependency, event, enforcement rules); every AC maps to a TEST-PLAN row | [ ] |
| P0-03 | Resolve D-CRM-1..D-CRM-6 (§3) and record them in PROGRESS.md | All six `decided` with rationale and file references, or deferred with owner + date | [ ] |
| P0-04 | Copy the TEST-PLAN template and map SPEC acceptance criteria | `TEST-PLAN.md` has one row per AC (see §10) | [ ] |
| P0-05 | Add permission resources and default role grants (`.agents/rules/60-rbac.md`, new-module Phase 3) | Resources `lead`, `opportunity`, `pipeline-stage`, `activity` drafted in the registry plan; role grants drafted for owner/admin/sales roles | [ ] |
| P0-06 | Set up `crm.todo.md` tracking and the `CHANGELOG.md` `Unreleased` section for CRM | Checklists exist per touched package/app; first entries written | [ ] |

**Gate G0:** P0-01..P0-06 done; D-CRM-1..D-CRM-6 decided; SPEC §§1–3 read by the
implementing agent and signed off in PROGRESS.md.

## 5. Phase P1 — Contracts, registry, and leads

Dependencies: G0. New-module mapping: Phase 1 Contracts → 2 Backend core → 3 RBAC →
4 API routes → 4b Route integration tests → 5 Web feature → 6 UI strings → 7 Routes →
8 Verify, for the `lead` resource. Files to touch:

- `packages/contracts/src/crm/` — `constants.ts`, `errors.ts`, `schemas.ts`, `index.ts`,
  `lead/` schemas/types, `locales/en.json` + `locales/ar.json` (errors/labels/msgs)
- `packages/contracts/src/modules/registry.ts` — product module `crm` (tier `business`,
  `dependsOn: ["core"]`, `integratesWith: ["sales"]`), resources `lead` (and placeholders
  for `opportunity`/`activity` marked planned, not activatable)
- `packages/db/src/schema/crm/` — `crm_leads` table (Drizzle) + append-only migration;
  rebuild the db barrel; `organization_id` non-null, indexed, first in tenant indexes
- `apps/server/src/api/modules/crm/` — `lead.types.ts` (repository + ports),
  `lead.repository.ts`, `lead.mapper.ts`, `lead.errors.ts`
  (`as const satisfies Record<Code, ErrorMeta>`), `lead.error-map.ts`,
  `lead.permissions.ts`, `lead.service.ts` (returns `Result`; permission → validation →
  rules → write → audit event), `deps.ts` (lazy singleton + `Proxy`), `testing.ts`
  (in-memory repository and fakes), `lead.service.spec.ts`; routes
  (`_shared.ts`, one route file per endpoint, `hono-routes/index.ts`, mount in app
  router); `apps/server/src/api/intl/locales/crm/`
- `apps/web/src/features/lead-module/` — types → `lead-api.ts` (+ test) → lib →
  components → forms → list → details → barrels; routes
  `routes/organization/$orgId/leads/{index,$leadId}.tsx`; nav entry; web strings
  (`list.*`, `create.*`, …) en + ar

| ID | Task | Done when | Status |
|---|---|---|---|
| P1-01 | Contracts: lead constants, error codes (`LEAD_NOT_FOUND`, `LEAD_FORBIDDEN`, `LEAD_DUPLICATE`, …), Zod schemas (`CreateLeadSchema`, `LeadDtoSchema`), locales en/ar | Contracts build; locale parity script passes with `--errors` | [ ] |
| P1-02 | Registry: product module `crm` + resource `lead` in `packages/contracts/src/modules/registry.ts`; `productModule: "crm"` on every lead resource entry | `getCatalog([…, "crm"])` returns lead permissions, activity-log actions, sidebar nodes, route ownership; `validate:modules` passes | [ ] |
| P1-03 | DB: `crm_leads` table + migration (fields per SPEC §5: name, company, email, phone, source, status `new/contacted/qualified/disqualified/converted`, owner, `party_id` nullable, `organization_id`, timestamps) | Migration applies cleanly; tenant-scoped indexes present; no CRM columns added to shared contacts | [ ] |
| P1-04 | Service: lead repository, mapper, errors/error-map, permissions, service (`create/get/list/update/delete`, duplicate check on email/phone, status transitions) + unit tests | Service unit tests green for forbidden / not-found / duplicate / happy path | [ ] |
| P1-05 | RBAC: catalog entry, `SYSTEM_ROLES` update, `labels.resources.lead` + actions in both locales | `canAccess` covered by a test for allow, deny, and no-statement | [ ] |
| P1-06 | API routes: list/get/create/update/delete (+ archive/disqualify) under `/organizations/{orgId}/leads`, `requireModule("crm")` + permission gate, regenerate client (`pnpm codegen`, `pnpm api:generate`) | OpenAPI shows each `operationId`; typecheck green; web `@/api` exports `useLeadList`, `useCreateLead`, … | [ ] |
| P1-07 | Route integration tests: one `lead.routes.int.test.ts` driving the real app against the test DB (create → read → update → delete, 401, 403, tenant isolation, every DB-decided conflict, 422) | `pnpm --filter @avuny/books-server test:int` green; file covers every route and every `ErrorCode` the lead routes can return | [ ] |
| P1-08 | Web: lead list (status tabs + search), details, create/edit dialog, delete/disable confirm; `@/api` imported only in `lead-api.ts`; no `useTranslation` in pure views | Vitest passes; list → details → back works; forbidden user sees hidden buttons and server 403 | [ ] |
| P1-09 | UI strings + routes + verify: web string map en + ar, route tree regenerates, nav entry, Arabic/RTL check, `CHANGELOG.md` `Unreleased` entry, `crm.todo.md` updated | Parity script passes; no hard-coded strings (`grep -rn '>[A-Z][a-z]' features/lead-module` smoke test); Phase 8 verify green | [ ] |

**Gate G1:** leads work end-to-end against the real API; tenant isolation and permission
matrix suites include the lead routes; every SPEC AC for leads has a passing named test.

## 6. Phase P2 — Opportunities and pipeline

Dependencies: G1, D-CRM-1, D-CRM-4 decided. Same new-module order as P1, for
`opportunity` and `pipeline-stage`. Files to touch: as P1 plus
`packages/contracts/src/crm/opportunity/` + `pipeline/`,
`packages/db/src/schema/crm/crm_opportunities` + `crm_pipeline_stages`,
`apps/server/src/api/modules/crm/opportunity.*` + `pipeline-stage.*`,
`apps/web/src/features/opportunity-module/` (incl. pipeline board view).

| ID | Task | Done when | Status |
|---|---|---|---|
| P2-01 | Contracts: opportunity + pipeline-stage constants, errors (`OPPORTUNITY_NOT_FOUND`, `OPPORTUNITY_STAGE_INVALID`, `PIPELINE_STAGE_NOT_FOUND`, …), schemas (`CreateOpportunitySchema`, `OpportunityDtoSchema`, `MoveStageSchema`), locales en/ar | Contracts build; locale parity passes | [ ] |
| P2-02 | DB: `crm_opportunities` (lead link, amount minor units + currency, probability, `expected_close_date`, stage, owner) + `crm_pipeline_stages` (org pipeline, order, `is_default`, `is_won`/`is_lost` flags) + seed of default stages on `onEnable` | Migrations append-only; stage seed is idempotent | [ ] |
| P2-03 | Service: opportunity CRUD + `move-stage` transition (validates stage belongs to the org pipeline, records stage history, recomputes probability default), pipeline-stage CRUD/reorder + unit tests | Unit tests green for forbidden / not-found / invalid-stage / happy path | [ ] |
| P2-04 | RBAC + routes: resources `opportunity`, `pipeline-stage`; routes list/get/create/update/delete + `POST …/move-stage`; regenerate client | OpenAPI `operationId`s present; typecheck green | [ ] |
| P2-05 | Route integration tests: stage transitions, invalid stage, won/lost terminal states, tenant isolation, 401/403/422 coverage | `test:int` green; every route and `ErrorCode` covered | [ ] |
| P2-06 | Web: opportunity list + pipeline (kanban) board, drag/confirm stage move, details with stage history, amount + expected-close form; pipeline settings (rename/reorder stages) | Board and list work against the real API; forbidden user blocked server-side | [ ] |
| P2-07 | UI strings + routes + verify: en/ar strings, routes `opportunities/{index,$opportunityId}.tsx`, nav entry, RTL check, CHANGELOG + `crm.todo.md` | Parity script passes; Phase 8 verify green | [ ] |

**Gate G2:** an opportunity can be created from a lead or standalone, moved through the
org pipeline, and closed won/lost with history; no opportunity action works when its
stage belongs to another organization.

## 7. Phase P3 — Activities and follow-ups

Dependencies: G2, D-CRM-3 decided. Same new-module order, for `activity`.
Files to touch: as P1 plus `packages/contracts/src/crm/activity/`,
`packages/db/src/schema/crm/crm_activities`,
`apps/server/src/api/modules/crm/activity.*`,
`apps/web/src/features/activity-module/` (timeline + follow-up list).

| ID | Task | Done when | Status |
|---|---|---|---|
| P3-01 | Contracts: activity constants, errors (`ACTIVITY_NOT_FOUND`, `ACTIVITY_DUE_REQUIRED`, …), schemas (`CreateActivitySchema`, `CompleteActivitySchema`, `ActivityDtoSchema`), locales en/ar | Contracts build; locale parity passes | [ ] |
| P3-02 | DB: `crm_activities` (parent: `lead_id` XOR `opportunity_id`, `type` enum, `due_at`, `completed_at`, `outcome`, `follow_up_activity_id`, owner) + migration | Migration append-only; parent reference identifies source module + type + id (no bare UUID assumption) | [ ] |
| P3-03 | Service: activity CRUD + `complete` (records outcome, optionally creates the follow-up activity in the same transaction) + overdue / due-today queries + unit tests | Unit tests green for forbidden / not-found / complete-twice / happy path | [ ] |
| P3-04 | RBAC + routes: resource `activity`; routes list/get/create/update/delete + `POST …/complete`; regenerate client | OpenAPI `operationId`s present; typecheck green | [ ] |
| P3-05 | Route integration tests: activity on lead and on opportunity, follow-up creation, completing twice, tenant isolation, 401/403/422 | `test:int` green; every route and `ErrorCode` covered | [ ] |
| P3-06 | Web: activity timeline on lead/opportunity details, follow-up list (overdue / today / upcoming), create/complete flows | Timeline and follow-up list work against the real API | [ ] |
| P3-07 | UI strings + routes + verify: en/ar strings, routes, nav entry, RTL check, CHANGELOG + `crm.todo.md` | Parity script passes; Phase 8 verify green | [ ] |

**Gate G3:** every lead/opportunity shows its activity timeline; completing an activity
with a follow-up creates exactly one follow-up (idempotent under retry); overdue
activities are visible to the owner and their manager only.

## 8. Phase P4 — Conversion and Sales integration

Dependencies: G3, D-CRM-2, D-CRM-5 decided; Sales module present in the
repo (read-only integration if Sales is not yet implemented — then P4-03 is deferred
and recorded, not faked). Files to touch: as P1 plus
`apps/server/src/api/modules/crm/convert.*` / `lead.service.ts` (conversion use-case),
`packages/contracts/src/crm/events.ts` (`crm.lead.converted`, `crm.opportunity.won`,
`crm.opportunity.lost`), `apps/web/src/features/lead-module/` (convert dialog).

| ID | Task | Done when | Status |
|---|---|---|---|
| P4-01 | Conversion use-case: lead → Party customer (D-CRM-2), duplicate check, `converted` status, `converted_at/by`, optional opportunity creation, audit event + outbox event `crm.lead.converted`, all in one transaction | Conversion is atomic and idempotent (retry with the same idempotency key creates no second Party/opportunity); integration tests pass | [ ] |
| P4-02 | Won/lost events: `crm.opportunity.won` / `crm.opportunity.lost` published on terminal transition, with stable source key `(organization_id, "crm", "opportunity", id, version)` | Events land in the outbox in the same transaction; consumers are idempotent | [ ] |
| P4-03 | Sales handoff (only when Sales is enabled): from a won opportunity, offer to create a quote / sales order via the Sales public interface; when Sales is disabled the UI hides the handoff and the API returns `MODULE_NOT_ENABLED` for that endpoint only | Handoff creates no Sales document when Sales is disabled; no CRM import of Sales repositories/schemas | [ ] |
| P4-04 | Route + web: `POST /organizations/{orgId}/leads/{leadId}/convert`, convert dialog (duplicate warnings, choose create-opportunity yes/no), won-opportunity handoff button; regenerate client | OpenAPI + typecheck green; `test:int` covers convert, convert-twice, convert-disqualified, tenant isolation | [ ] |
| P4-05 | UI strings + verify: en/ar strings, RTL check, e2e lead → convert → opportunity → won journey, CHANGELOG + `crm.todo.md` | E2E main journey and permission-denied journey pass | [ ] |

**Gate G4:** a lead converts to exactly one customer with an audit trail; a won
opportunity offers (but never forces) the Sales handoff; CRM works fully with Sales
disabled.

## 9. Phase P5 — Hardening and acceptance

Dependencies: G4. Files to touch: `docs/modules/crm/PROGRESS.md`,
`docs/features/REGISTRY.md`, `docs/FEATURE-TRACKING.md`, `apps/web/e2e/specs/*crm*`,
`docs/modules/crm/TEST-PLAN.md`.

| ID | Task | Done when | Status |
|---|---|---|---|
| P5-01 | Reconciliation checks: lead/opportunity counts vs activities, stage-history vs current stage, won amount vs Sales handoff (when Sales active) — as tests and as a nightly invariant job (`docs/FEATURE-TRACKING.md` §4) | Tests green; job documented | [ ] |
| P5-02 | Full verify (new-module Phase 8): `typecheck`, `lint`, `test` green; `pnpm --filter @avuny/books-server test:int` green (test DB up); e2e specs added/extended under `apps/web/e2e/specs` and run; manual pass (create/edit/delete incl. blocking rules, search, tabs, pagination, empty state, forbidden user, Arabic/RTL) | All green with evidence in PROGRESS.md; `AGENTS.md` §6 definition of done fully ticked | [ ] |
| P5-03 | Acceptance: every SPEC AC (§11) has a passing named test; permission matrix, tenant-isolation, and concurrency suites include the CRM routes | AC table in TEST-PLAN.md fully green | [ ] |
| P5-04 | Registry + docs: update `docs/features/REGISTRY.md`, PROGRESS.md, close audit findings this module resolves; post-deploy smoke covers one CRM write path | Rows updated; smoke spec added | [ ] |
| P5-05 | Release notes: CHANGELOG `Unreleased` entry finalised, `crm.todo.md` closed, PR to `dev` (no self-merge, never to `main`) | PR open with gate evidence linked | [ ] |

**Gate G5:** module status `done` in the registry; all gates G0–G4 evidence linked in
PROGRESS.md.

## 10. Acceptance criteria (map to TEST-PLAN.md)

SPEC §11 defines AC1–AC14 (canonical). The table below repeats them in short form; TEST-PLAN.md maps each to tests.

| ID | Criterion (SPEC §11) |
|---|---|
| AC1 | A user with `create:lead` can create a Lead; no Party is created (R2, R5). |
| AC2 | A Lead cannot be qualified without a contact name and an email or phone; the service rejects it (R6). |
| AC3 | Disqualifying without a reason is rejected with `CRM_DISQUALIFY_REASON_REQUIRED`; with a reason it succeeds and the reason is visible (R9). |
| AC4 | Converting a non-`QUALIFIED` Lead is rejected; converting a `QUALIFIED` Lead creates exactly one Party with an active `CUSTOMER` role, sets `converted_party_id` and the Opportunities' `party_id`, and moves the Lead to `CONVERTED`. A second convert fails with `CRM_LEAD_ALREADY_CONVERTED` and creates no second Party (R7, §3.3). |
| AC5 | An Opportunity cannot be created without a `lead_id`; its `lead_id` cannot change after creation (R3). |
| AC6 | An Opportunity in `NEGOTIATION` without a converted Party cannot be won (`CRM_WIN_REQUIRES_CONVERTED_PARTY`); after conversion it can (R8). |
| AC7 | Losing without a reason is rejected; with a reason it succeeds and records `lost_reason` and `lost_at`. A `LOST` opportunity can be reopened to `NEGOTIATION`; a `WON` opportunity cannot be reopened (R8, §3.2). |
| AC8 | A generic `PATCH` supplying a status or stage is rejected with `CRM_INVALID_TRANSITION`; only the lifecycle endpoints change status/stage (R10). |
| AC9 | An Activity with zero or two parents is rejected (`CRM_ACTIVITY_PARENT_REQUIRED`); a TASK without `due_at` is rejected; completing a TASK does not change its parent's status/stage (R11, R12). |
| AC10 | Money is stored as `bigint` minor units; negative amounts are rejected; pipeline sums are grouped by currency and never mixed (R4, INV-CRM-6). |
| AC11 | A user from organization A cannot read, list, update or delete organization B's Leads, Opportunities or Activities (all four return 404 / empty) (R1, INV-CRM-5). |
| AC12 | With the CRM module disabled, writes are rejected (`CRM_MODULE_DISABLED`, 403), data is retained, and re-enabling restores the exact prior state (R14, §3.4). |
| AC13 | With Sales disabled, the full CRM flow (create → qualify → convert → win) works end to end; no Sales document is created (INV-CRM-8, §9). |
| AC14 | Every status/stage transition, conversion, win, loss and reopen writes an audit entry with actor, organization, previous and new values; audit metadata contains ids and field names only (R15). |

## 11. Risks and non-goals

- **Party duplication (D-CRM-2):** the most expensive mistake. Mitigation: P0-01 + P4-01
  duplicate checks; never add CRM columns to shared contacts.
- **Sales coupling (D-CRM-5):** if CRM imports Sales internals, every CRM-only tenant
  breaks. Mitigation: P4-03 gate + `validate:modules` + import-boundary lint.
- **Pipeline divergence:** org-configurable stages make reporting hard. Mitigation:
  `is_won`/`is_lost` flags on stages (P2-02) so reports aggregate by outcome, not stage name.
- **Non-goals:** campaigns, lead scoring, telephony/email providers, customer portal,
  industry CRM flavours. If any is requested, write a new SPEC section and a new phase —
  do not bolt it onto P1–P4.

---

*Avuny-Bot-005 · 29 Nov 2026 · Branch off `dev`, PR to `dev`, never to `main`, no self-merge.*
