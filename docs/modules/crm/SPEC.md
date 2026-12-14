# CRM — Implementation Specification

| | |
|---|---|
| Version | 0.1 · 2026-11-29 |
| Status | Proposed |
| Owner | Avuny-Bot-005 |
| Depends on | `core`, Party (shared contacts — via the Party service only) |
| Product module | `crm` — **not yet registered** (see §13, INV-CRM-1) |
| Companion | `PROGRESS.md` — live tracker, updated after every task (to be created in P0) |

> **A professional CRM that stays a CRM.** Leads, opportunities, pipeline, activities and follow-ups — and nothing else. It MUST NOT become a second invoicing engine, a second stock ledger, or a second customer master. Customers live in Party. Money lives in Sales and Accounting. CRM records intent, tracks the pipeline, and hands over.

## 0. Reading order for agents

Every applicable `AGENTS.md` (`packages/db`, `packages/contracts`, `apps/server` modules, `apps/web`) → this file (§§0–2, then the section for the current phase, then §12) → `PROGRESS.md`.

**Precedence.** (1) The nearest `AGENTS.md`; (2) this spec; (3) the closest existing module (`party`, then `sales-order`). Where this spec leaves a project-specific detail open, copy the repository. Deliberate deviations from the `AGENTS.md` templates are listed in §1.3. Any other conflict: **stop and ask**; do not work around it.

**Notation.** MUST / SHOULD / MAY are normative. `⚠ verify` marks an assumption about the repository that Phase 0 must confirm. IDs: decisions `D-CRM-#` (§14, all OPEN), invariants `INV-CRM-#`, business rules `R#`, acceptance criteria `AC#`, tasks `P#-##`, gates `G#`. Error codes are `UPPER_SNAKE` (§6.5).

**Rules for the implementing agent**

1. Work in phase order (§12). Do not start a phase until the previous gate is green.
2. After every task update `PROGRESS.md`: tick the box, record evidence (command + result), set *Next action*.
3. Never: hand-edit generated SQL or a committed migration; edit `routeTree.gen.ts`; use `any`; import `zod` (use `@avuny/zod`); deep-import across packages or features; query Party tables from another module; delete, skip or weaken a test to make it pass.
4. Stay in scope (§1.2). Do not refactor unrelated modules.
5. Record every decision, deviation and blocker in `PROGRESS.md`.
6. This spec is **Proposed**. Nothing in it is approved until the P0 gate (§12) records the decision.

---

## 1. Goals and non-goals

### 1.1 Goals

1. Give every organization a usable sales pipeline: capture leads, qualify them, track opportunities through stages, and follow up on time.
2. Make the pipeline auditable: every status change, conversion, win and loss is recorded with actor, organization and timestamp.
3. Hand over cleanly: a won opportunity is a CRM state change only; Sales (when enabled) is where quotes, orders and invoices live.
4. Compose with the platform, not duplicate it: one shared Party identity, one permission registry, one activity log, one module gate.
5. Be implementable in small phases (P0–P5) so that a working Leads slice can land before Opportunities, and Opportunities before the web pipeline board.

### 1.2 Non-goals (v1)

- Quoting, sales orders, invoices, receipts, credit notes, or any accounting posting. See §9: CRM has **no** accounting or inventory effects.
- Stock reservation, delivery, or warehouse behaviour.
- Marketing automation, email campaigns, sequences, or bulk mail (sending). Campaign records, static recipient lists, first-touch attribution and reporting-only revenue are in scope narrowly per D-CRM-11a (see `campaign/SPEC.md` v1.0); support ticketing stays planned only (D-CRM-11b).
- Automatic lead matching, linking or merging against existing Parties (Party SPEC §2.2: no automatic matching).
- Team assignment, round-robin, or territory routing (D-CRM-6, OPEN).
- Per-organization custom pipeline stages in v1 unless D-CRM-1 is approved (the `crm_pipeline_stages` table in §5 is **conditional**).
- Multi-currency conversion or FX (D-CRM-4, OPEN).
- Automatic creation of a Sales quote or order on win (D-CRM-5, OPEN).
- A separate task / follow-up module. Follow-ups are `crm_activities` of type `TASK` (§5.4, choice recorded in §14).

### 1.3 Approved deviations from AGENTS.md templates

None yet. This section MUST be filled in during P0 if — and only if — a deviation is genuinely required. No deviation is approved by this spec.

### 1.4 Relationship to the Modular Multi-Industry Platform spec

The Avuny Modular Multi-Industry Platform spec v0.2 (PR #226, **Proposed, not merged**) lists `crm` as a general business module: leads, opportunities, pipelines, interactions, follow-up activities; hard dependency `core` only; optional integration `sales`. This CRM spec is consistent with that proposal and does not depend on it being merged: it defines the CRM domain on its own terms, and registers `crm` as a product module only through the P0 work in §12/§13. If PR #226 changes before merge, P0 MUST re-check this spec against it and record any conflict in `PROGRESS.md`.

---

## 2. Domain model and boundaries

### 2.1 Entities

| Entity | Owns | Description |
|---|---|---|
| **Lead** | CRM | A prospect that is not yet a customer. CRM-owned contact snapshot (name, company, email, phone) plus source, owner and status. A Lead is **not** a Party. |
| **Opportunity** | CRM | A potential deal attached to exactly one Lead. Amount, currency, stage, expected close date, owner. A Party link appears only after conversion (§3.3). |
| **Pipeline stage** | CRM (conditional) | A named step in the opportunity pipeline. Seeded defaults in v1; per-organization stages only if D-CRM-1 is approved. |
| **Activity** | CRM | A dated interaction or follow-up attached to exactly one Lead or one Opportunity: `CALL`, `EMAIL`, `MEETING`, `NOTE`, or `TASK`. |

### 2.2 What CRM owns and must not touch

CRM **owns**: `crm_leads`, `crm_opportunities`, `crm_activities`, and (conditionally) `crm_pipeline_stages` — their rows, invariants, status transitions and audit entries.

CRM **must not**:

- **Query Party tables directly.** All Party reads and writes go through the Party service (`assertActiveRole`, role assignment, party creation). Never `SELECT` from `parties` / `party_roles` / `party_emails` / `party_phones` / `party_addresses` in CRM code. (INV-CRM-2)
- **Create a parallel customers table.** There is exactly one customer identity: a Party with an active `CUSTOMER` role. CRM MUST NOT store a second customer master, customer profile, or customer contact collection. (INV-CRM-3)
- **Write to Sales, Inventory, Purchasing or Accounting tables**, or call their private services/repositories. Cross-module contact is through public service interfaces and declared integrations only. (INV-CRM-4)
- **Post journals, move stock, create invoices, or change an organization's entitlement or module state.** CRM is a consumer of the module gate, not its owner.

### 2.3 Relationships

- One Lead → zero or more Opportunities. An Opportunity MUST reference exactly one Lead (`lead_id`, NOT NULL).
- One Lead / Opportunity → zero or more Activities. An Activity MUST reference exactly one parent — a Lead **or** an Opportunity, never both, never neither (CHECK, R11).
- A converted Lead → one Party (`converted_party_id`, soft reference, no DB foreign key into Party tables — see §5.1). The Party is created by the Party service at conversion; CRM stores only the returned Party id.
- An Opportunity → zero or one Party (`party_id`, soft reference). It is set at conversion and is required before the opportunity can be won (R8).
- A Lead / Opportunity / Activity → one owner (`owner_id`, a user in the organization). Single-owner in v1 (D-CRM-6, OPEN).

### 2.4 Invariants

| ID | Invariant |
|---|---|
| INV-CRM-1 | The `crm` product module is **not** in the on-dev catalog. `packages/contracts/src/modules/product-modules.ts` on `dev` lists `core`, `inventory`, `inventory_advanced`, `inventory_costing`, `purchasing`, `sales`, `accounting`, `assembly` — no `crm`. Registration of `crm` (contracts + registry) is P0 work; no CRM route, permission or UI may ship before it. |
| INV-CRM-2 | CRM never queries Party tables directly; it uses the Party service only. |
| INV-CRM-3 | No parallel customers table. The Party with an active `CUSTOMER` role is the only customer identity. |
| INV-CRM-4 | CRM has no accounting or inventory effects (§9). |
| INV-CRM-5 | Every CRM row carries a non-null `organization_id`, and every query is scoped by it. Cross-organization references are impossible by construction. |
| INV-CRM-6 | Money is `bigint` minor units plus a `currency_code`; there is no float money and no FX conversion in v1. |
| INV-CRM-7 | Disabling the CRM module never deletes data (§3.4). |
| INV-CRM-8 | Sales is **optional**. Every CRM workflow MUST work with Sales disabled; a win MUST NOT require Sales. |

---

## 3. Lifecycle and status model

### 3.1 Lead status

| Status | Meaning |
|---|---|
| `NEW` | Captured, not yet contacted. Initial status on create. |
| `CONTACTED` | At least one outreach activity recorded, or manually marked contacted. |
| `QUALIFIED` | Meets the qualification bar (R6); eligible for conversion. |
| `DISQUALIFIED` | Rejected, with a reason (R9). Terminal unless reopened. |
| `CONVERTED` | Converted to a Party with a `CUSTOMER` role (R7). Terminal. |

**Allowed transitions**

```text
NEW -> CONTACTED -> QUALIFIED -> CONVERTED
NEW / CONTACTED / QUALIFIED -> DISQUALIFIED
DISQUALIFIED -> NEW            (reopen, §6.3)
```

Any other transition MUST be rejected with `CRM_INVALID_TRANSITION` (409). `CONVERTED` is terminal: no transition out. Status changes are made only through the lifecycle methods in §6.3, never by a generic `PATCH` of a status field.

### 3.2 Opportunity stage

| Stage | Meaning |
|---|---|
| `PROSPECTING` | Initial stage on create. |
| `QUALIFICATION` | Needs and fit being established. |
| `PROPOSAL` | A proposal has been sent. |
| `NEGOTIATION` | Terms being negotiated. Only from here may an opportunity be won or lost. |
| `WON` | Terminal, successful. |
| `LOST` | Terminal, unsuccessful, with a reason (R8). Reopenable. |

**Allowed transitions**

```text
PROSPECTING -> QUALIFICATION -> PROPOSAL -> NEGOTIATION -> WON / LOST
LOST -> NEGOTIATION           (reopen, §6.3)
```

Stages MAY move backward between the four open stages (e.g. `PROPOSAL` → `QUALIFICATION`) when the work genuinely regresses; each move is audited. `WON` is terminal and MUST NOT be reopened. Any other transition MUST be rejected with `CRM_INVALID_TRANSITION` (409).

### 3.3 Conversion (Lead → Party)

1. The Lead MUST be `QUALIFIED` (R7). Otherwise `CRM_CONVERSION_REQUIRES_QUALIFIED` (409).
2. The service calls the Party service to create a Party from the Lead snapshot and assign the `CUSTOMER` role. It MUST NOT create Party rows directly and MUST NOT attempt automatic matching against existing Parties.
3. On success the Lead becomes `CONVERTED`, `converted_party_id` is set, and every open Opportunity of that Lead gets its `party_id` set to the new Party.
4. Conversion is idempotent only in the sense that a second call MUST fail with `CRM_LEAD_ALREADY_CONVERTED` (409) — it MUST NOT create a second Party.
5. If the Party service call fails, the whole conversion MUST roll back: the Lead stays `QUALIFIED` and no Party is left behind by CRM.

### 3.4 Module disable / suspension

- Disabling the `crm` product module for an organization MUST preserve all CRM data, settings and audit records. **Disable never means delete.** (INV-CRM-7)
- While disabled, CRM routes and UI are unavailable and write requests MUST be rejected (`MODULE_NOT_ENABLED` / `CRM_MODULE_DISABLED`, 403). Read access follows the platform's disabled-module policy as defined in the platform spec; CRM MUST NOT invent its own read policy.
- While suspended (e.g. entitlement lapsed), writes and jobs MUST be blocked; only explicitly approved recovery reads (if any) are allowed, per the platform spec.
- Re-enabling MUST restore the exact prior state, including stored role permissions for `lead` / `opportunity` / `crm_activity`, without rewriting role assignments.

### 3.5 Activity lifecycle

- An Activity of type `TASK` is a follow-up: it has a required `due_at`, an assignee (default: the parent record's owner), and a `completed_at` set on completion. A TASK is overdue when `due_at` is past and `completed_at` is null.
- Completing a TASK MUST NOT change the parent Lead's status or the parent Opportunity's stage automatically (R12).
- Activities are never hard-deleted in v1; `delete` sets `deleted_at` (soft delete) and hides the row from lists. Audit entries are never deleted.

---

## 4. Business rules

Numbered rules (R1–R15). Tests reference these ids. MUST / SHOULD / MAY are normative.

- **R1 — Tenant isolation.** Every CRM read and write MUST be scoped by `organization_id`. A request MUST NOT read, list, update or delete a CRM row belonging to another organization. Service methods MUST receive the organization from the authenticated session, never from a client-supplied tenant id alone.
- **R2 — Lead creation creates no Party.** Creating a Lead MUST NOT create a Party, assign a role, or touch Party tables. A Lead's contact snapshot is CRM-owned pre-conversion data only.
- **R3 — One Lead per Opportunity.** An Opportunity MUST reference exactly one Lead. An Opportunity MUST NOT be created without a `lead_id`, and its `lead_id` MUST NOT change after creation.
- **R4 — Amount is minor units.** `amount_minor` MUST be a `bigint` of minor currency units, `>= 0`. Money MUST NOT be stored as float/decimal. Currency handling is D-CRM-4 (OPEN, §14); v1 stores `currency_code` (ISO 4217, required) and performs **no** FX conversion. Reporting MUST group sums by currency, never sum across currencies.
- **R5 — Owner is a single user.** Every Lead and Opportunity MUST have exactly one `owner_id` (a user of the organization) at creation; it MAY be changed by an authorized user. Team assignment is out of v1 (D-CRM-6, OPEN).
- **R6 — Qualification bar.** A Lead MAY move to `QUALIFIED` only when it has a contact name and at least one contact channel (email or phone). The service MUST enforce this; the UI MUST NOT be the only check.
- **R7 — Conversion requires qualification.** Only a `QUALIFIED` Lead MAY be converted (§3.3). Conversion MUST go through the Party service and MUST set `converted_party_id` and the Opportunities' `party_id` in the same transaction as the status change.
- **R8 — Win / lose rules.** An Opportunity MAY move to `WON` only from `NEGOTIATION`, and only when `party_id` is set (i.e. its Lead is converted). It MAY move to `LOST` only from `NEGOTIATION` and only with a non-empty `lost_reason`. A win MUST NOT create a Sales document, invoice, or journal (see §9, D-CRM-5 OPEN).
- **R9 — Disqualify needs a reason.** Disqualifying a Lead REQUIRES a non-empty `disqualified_reason`. The reason MUST be stored and shown in the Lead detail.
- **R10 — No silent status writes.** Lead status and Opportunity stage MUST change only through the lifecycle methods in §6.3. A generic update MUST NOT accept a status/stage field; if one is supplied it MUST be rejected with `CRM_INVALID_TRANSITION` (or ignored only if the API contract says so — this spec says rejected).
- **R11 — Exactly one activity parent.** An Activity MUST reference exactly one parent: `lead_id` XOR `opportunity_id`. The database CHECK in §5 enforces this; the service MUST validate it before the first write.
- **R12 — Follow-ups do not drive status.** Completing, creating or missing a TASK activity MUST NOT automatically change a Lead's status or an Opportunity's stage. Any status change is an explicit, audited human action.
- **R13 — No duplicate customer identity.** CRM MUST NOT create, maintain or sync a customer table, customer profile, or customer contact collection. After conversion, the Party is the source of truth for customer contact details; the Lead snapshot is retained as a historical record and MUST NOT be synced back to the Party.
- **R14 — Disable never deletes.** Disabling or suspending the CRM module MUST NOT delete, archive-away, or purge any CRM row, setting, or audit record (INV-CRM-7, §3.4).
- **R15 — Every transition is audited.** Every Lead status change, Opportunity stage change, conversion, win, loss, reopen, and TASK completion MUST write an activity-log entry with actor, organization, record id, previous value, new value and timestamp. Audit metadata MUST contain ids and field names only — no personal data (names, emails, phones) in log metadata.

---

## 5. Database design

Columns are indicative. Follow the existing domain-folder schema layout, Drizzle conventions, and one relations file per domain. Reuse existing tables where possible; do not create duplicates just to match this document. Money is `bigint` minor units. `organization_id` is non-null on every row.

### 5.1 Tables

| Table | Purpose and key fields |
|---|---|
| `crm_leads` | `id` uuid PK, `organization_id` uuid NOT NULL, `owner_id` uuid NOT NULL, `company_name` text, `contact_name` text NOT NULL, `email` text, `phone` text, `source` text (see §5.2), `status` text NOT NULL (`NEW` default), `disqualified_reason` text, `converted_party_id` uuid (soft reference, **no DB FK** into Party tables), `created_at`, `updated_at`, `deleted_at` (soft delete, see §5.5). Unique: none beyond PK. Indexes: `(organization_id, status)`, `(organization_id, owner_id)`, `(organization_id, created_at)`. |
| `crm_opportunities` | `id` uuid PK, `organization_id` uuid NOT NULL, `lead_id` uuid NOT NULL FK → `crm_leads.id`, `party_id` uuid (soft reference, **no DB FK** into Party tables), `title` text NOT NULL, `amount_minor` bigint NOT NULL DEFAULT 0, `currency_code` text NOT NULL, `stage` text NOT NULL (`PROSPECTING` default), `expected_close_date` date, `lost_reason` text, `won_at` timestamptz, `lost_at` timestamptz, `owner_id` uuid NOT NULL, `created_at`, `updated_at`, `deleted_at`. Indexes: `(organization_id, stage)`, `(organization_id, lead_id)`, `(organization_id, expected_close_date)`. |
| `crm_pipeline_stages` | **CONDITIONAL — only if D-CRM-1 is approved.** `id` uuid PK, `organization_id` uuid NOT NULL, `name` text NOT NULL, `position` integer NOT NULL, `is_default` boolean NOT NULL DEFAULT false, `is_terminal` boolean NOT NULL DEFAULT false, `created_at`, `updated_at`. Unique `(organization_id, position)`; unique `(organization_id, name)`. Until D-CRM-1 is approved this table MUST NOT be created, seeded, or referenced. |
| `crm_activities` | `id` uuid PK, `organization_id` uuid NOT NULL, `lead_id` uuid FK → `crm_leads.id`, `opportunity_id` uuid FK → `crm_opportunities.id`, `type` text NOT NULL (`CALL` \| `EMAIL` \| `MEETING` \| `NOTE` \| `TASK`), `title` text NOT NULL, `body` text, `due_at` timestamptz (required when `type = 'TASK'`), `completed_at` timestamptz, `created_by` uuid NOT NULL, `created_at`, `updated_at`, `deleted_at`. CHECK `ck_crm_activity_one_parent`: exactly one of `lead_id`, `opportunity_id` is non-null. CHECK `ck_crm_activity_task_due`: `type <> 'TASK' OR due_at IS NOT NULL`. Indexes: `(organization_id, lead_id)`, `(organization_id, opportunity_id)`, `(organization_id, type, due_at)` for the follow-up queue. |

**Why soft references to Party.** Party tables are owned by the Party module. A DB foreign key from CRM into `parties` would couple the modules at the schema level and let CRM reads bypass the Party service. CRM therefore stores Party ids as plain `uuid` values, resolves them only through the Party service, and treats a missing Party as `CRM_PARTY_ROLE_NOT_ACTIVE` / `CRM_PARTY_NOT_FOUND` at the service layer — never as a DB constraint failure.

### 5.2 Enumerations and constants

- `LeadStatus`: `NEW`, `CONTACTED`, `QUALIFIED`, `DISQUALIFIED`, `CONVERTED`.
- `OpportunityStage`: `PROSPECTING`, `QUALIFICATION`, `PROPOSAL`, `NEGOTIATION`, `WON`, `LOST`.
- `ActivityType`: `CALL`, `EMAIL`, `MEETING`, `NOTE`, `TASK`.
- `LeadSource` (v1, fixed list in contracts — extend only by a contracts change, not by free text): `WEBSITE`, `REFERRAL`, `WALK_IN`, `PHONE`, `SOCIAL`, `EVENT`, `OTHER`.
- Seeded pipeline stages (v1, fixed — see D-CRM-1): the six `OpportunityStage` values above, in that order. If D-CRM-1 later approves per-organization stages, the seeded list becomes the default rows of `crm_pipeline_stages`.
- All enum-like values live in `@avuny/contracts` as constants; the DB stores `text` + named `ck_*` CHECK constraints built from those constants (Party SPEC pattern). Do not use `varchar(n)` literals that duplicate limits.

### 5.3 Money

- `amount_minor` is `bigint`, minor units of `currency_code` (e.g. cents, piastres). It MUST be `>= 0` (CHECK `ck_crm_opportunity_amount_non_negative`).
- No float, no `numeric` money, no FX conversion in v1. Sums in reporting MUST be grouped by `currency_code` (R4, D-CRM-4 OPEN).
- The UI MUST format money from `amount_minor` + `currency_code` with the repository's money helper; it MUST NOT re-derive amounts from floats.

### 5.4 Follow-ups — recorded choice

Follow-ups are **`crm_activities` of type `TASK`**. There is **no separate follow-up table and no separate task module in v1**. A follow-up is an Activity with `type = 'TASK'`, a required `due_at`, and a `completed_at` set on completion (§3.5, R12). If a future task module arrives, migration of `TASK` activities is a separate, explicitly specified change — this spec MUST NOT be read as reserving that design.

### 5.5 Soft delete and retention

- `deleted_at` on all four tables (when created). Lists MUST exclude `deleted_at IS NOT NULL` rows. `get` on a soft-deleted row MUST return 404 (`CRM_LEAD_NOT_FOUND` / `CRM_OPPORTUNITY_NOT_FOUND`).
- Nothing in v1 hard-deletes a CRM row. Disabling the module MUST NOT set `deleted_at` on any row (R14).

### 5.6 Migrations

- One logical change per migration; never hand-edit generated SQL or a committed migration (AGENTS.md). The P1 migration creates `crm_leads`, `crm_opportunities`, `crm_activities` and their indexes/checks; `crm_pipeline_stages` gets its own migration **only** if D-CRM-1 is approved, and never in the same migration as the core tables.

---

## 6. Contracts and API

### 6.1 Route prefix — ⚠ verify

Endpoints live under `/organizations/{orgId}/crm/…` (per the authoring instruction for this spec). **⚠ verify in P0:** confirm against `apps/server` AGENTS.md and the closest existing module whether the organization segment is `{orgId}` in the path or resolved from the session, and whether CRM routes are mounted under a different prefix. If the repository convention differs, follow the repository, record the deviation in `PROGRESS.md`, and update this section — do not invent a second routing convention.

All endpoints are permission-checked and module-gated (`requireModule('crm')` — once registered, INV-CRM-1). The module gate runs before the permission check. Error responses use the repository's `Result` / `fail` / `handleResult` conventions.

### 6.2 Service methods (mandatory)

The CRM service MUST expose at least these **six mandatory methods**: `createLead`, `getLead`, `listLeads`, `createOpportunity`, `getOpportunity`, `listOpportunities`. In addition it MUST expose the standard resource methods `updateLead`, `updateOpportunity`, `listLeadOptions`, `listOpportunityOptions`, `createActivity`, `listActivities`, `completeTask`, and the lifecycle methods in §6.3. All service methods MUST be closure-based module factories (no service classes), organization-scoped, and MUST enforce the target module's active state at the application-service boundary — route middleware alone is insufficient.

- `createLead(input)` → `LeadDto`. Validates R2, R5, R6 (initial status `NEW`).
- `getLead(id)` → `LeadDto` (404 if soft-deleted or other-org).
- `listLeads(query)` → offset-paginated list; filters: `status`, `owner_id`, `source`, search on name/company/email.
- `listLeadOptions(query)` → cursor-paginated `{ id, name }` options for reusable selectors.
- `updateLead(id, patch)` → `LeadDto`. MUST NOT accept a status field (R10).
- `createOpportunity(input)` → `OpportunityDto`. Requires `lead_id` (R3); initial stage `PROSPECTING`.
- `getOpportunity(id)` → `OpportunityDto`.
- `listOpportunities(query)` → offset-paginated list; filters: `stage`, `owner_id`, `lead_id`, `party_id`, close-date range.
- `listOpportunityOptions(query)` → cursor-paginated `{ id, name }` options.
- `updateOpportunity(id, patch)` → `OpportunityDto`. MUST NOT accept a stage field (R10).
- `createActivity(input)` → `ActivityDto`. Enforces R11.
- `listActivities(query)` → offset-paginated list; filters: `lead_id` / `opportunity_id`, `type`, `completed` (for TASK), overdue.
- `completeTask(activityId)` → `ActivityDto`. Sets `completed_at`; MUST NOT change parent status/stage (R12). Only for `type = 'TASK'`; otherwise `CRM_INVALID_TRANSITION`.

### 6.3 Lifecycle methods

| Method | From → To | Guards |
|---|---|---|
| `qualifyLead(id)` | `CONTACTED` → `QUALIFIED` | R6 (name + a contact channel). |
| `disqualifyLead(id, reason)` | `NEW` / `CONTACTED` / `QUALIFIED` → `DISQUALIFIED` | R9 (reason required). |
| `convertLead(id)` | `QUALIFIED` → `CONVERTED` | §3.3, R7. Creates the Party via the Party service. |
| `reopenLead(id)` | `DISQUALIFIED` → `NEW` | Clears `disqualified_reason`. |
| `advanceOpportunity(id, stage)` | open stage → open stage | §3.2; backward moves allowed between open stages, audited. |
| `winOpportunity(id)` | `NEGOTIATION` → `WON` | R8 (`party_id` set). Sets `won_at`. |
| `loseOpportunity(id, reason)` | `NEGOTIATION` → `LOST` | R8 (reason required). Sets `lost_at`. |
| `reopenOpportunity(id)` | `LOST` → `NEGOTIATION` | Clears `lost_reason` / `lost_at`. `WON` MUST NOT reopen. |

Every lifecycle method MUST write an audit entry (R15) in the same transaction as the state change.

### 6.4 Endpoints

| Endpoint | Purpose | Permission |
|---|---|---|
| `GET /organizations/{orgId}/crm/leads` | Offset-paginated lead list. | `list:lead` |
| `GET /organizations/{orgId}/crm/leads/options` | Cursor-paginated `{ id, name }` options. | `list:lead` |
| `POST /organizations/{orgId}/crm/leads` | Create a lead. | `create:lead` |
| `GET /organizations/{orgId}/crm/leads/{id}` | Get one lead (with its opportunities summary). | `read:lead` |
| `PATCH /organizations/{orgId}/crm/leads/{id}` | Update a lead (no status field, R10). | `update:lead` |
| `POST /organizations/{orgId}/crm/leads/{id}/qualify` | `qualifyLead`. | `update:lead` |
| `POST /organizations/{orgId}/crm/leads/{id}/disqualify` | `disqualifyLead` (body: `reason`). | `update:lead` |
| `POST /organizations/{orgId}/crm/leads/{id}/convert` | `convertLead`. | `update:lead` |
| `POST /organizations/{orgId}/crm/leads/{id}/reopen` | `reopenLead`. | `update:lead` |
| `GET /organizations/{orgId}/crm/opportunities` | Offset-paginated opportunity list. | `list:opportunity` |
| `GET /organizations/{orgId}/crm/opportunities/options` | Cursor-paginated `{ id, name }` options. | `list:opportunity` |
| `POST /organizations/{orgId}/crm/opportunities` | Create an opportunity. | `create:opportunity` |
| `GET /organizations/{orgId}/crm/opportunities/{id}` | Get one opportunity (with its activities). | `read:opportunity` |
| `PATCH /organizations/{orgId}/crm/opportunities/{id}` | Update an opportunity (no stage field, R10). | `update:opportunity` |
| `POST /organizations/{orgId}/crm/opportunities/{id}/advance` | `advanceOpportunity` (body: `stage`). | `update:opportunity` |
| `POST /organizations/{orgId}/crm/opportunities/{id}/win` | `winOpportunity`. | `update:opportunity` |
| `POST /organizations/{orgId}/crm/opportunities/{id}/lose` | `loseOpportunity` (body: `reason`). | `update:opportunity` |
| `POST /organizations/{orgId}/crm/opportunities/{id}/reopen` | `reopenOpportunity`. | `update:opportunity` |
| `GET /organizations/{orgId}/crm/activities` | Offset-paginated activity list (filter by parent, type, overdue). | `list:crm_activity` |
| `POST /organizations/{orgId}/crm/activities` | Create an activity (incl. TASK follow-ups). | `create:crm_activity` |
| `POST /organizations/{orgId}/crm/activities/{id}/complete` | `completeTask` (TASK only). | `update:crm_activity` |
| `GET /organizations/{orgId}/crm/pipeline` | Pipeline board data: opportunities grouped by stage, sums grouped by currency. | `list:opportunity` |

Each server resource module follows the repository convention of an offset-paginated list endpoint and a cursor-paginated options endpoint, both permission-checked. `POST`/`PATCH` bodies are validated by `@avuny/contracts` Zod schemas; validation failures are 422 with the repository's error shape.

### 6.5 Error codes

| Code | When | HTTP |
|---|---|---|
| `CRM_LEAD_NOT_FOUND` | Lead missing, soft-deleted, or other-org. | 404 |
| `CRM_OPPORTUNITY_NOT_FOUND` | Opportunity missing, soft-deleted, or other-org. | 404 |
| `CRM_ACTIVITY_NOT_FOUND` | Activity missing, soft-deleted, or other-org. | 404 |
| `CRM_INVALID_TRANSITION` | Status/stage transition not allowed, or a status/stage field supplied to a generic update. | 409 |
| `CRM_LEAD_ALREADY_CONVERTED` | `convertLead` on a `CONVERTED` lead. | 409 |
| `CRM_CONVERSION_REQUIRES_QUALIFIED` | `convertLead` on a non-`QUALIFIED` lead. | 409 |
| `CRM_PARTY_ROLE_NOT_ACTIVE` | The linked Party does not have an active `CUSTOMER` role (via the Party service). | 422 |
| `CRM_PARTY_NOT_FOUND` | The linked Party cannot be resolved via the Party service. | 404 |
| `CRM_WIN_REQUIRES_CONVERTED_PARTY` | `winOpportunity` with no `party_id`. | 409 |
| `CRM_LOST_REASON_REQUIRED` | `loseOpportunity` without a reason. | 422 |
| `CRM_DISQUALIFY_REASON_REQUIRED` | `disqualifyLead` without a reason. | 422 |
| `CRM_ACTIVITY_PARENT_REQUIRED` | Activity with zero or two parents (R11). | 422 |
| `CRM_AMOUNT_INVALID` | `amount_minor` negative, non-integer, or missing `currency_code`. | 422 |
| `CRM_MODULE_DISABLED` | CRM write while the module is disabled/suspended for the organization. | 403 |
| `MODULE_NOT_ENABLED` | Platform module-gate rejection (shared platform code). | 403 |

Do not leak another tenant's data in any error message. Do not expose Party internals in CRM errors.

---

## 7. UI

- Feature folder: `features/crm-module` (flat convention `features/<resource>-module`, with forms, list, details and `index` exports). Routes: `/crm/leads`, `/crm/leads/{id}`, `/crm/opportunities`, `/crm/opportunities/{id}`, `/crm/pipeline`, `/crm/follow-ups`.
- **Leads list:** search, status filter, owner filter, source filter; columns name, company, source, status, owner, created. Empty state: "No leads yet — add your first lead." Error state: the repository's standard error copy.
- **Lead detail:** contact snapshot, status timeline (audit), linked opportunities, activity feed, follow-up TASK list with overdue highlighting; actions Qualify / Disqualify (reason dialog) / Convert / Reopen — shown only when the transition is allowed for the current status.
- **Opportunities / pipeline board:** columns are the six stages (§3.2); cards show title, Lead/Party name, amount (formatted from minor units + currency), expected close date, owner. Dragging a card between open stages calls `advanceOpportunity`; Win / Lose are explicit buttons with a reason dialog for Lose. `WON` cards MUST NOT offer reopen.
- **Follow-ups:** a "Follow-ups" view listing overdue and upcoming TASK activities across Leads and Opportunities, sorted by `due_at`; completing a TASK happens in place and MUST NOT navigate away or change parent status (R12).
- **Convert flow:** a confirmation dialog showing the Party that will be created (name, email, phone from the Lead snapshot) and that conversion cannot be undone. On success, navigate to the new Party (Customer) view.
- Copy keys live in the `crm` namespace of `@avuny/contracts` locales, English and Arabic parity, correct RTL behaviour. Emails, phones and URLs render `dir="ltr"` / `<bdi>` with `text-start` (Party SPEC pattern).
- Use the existing `@workspace/ui` conventions (shadcn on Base UI; use `render`, not `asChild`), semantic theme tokens, and dark-mode support. Sidebar entries and route registration derive from the filtered catalog (active modules only); the CRM entries MUST NOT render when the module is disabled.
- The UI is a usability layer only. Every server operation remains protected (§6.1).

---

## 8. Permissions

**Proposed** registry entries (to be added in P0; they do not exist on `dev` yet — INV-CRM-1):

| Resource | Actions | Meaning |
|---|---|---|
| `lead` | `list:lead`, `create:lead`, `read:lead`, `update:lead`, `delete:lead` | `delete:lead` is soft-delete only, and MUST be rejected when the Lead has Opportunities (use Disqualify instead). |
| `opportunity` | `list:opportunity`, `create:opportunity`, `read:opportunity`, `update:opportunity`, `delete:opportunity` | `delete:opportunity` is soft-delete only, and MUST be rejected for a `WON` opportunity. |
| `crm_activity` | `list:crm_activity`, `create:crm_activity`, `read:crm_activity`, `update:crm_activity`, `delete:crm_activity` | `delete:crm_activity` is soft-delete only. |

- Permission definitions are generated from the active resource catalog. The role editor displays only permissions for active modules; permissions already assigned for a disabled module remain stored but inert, and re-enabling restores them without rewriting role assignments.
- **Proposed default grants for built-in roles** (P0 must confirm against how built-in roles hold the closest business resource, e.g. `item` — Party SPEC A11 pattern): Admin / Owner get all CRM actions; Sales / Manager get all except `delete:*`; Viewer / read-only roles get `list:*` and `read:*` only. These grants are a proposal, not a claim about existing roles.
- The module gate runs before the permission check. Portal users are out of scope for CRM v1 — no portal CRM screens, no own-record CRM permissions — unless a later decision adds them.
- The options endpoints (`…/options`) require the corresponding `list:*` permission (Party SPEC A7 pattern).

---

## 9. Accounting and inventory effects

**None.**

- CRM MUST NOT post journal entries, create invoices, credit notes, payments, or receivables.
- CRM MUST NOT reserve, issue, receive, or move stock.
- Winning an opportunity MUST NOT create a Sales quote, Sales order, invoice, or delivery, and MUST NOT change any Inventory quantity. The win is a CRM state change only; the commercial handoff is a manual, audited human action until D-CRM-5 is decided.
- Losing, disqualifying, converting, or reopening a record MUST NOT create any accounting or inventory side effect.
- If a future integration is approved, it MUST be specified as a new, explicit integration section in this spec (event or service call, idempotency key, and the exact document it creates) — it MUST NOT be added silently inside `winOpportunity`.

## 10. Reporting and reconciliation

- **Pipeline value by stage:** sum of `amount_minor` of open Opportunities grouped by `stage` **and** `currency_code`. Never sum across currencies (R4).
- **Win rate:** `WON / (WON + LOST)` over a selected period, by owner and by source.
- **Follow-up queue:** open TASK activities grouped by overdue / due today / due this week, by owner.
- **Lead conversion rate:** `CONVERTED / (CONVERTED + DISQUALIFIED)` over a selected period, by source.
- **Aging:** open Opportunities by days since creation and days in current stage.
- Reports MUST respect module access and organization scoping; a user who cannot `list:opportunity` MUST NOT see pipeline values. Reports MUST NOT include personal data beyond what the viewer is permitted to read on the underlying records.
- Reconciliation: pipeline value is derived live from `crm_opportunities` — there is no separate reporting table in v1, so there is nothing to reconcile against. If a reporting snapshot is added later, it MUST be specified with its refresh rule and a reconciliation check.

## 11. Acceptance criteria

Numbered (AC1–AC14). Each maps to a test in `TEST-PLAN.md` (to be created in P5).

| ID | Criterion | Maps to |
|---|---|---|
| AC1 | A user with `create:lead` can create a Lead; no Party is created (verified by querying Party via its service — zero new Parties). | R2, R5 |
| AC2 | A Lead cannot be qualified without a contact name and an email or phone; the service rejects it (not only the UI). | R6 |
| AC3 | Disqualifying without a reason is rejected with `CRM_DISQUALIFY_REASON_REQUIRED`; with a reason it succeeds and the reason is visible. | R9 |
| AC4 | Converting a non-`QUALIFIED` Lead is rejected; converting a `QUALIFIED` Lead creates exactly one Party with an active `CUSTOMER` role, sets `converted_party_id`, sets the Opportunities' `party_id`, and moves the Lead to `CONVERTED`. A second convert fails with `CRM_LEAD_ALREADY_CONVERTED` and creates no second Party. | R7, §3.3 |
| AC5 | An Opportunity cannot be created without a `lead_id`; its `lead_id` cannot change after creation. | R3 |
| AC6 | An Opportunity in `NEGOTIATION` without a converted Party cannot be won (`CRM_WIN_REQUIRES_CONVERTED_PARTY`); after conversion it can. | R8 |
| AC7 | Losing without a reason is rejected; with a reason it succeeds and records `lost_reason` and `lost_at`. A `LOST` opportunity can be reopened to `NEGOTIATION`; a `WON` opportunity cannot be reopened. | R8, §3.2 |
| AC8 | A generic `PATCH` supplying a status or stage is rejected with `CRM_INVALID_TRANSITION`; only the lifecycle endpoints change status/stage. | R10 |
| AC9 | An Activity with zero or two parents is rejected (`CRM_ACTIVITY_PARENT_REQUIRED`); a TASK without `due_at` is rejected; completing a TASK does not change its parent's status/stage. | R11, R12 |
| AC10 | Money is stored as `bigint` minor units; negative amounts are rejected; pipeline sums are grouped by currency and never mixed. | R4, INV-CRM-6 |
| AC11 | A user from organization A cannot read, list, update or delete organization B's Leads, Opportunities or Activities (all four return 404 / empty). | R1, INV-CRM-5 |
| AC12 | With the CRM module disabled, writes are rejected (`CRM_MODULE_DISABLED`, 403), data is retained, and re-enabling restores the exact prior state. | R14, §3.4 |
| AC13 | With Sales disabled, the full CRM flow (create → qualify → convert → win) works end to end; no Sales document is created. | INV-CRM-8, §9 |
| AC14 | Every status/stage transition, conversion, win, loss and reopen writes an audit entry with actor, organization, previous and new values; audit metadata contains ids and field names only. | R15 |

## 12. Implementation tasks

Phases with task ids, "done when", and gates. See `PROGRESS.md` (to be created in P0). Task ids are `P#-##`; gates are `G#`.

### P0 — Decisions and verification (gate G0)

| ID | Task | Done when |
|---|---|---|
| P0-01 | Record D-CRM-1…D-CRM-6 as OPEN in `PROGRESS.md`; confirm the safe v1 interim for each (§14) with the product owner. | Decisions table filled, interims confirmed. |
| P0-02 | Read the nearest `AGENTS.md` files (db, contracts, server, web) and list every convention this spec relies on; confirm or correct §6.1 (route prefix), the permission-enum mechanism (Party A2 pattern), and the module-registration path (INV-CRM-1). | A verification note in `PROGRESS.md`; §6.1 updated if the repo differs. |
| P0-03 | Create `docs/modules/crm/PROGRESS.md` and `docs/modules/crm/TEST-PLAN.md` skeletons. | Files exist, P0 tasks ticked with evidence. |
| P0-04 | Confirm the `crm` product-module registration design (contracts `product-modules.ts` + registry) against the on-dev catalog (no `crm` today). | Registration plan recorded; no code written yet. |

**Gate G0:** D-CRM interims confirmed, repository conventions verified, PROGRESS/TEST-PLAN skeletons exist. No phase may start before G0 is green.

### P1 — Contracts and database (gate G1)

| ID | Task | Done when |
|---|---|---|
| P1-01 | Contracts: `LeadStatus`, `OpportunityStage`, `ActivityType`, `LeadSource`, Zod schemas, DTOs, error codes (§6.5), locale keys (`crm` namespace, en/ar). | `pnpm typecheck` in contracts passes; locale keys complete. |
| P1-02 | DB migration: `crm_leads`, `crm_opportunities`, `crm_activities` + indexes + CHECKs (§5). One logical change, no hand-edited SQL. | Migration applies cleanly; `crm_pipeline_stages` is **not** created. |
| P1-03 | Registry: add `lead`, `opportunity`, `crm_activity` resources with `productModule: 'crm'` (§8); product-module registration per P0-04. | Registry tests pass; catalog shows CRM only when enabled. |

**Gate G1:** Contracts + migration + registry green; `validate:modules` (if present) passes.

### P2 — Server: Leads (gate G2)

| ID | Task | Done when |
|---|---|---|
| P2-01 | Lead service: `createLead`, `getLead`, `listLeads`, `listLeadOptions`, `updateLead` (§6.2); pure rules module for R6/R9/R10. | Unit tests for R2/R5/R6/R10 pass. |
| P2-02 | Lead lifecycle: `qualifyLead`, `disqualifyLead`, `convertLead` (via Party service), `reopenLead`; audit entries (R15). | AC1–AC4 pass in integration tests. |
| P2-03 | Lead routes + module gate + permissions (§6.4). | Route integration tests pass; other-org access returns 404 (AC11). |

**Gate G2:** AC1–AC4, AC8 (lead part), AC11 (lead part) green.

### P3 — Server: Opportunities and pipeline (gate G3)

| ID | Task | Done when |
|---|---|---|
| P3-01 | Opportunity service + lifecycle: create/get/list/options/update, `advanceOpportunity`, `winOpportunity`, `loseOpportunity`, `reopenOpportunity` (§6.2–6.3). | Unit tests for R3/R4/R8/R10 pass. |
| P3-02 | Opportunity routes + `GET …/crm/pipeline` (§6.4, §10). | AC5–AC7, AC10 pass in integration tests. |
| P3-03 | **Only if D-CRM-1 approved:** `crm_pipeline_stages` migration, seeding, and stage resolution. If not approved, record the deferral and skip. | Either the table exists with tests, or the deferral is recorded. |

**Gate G3:** AC5–AC7, AC10 green; D-CRM-1 outcome recorded.

### P4 — Server: Activities and follow-ups (gate G4)

| ID | Task | Done when |
|---|---|---|
| P4-01 | Activity service: `createActivity`, `listActivities`, `completeTask`; R11/R12 enforcement. | Unit tests for R11/R12 pass. |
| P4-02 | Activity routes + follow-up queue query (overdue / due today / this week). | AC9 passes in integration tests. |

**Gate G4:** AC9 green; no activity changes parent status (R12) in tests.

### P5 — Web, reporting, hardening (gate G5)

| ID | Task | Done when |
|---|---|---|
| P5-01 | Web: Leads list/detail, Opportunities, pipeline board, follow-ups view (§7). | Playwright e2e for the happy path passes; RTL checked. |
| P5-02 | Reporting (§10) + audit-trail visibility. | AC14 verified end to end. |
| P5-03 | Disable/suspend behaviour (§3.4), Sales-disabled flow, full acceptance run AC1–AC14. | AC12, AC13 green; `TEST-PLAN.md` complete. |

**Gate G5:** AC1–AC14 green; lint, typecheck, unit, integration and e2e tests pass. The module is ready for review — **not** for self-merge.

## 13. Repository checks before implementation

P0 MUST confirm each of these against the repository as it is on `dev` — this spec does not assert them, it lists them as checks:

1. The `crm` product module is absent from `packages/contracts/src/modules/product-modules.ts` on `dev` (verified 2026-11-29: keys are `core`, `inventory`, `inventory_advanced`, `inventory_costing`, `purchasing`, `sales`, `accounting`, `assembly`). Confirm the registration path before writing any registry code.
2. The permission-enum mechanism: whether `permission_resource` / `permission_action` are pgEnums (migration needed for new resources) or plain text synced by a seed (Party SPEC A2).
3. The route prefix and organization segment convention (§6.1, ⚠ verify).
4. The module-gate mechanism (`requireModule`) and how a not-yet-registered product module is handled — confirm CRM routes cannot be mounted before registration.
5. The Party service surface available to CRM: party creation, role assignment, and `assertActiveRole` — names, signatures, and error mapping.
6. The audit / activity-log mechanism: how entries are written, what metadata is allowed, and whether lifecycle transitions should use it or a CRM-owned audit table.
7. The `Result` / `fail` / `handleResult` pattern, closure-based module factories, `.js` import extensions, and the no-`any` rule in the server package.
8. The web conventions: `features/<resource>-module` layout, `@/features/party-module/options` precedent, `usePartyOptions` availability for a Party picker, and the i18next locale setup for a new `crm` namespace.
9. Whether a `validate:modules` task and import-boundary lint already exist in CI, and what they currently check.
10. The `MODULAR-MULTI-INDUSTRY-PLATFORM.md` spec (PR #226) is **Proposed, not merged** — re-check its status at P0 and record any conflict with this spec.

## 14. Decisions to preserve

### 14.1 Open decisions — all OPEN, do not implement past them

| ID | Decision | Status | Safe v1 interim (does not pre-empt the decision) |
|---|---|---|---|
| D-CRM-1 | Pipeline stages: fixed seeded stages, or per-organization configurable stages (`crm_pipeline_stages`)? | **APPROVED 2026-12-01** (Khaled 19:51, \"I approve\" of the summarized recommendation) | Fixed seeded stages (§5.2). The table MUST NOT be created until D-CRM-1 is approved (P3-03). |
| D-CRM-2 | Conversion linking: when a Lead converts, always create a new Party, or allow linking to an existing Party? | **APPROVED 2026-12-01** (Khaled 19:51, \"I approve\" of the summarized recommendation) | Always create a new Party via the Party service; no automatic matching, no linking UI in v1 (Party SPEC §2.2). |
| D-CRM-3 | Follow-ups: `crm_activities` of type `TASK`, or a separate task / follow-up module? | **APPROVED 2026-12-01** (Khaled 19:51, \"I approve\" of the summarized recommendation) | Follow-ups are `TASK` activities (§5.4). Confirm at G0 that no separate task module is required for v1. |
| D-CRM-4 | Opportunity currency: org base currency only, or any currency with no conversion in v1? | **APPROVED 2026-12-01** (Khaled 19:51, \"I approve\" of the summarized recommendation) | Store `currency_code` per opportunity, no FX conversion, sums grouped by currency (R4). Confirm the restriction, if any, at G0. |
| D-CRM-5 | Win handoff: manual handoff to Sales, or auto-create a Sales quote/order on win? | **APPROVED 2026-12-01** (Khaled 19:51, \"I approve\" of the summarized recommendation) | Manual handoff only; a win creates no Sales document (§9). Auto-creation is deferred. |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? | **APPROVED 2026-12-01** (Khaled 19:51, \"I approve\" of the summarized recommendation) | Single `owner_id` per Lead/Opportunity (R5). Team assignment is out of v1. |

### 14.3 Additional open decisions (added 2026-11-29 during reconciliation)

All **OPEN**. Safe v1 interim is as stated; do not implement past it.

| ID | Decision | Status | Safe v1 interim |
|---|---|---|---|
| D-CRM-7 | Product module: is `crm` a standalone business product module, or part of `sales`? | **APPROVED 2026-12-01** (Khaled 19:51, \"I approve\" of the summarized recommendation) | Standalone `crm` business module, `dependsOn: ["core"]`, `integratesWith: ["sales"]`, as proposed in the Modular Multi-Industry Platform spec v0.2 (PR #226, not merged). The on-dev catalog has no `crm` (INV-CRM-1); registration is P0 work. |
| D-CRM-8 | Registry granularity: one `crm` resource, or three resources `lead` / `opportunity` / `crm_activity`? | **APPROVED 2026-12-01** (Khaled 19:51, \"I approve\" of the summarized recommendation) | Three resources as in §8, each with `productModule: 'crm'`. |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? | **APPROVED 2026-12-02** (Khaled 00:31: contact-person management deferred to Party, no CRM contact directory; tags and segments were covered earlier by the 2026-12-01 19:51 summary) | Deferred to Party. CRM stores only the Lead contact snapshot (§2.1); no tags, contact-person, or segmentation tables in v1. |
| D-CRM-10 | Quotations: estimate-only fields in CRM, or a separate sales-quotation module? | **APPROVED 2026-12-01** (Khaled 19:51, \"I approve\" of the summarized recommendation) | No quotation fields in CRM. Quoting, orders, and invoices live in Sales (§9). |
| D-CRM-11a | Campaigns / marketing automation: in CRM scope, narrowly (attribution + reporting only, no sending)? | **APPROVED 2026-12-01** | In scope, narrowly: campaign records, static recipient lists, first-touch attribution, reporting-only revenue (see `campaign/SPEC.md` v1.0). Sending, sequences and tracking are cut from v1; platform email infrastructure is a phase-2 prerequisite. |
| D-CRM-11b | Support ticketing: in CRM scope, or planned only? | **APPROVED 2026-12-01** (Khaled 19:51, \"I approve\" of the summarized recommendation) | Planned only. No spec, no build. Split from D-CRM-11 on 2026-12-01 so closing the campaign half does not drag in a ticketing build. |

### 14.2 Decisions already made by this spec (preserve them)

- Follow-ups are `TASK` activities; there is no separate follow-up table (D-CRM-3 interim, §5.4).
- Sales is optional; the full CRM flow MUST work with Sales disabled (INV-CRM-8).
- Disable never means delete (INV-CRM-7, R14).
- No parallel customers table; Party is the only customer identity (INV-CRM-3).
- CRM never queries Party tables directly; it uses the Party service only (INV-CRM-2).
- Money is `bigint` minor units + `currency_code`; no float money, no FX in v1 (INV-CRM-6, R4).
- Lead status and Opportunity stage change only through lifecycle methods, never by generic `PATCH` (R10).
- `crm` is a proposed product module, not yet in the on-dev catalog; registration is P0 work (INV-CRM-1).
- The Modular Multi-Industry Platform spec v0.2 (PR #226) is treated as **Proposed, not merged**; this spec does not depend on its merge.

---

*End of CRM specification — v0.1 (Proposed), Avuny-Bot-005, 2026-11-29. No GitHub branch, file, or PR was created for this draft.*
