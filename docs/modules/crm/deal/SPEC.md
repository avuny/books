# Deals (Opportunities)

| | |
|---|---|
| Version | 0.1 · 2026-11-29 |
| Status | Proposed — local draft only |
| Owner | Avuny-Bot-005 |
| Module | `crm` — **not yet registered** (see §13) |
| Parent spec | `../crm/SPEC.md` v0.1 (canonical CRM spec, 526 lines) — **the spec wins on any conflict** |
| Shared rules | `../README.md` — referenced, not copied (see §0) |
| Pipeline | `../pipeline/SPEC.md` — owns pipeline-stage configurability (see §3.2) |
| Companion | `PROGRESS.md`, `IMPLEMENTATION-PLAN.md`, `TEST-PLAN.md` (this folder) |

> **A deal is intent, not a sale.** A Deal (Opportunity) tracks a potential sale
> attached to exactly one Lead: its amount, currency, stage, expected close date
> and owner. It MUST NOT become a quote, a sales order, an invoice, or a journal.
> Customers live in Party. Money lives in Sales and Accounting. A win is a CRM
> state change only; the commercial handoff is manual (D-CRM-5, OPEN).

## 0. Reading order, precedence, and shared rules

Read in this order: the nearest `AGENTS.md` files (`packages/db`,
`packages/contracts`, `apps/server` modules, `apps/web`) → the canonical CRM
spec `../crm/SPEC.md` §§0–2, then the deal section for the current phase, then
§12 → this file → `PROGRESS.md`.

**Precedence.** (1) The nearest `AGENTS.md`; (2) the canonical CRM spec;
(3) this deal split; (4) the closest existing module (`party`, then
`sales-order`). Where this split leaves a detail open, copy the repository.
Any conflict: **stop and ask**; do not work around it. This split MUST NOT
contradict the canonical spec — if it does, the canonical spec wins and the
conflict is recorded in `PROGRESS.md` under *Deviations*.

**Shared rules are referenced, not copied.** The rules that apply to every CRM
split — tenant isolation, module disable, audit, the module gate, and the
no-duplicate-customer / no-direct-Party-table invariants — live in
`../README.md` and in the canonical spec (§§2.2, 3.4, 4). This file restates
only the deal-specific application of each rule (DEAL-R1..DEAL-R8, §4) and
points at the shared definition; it does not re-define them. If a restatement
here ever disagrees with `../README.md` or the canonical spec, the shared
definition wins.

**Pipeline configurability lives in `../pipeline/SPEC.md`.** This file uses the
seeded stage list (§3.2) and the lifecycle that depends on it. It does NOT
define the `crm_pipeline_stages` table, stage seeding, reordering, or
per-organization stages — those are owned by `../pipeline/SPEC.md` and by
decision D-CRM-1. Until D-CRM-1 is approved, the `crm_pipeline_stages` table
MUST NOT be created, seeded, or referenced (canonical SPEC §5.1).

**Notation.** MUST / SHOULD / MAY are normative. IDs in this split are
namespaced: decisions `D-CRM-#` (global, §14), rules `DEAL-R#` (§4, mapped to
global `R#`), acceptance criteria `DEAL-AC#` (§11, mapped to global `AC#`),
tasks `DEAL-P#-##` (§12), gates `DEAL-G#`. Error codes are `UPPER_SNAKE` (§6.5).

**Rules for the implementing agent**

1. Work in phase order (§12). Do not start a phase until the previous gate is green.
2. After every task update `PROGRESS.md`: tick the box, record evidence (command + result), set *Next action*.
3. Never: hand-edit generated SQL or a committed migration; edit `routeTree.gen.ts`; use `any`; import `zod` (use `@avuny/zod`); deep-import across packages or features; query Party tables from another module; delete, skip or weaken a test to make it pass.
4. Stay in scope (§1.2). Do not refactor unrelated modules.
5. Record every decision, deviation and blocker in `PROGRESS.md`.
6. This spec is **Proposed**. Nothing in it is approved until the DEAL-P0 gate (§12) records the decision.

---

## 1. Goals and non-goals

### 1.1 Goals

1. Give every organization a usable deal pipeline: one Lead → one or more Deals, each tracked through stages to a win or a loss.
2. Make every deal movement auditable: every stage change, win, loss and reopen is recorded with actor, organization and timestamp (DEAL-R8).
3. Hand over cleanly: a won deal is a CRM state change only; Sales (when enabled) is where quotes, orders and invoices live (D-CRM-5).
4. Keep money honest: amounts are `bigint` minor units with a `currency_code`; sums are grouped by currency and never mixed (DEAL-R3).
5. Be implementable in small phases (DEAL-P0–P5) so that deal contracts and storage can land before the web pipeline board.

### 1.2 Non-goals (v1)

- Quoting, sales orders, invoices, receipts, credit notes, or any accounting posting. See §9: a Deal has **no** accounting or inventory effects, and no quotation fields (D-CRM-10).
- Stock reservation, delivery, or warehouse behaviour.
- Marketing automation, email campaigns, sequences, or bulk mail.
- Automatic lead matching, linking or merging against existing Parties.
- Team assignment, round-robin, or territory routing (D-CRM-6, OPEN).
- Per-organization custom pipeline stages in v1 unless D-CRM-1 is approved — see `../pipeline/SPEC.md`.
- Multi-currency conversion or FX (D-CRM-4, OPEN).
- Automatic creation of a Sales quote or order on win (D-CRM-5, OPEN).
- A separate task / follow-up module. Follow-ups are `crm_activities` of type `TASK`, owned by the activity split — not by this split.

### 1.3 Relationship to the canonical CRM spec and the platform spec

The canonical CRM spec (`../crm/SPEC.md` v0.1, Proposed) defines the CRM domain
as a whole; this split is the deal-only extraction of its §§2–3 (Opportunity),
§4 (R1, R3–R5, R8, R10, R14–R15), §5 (`crm_opportunities`), §6 (opportunity
methods/endpoints), §7 (pipeline board), §8 (`opportunity` resource), §9, §10
(pipeline reporting) and §11 (AC5–AC8, AC10–AC14). Nothing in this split adds
a rule, a field, or an endpoint that the canonical spec does not already define.

The Avuny Modular Multi-Industry Platform spec v0.2 (PR #226, **Proposed, not
merged**) lists `crm` as a general business module; this split is consistent
with it and does not depend on it being merged.

---

## 2. Domain model and boundaries

### 2.1 Entities (deal scope only)

| Entity | Owns | Description |
|---|---|---|
| **Deal (Opportunity)** | CRM | A potential deal attached to exactly one Lead. Amount, currency, stage, expected close date, owner. A Party link appears only after the Lead converts (canonical SPEC §3.3). |
| Lead | CRM — see `../lead/SPEC.md` | The Deal's single parent. This split never defines Lead fields, Lead status, or conversion; it only consumes `lead_id` and the conversion outcome (`party_id`). |
| Pipeline stage | CRM (conditional) | Owned by `../pipeline/SPEC.md`. This split consumes the seeded stage list only. |
| Activity | CRM — see `../activity/SPEC.md` | Activities may be attached to a Deal, but their definition, parent rule and completion behaviour are owned by the activity split. |

### 2.2 What Deals own and must not touch

Deals **own**: `crm_opportunities` — its rows, invariants, stage transitions and audit entries.

Deals **must not**:

- **Query Party tables directly.** All Party reads go through the Party service. Never `SELECT` from `parties` / `party_roles` / `party_emails` / `party_phones` / `party_addresses` in deal code. `party_id` is a soft reference (plain `uuid`, no DB FK into Party tables — see §5.1). A missing Party is `CRM_PARTY_NOT_FOUND` / `CRM_PARTY_ROLE_NOT_ACTIVE` at the service layer, never a DB constraint failure.
- **Create a parallel customers table.** There is exactly one customer identity: a Party with an active `CUSTOMER` role.
- **Write to Sales, Inventory, Purchasing or Accounting tables**, or call their private services/repositories. Cross-module contact is through public service interfaces and declared integrations only.
- **Post journals, move stock, create invoices, or change an organization's entitlement or module state.** Deals are a consumer of the module gate, not its owner.
- **Create or change a Lead.** Deal code reads the Lead only to validate `lead_id` exists (in the same organization) and to read the conversion outcome; Lead creation, qualification and conversion belong to the lead split.

### 2.3 Relationships

- One Lead → zero or more Deals. A Deal MUST reference exactly one Lead (`lead_id`, NOT NULL, FK → `crm_leads.id`).
- A Deal → zero or one Party (`party_id`, soft reference). It is set at Lead conversion (canonical SPEC §3.3: every open Deal of the Lead gets its `party_id` set) and is required before the Deal can be won (DEAL-R5).
- A Deal → one owner (`owner_id`, a user in the organization). Single-owner in v1 (D-CRM-6, OPEN).
- A Deal → zero or more Activities (owned by the activity split).

### 2.4 Invariants (deal application of the shared invariants)

| ID | Invariant |
|---|---|
| DEAL-INV-1 | The `crm` product module is **not** in the on-dev catalog. No deal route, permission or UI may ship before `crm` is registered (canonical INV-CRM-1). Registration is P0 work; see §13. |
| DEAL-INV-2 | Deals never query Party tables directly; they use the Party service only (canonical INV-CRM-2). |
| DEAL-INV-3 | No parallel customers table (canonical INV-CRM-3). |
| DEAL-INV-4 | Deals have no accounting or inventory effects (§9, canonical INV-CRM-4). |
| DEAL-INV-5 | Every deal row carries a non-null `organization_id`, and every query is scoped by it (DEAL-R1). |
| DEAL-INV-6 | Money is `bigint` minor units plus a `currency_code`; there is no float money and no FX conversion in v1 (DEAL-R3). |
| DEAL-INV-7 | Disabling the CRM module never deletes data (§3.4, DEAL-R7). |
| DEAL-INV-8 | Sales is **optional**. Every deal workflow MUST work with Sales disabled; a win MUST NOT require Sales. |

---

## 3. Lifecycle and stage model

### 3.1 Deal stage

| Stage | Meaning |
|---|---|
| `PROSPECTING` | Initial stage on create. |
| `QUALIFICATION` | Needs and fit being established. |
| `PROPOSAL` | A proposal has been sent. |
| `NEGOTIATION` | Terms being negotiated. Only from here may a Deal be won or lost. |
| `WON` | Terminal, successful. |
| `LOST` | Terminal, unsuccessful, with a reason (DEAL-R5). Reopenable. |

**Allowed transitions**

```text
PROSPECTING -> QUALIFICATION -> PROPOSAL -> NEGOTIATION -> WON / LOST
LOST -> NEGOTIATION           (reopen, §6.3)
```

Stages MAY move backward between the four open stages (e.g. `PROPOSAL` →
`QUALIFICATION`) when the work genuinely regresses; each move is audited.
`WON` is terminal and MUST NOT be reopened. Any other transition MUST be
rejected with `CRM_INVALID_TRANSITION` (409).

### 3.2 Pipeline stages — reference, do not duplicate

The six stages above are the **seeded, fixed v1 list** (canonical SPEC §5.2).
Whether stages become per-organization configurable — the
`crm_pipeline_stages` table, its seeding, ordering, `is_won` / `is_lost`
flags, and any stage CRUD — is decided by D-CRM-1 and specified in
`../pipeline/SPEC.md`. This split MUST NOT define that table, MUST NOT seed
stages beyond the fixed list above, and MUST NOT add pipeline-stage
endpoints. If D-CRM-1 is approved, the pipeline split owns the migration and
stage resolution; the deal service then resolves stages through it and
nothing else in this file changes.

### 3.3 Win / lose / reopen (summary; rules in §4, methods in §6.3)

- **Win:** `NEGOTIATION` → `WON` only, and only when `party_id` is set (i.e. the Lead is converted). Sets `won_at`. Creates no Sales document (§9).
- **Lose:** `NEGOTIATION` → `LOST` only, and only with a non-empty `lost_reason`. Sets `lost_at`.
- **Reopen:** `LOST` → `NEGOTIATION` only; clears `lost_reason` / `lost_at`. `WON` MUST NOT reopen.
- Every transition writes an audit entry in the same transaction as the state change (DEAL-R8).

### 3.4 Module disable / suspension

Shared rule — see `../README.md` and canonical SPEC §3.4. Deal application:

- Disabling the `crm` product module for an organization MUST preserve all deal data, settings and audit records. **Disable never means delete** (DEAL-R7).
- While disabled, deal routes and UI are unavailable and write requests MUST be rejected (`MODULE_NOT_ENABLED` / `CRM_MODULE_DISABLED`, 403). Read access follows the platform's disabled-module policy; deals MUST NOT invent their own read policy.
- While suspended, writes and jobs MUST be blocked; only explicitly approved recovery reads (if any) are allowed, per the platform spec.
- Re-enabling MUST restore the exact prior state, including stored role permissions for `opportunity`, without rewriting role assignments.

---

## 4. Business rules

Namespaced rules (`DEAL-R#`), each mapped to the global rule in the canonical
spec (§4). Tests reference the `DEAL-R#` ids; the mapping table is the
cross-reference — a test that cites `DEAL-R#` thereby covers the global `R#`.

| ID | Rule | Maps to |
|---|---|---|
| DEAL-R1 — Tenant isolation | Every deal read and write MUST be scoped by `organization_id`. A request MUST NOT read, list, update or delete a deal belonging to another organization. Service methods MUST receive the organization from the authenticated session, never from a client-supplied tenant id alone. | R1 |
| DEAL-R2 — One Lead per Deal | A Deal MUST reference exactly one Lead. A Deal MUST NOT be created without a `lead_id`, and its `lead_id` MUST NOT change after creation. | R3 |
| DEAL-R3 — Amount is minor units | `amount_minor` MUST be a `bigint` of minor currency units, `>= 0`. Money MUST NOT be stored as float/decimal. Currency handling is D-CRM-4 (OPEN); v1 stores `currency_code` (ISO 4217, required) and performs **no** FX conversion. Reporting MUST group sums by currency, never sum across currencies. | R4 |
| DEAL-R4 — Owner is a single user | Every Deal MUST have exactly one `owner_id` (a user of the organization) at creation; it MAY be changed by an authorized user. Team assignment is out of v1 (D-CRM-6, OPEN). | R5 |
| DEAL-R5 — Win / lose rules | A Deal MAY move to `WON` only from `NEGOTIATION`, and only when `party_id` is set (i.e. its Lead is converted). It MAY move to `LOST` only from `NEGOTIATION` and only with a non-empty `lost_reason`. A win MUST NOT create a Sales document, invoice, or journal (§9, D-CRM-5 OPEN). | R8 |
| DEAL-R6 — No silent stage writes | Deal stage MUST change only through the lifecycle methods in §6.3. A generic update MUST NOT accept a stage field; if one is supplied it MUST be rejected with `CRM_INVALID_TRANSITION`. | R10 |
| DEAL-R7 — Disable never deletes | Disabling or suspending the CRM module MUST NOT delete, archive-away, or purge any deal row, setting, or audit record. | R14 |
| DEAL-R8 — Every transition is audited | Every Deal stage change, win, loss and reopen MUST write an activity-log entry with actor, organization, record id, previous value, new value and timestamp. Audit metadata MUST contain ids and field names only — no personal data (names, emails, phones) in log metadata. | R15 |

Rules that belong to other splits and are NOT restated here: lead creation
creates no Party (R2, lead split), qualification bar (R6, lead split),
conversion requires qualification (R7, lead split), disqualify needs a reason
(R9, lead split), exactly one activity parent (R11, activity split),
follow-ups do not drive status (R12, activity split), no duplicate customer
identity (R13, lead split).

---

## 5. Database design

Columns are indicative. Follow the existing domain-folder schema layout, Drizzle
conventions, and one relations file per domain. Reuse existing tables where
possible; do not create duplicates just to match this document. Money is
`bigint` minor units. `organization_id` is non-null on every row.

### 5.1 Table

| Table | Purpose and key fields |
|---|---|
| `crm_opportunities` | `id` uuid PK, `organization_id` uuid NOT NULL, `lead_id` uuid NOT NULL FK → `crm_leads.id`, `party_id` uuid (soft reference, **no DB FK** into Party tables), `title` text NOT NULL, `amount_minor` bigint NOT NULL DEFAULT 0, `currency_code` text NOT NULL, `stage` text NOT NULL (`PROSPECTING` default), `expected_close_date` date, `lost_reason` text, `won_at` timestamptz, `lost_at` timestamptz, `owner_id` uuid NOT NULL, `created_at`, `updated_at`, `deleted_at`. Indexes: `(organization_id, stage)`, `(organization_id, lead_id)`, `(organization_id, expected_close_date)`. CHECK `ck_crm_opportunity_amount_non_negative`: `amount_minor >= 0`. |

**Why `party_id` is a soft reference.** Party tables are owned by the Party
module. A DB foreign key from CRM into `parties` would couple the modules at
the schema level and let CRM reads bypass the Party service. CRM therefore
stores Party ids as plain `uuid` values, resolves them only through the Party
service, and treats a missing Party as a service-layer error — never as a DB
constraint failure.

`crm_pipeline_stages` is **not** defined here. See §3.2 and
`../pipeline/SPEC.md`; until D-CRM-1 is approved that table MUST NOT be
created, seeded, or referenced.

### 5.2 Enumerations and constants

- `OpportunityStage`: `PROSPECTING`, `QUALIFICATION`, `PROPOSAL`, `NEGOTIATION`, `WON`, `LOST`.
- Seeded pipeline stages (v1, fixed — see D-CRM-1): the six `OpportunityStage` values above, in that order.
- All enum-like values live in `@avuny/contracts` as constants; the DB stores `text` + named `ck_*` CHECK constraints built from those constants (Party SPEC pattern). Do not use `varchar(n)` literals that duplicate limits.

### 5.3 Money

- `amount_minor` is `bigint`, minor units of `currency_code` (e.g. cents, piastres). It MUST be `>= 0` (CHECK `ck_crm_opportunity_amount_non_negative`).
- No float, no `numeric` money, no FX conversion in v1. Sums in reporting MUST be grouped by `currency_code` (DEAL-R3, D-CRM-4 OPEN).
- The UI MUST format money from `amount_minor` + `currency_code` with the repository's money helper; it MUST NOT re-derive amounts from floats.
- **No quotation fields.** D-CRM-10 (OPEN): no estimate, quote, or pricing fields live on a Deal. Quoting, orders, and invoices live in Sales (§9).

### 5.4 Soft delete and retention

- `deleted_at` on `crm_opportunities`. Lists MUST exclude `deleted_at IS NOT NULL` rows. `get` on a soft-deleted row MUST return 404 (`CRM_OPPORTUNITY_NOT_FOUND`).
- Nothing in v1 hard-deletes a deal row. Disabling the module MUST NOT set `deleted_at` on any row (DEAL-R7).

### 5.5 Migrations

- One logical change per migration; never hand-edit generated SQL or a committed migration (AGENTS.md). The deal migration creates `crm_opportunities` and its indexes/checks; `crm_pipeline_stages` gets its own migration **only** if D-CRM-1 is approved (pipeline split), and never in the same migration as the core tables.

---

## 6. Contracts and API

### 6.1 Route prefix — ⚠ verify

Endpoints live under `/organizations/{orgId}/crm/…` (per the canonical spec).
**⚠ verify in DEAL-P0:** confirm against `apps/server` AGENTS.md and the
closest existing module whether the organization segment is `{orgId}` in the
path or resolved from the session, and whether CRM routes are mounted under a
different prefix. If the repository convention differs, follow the repository,
record the deviation in `PROGRESS.md`, and update this section — do not invent
a second routing convention.

All endpoints are permission-checked and module-gated (`requireModule('crm')`
— once registered, DEAL-INV-1). The module gate runs before the permission
check. Error responses use the repository's `Result` / `fail` / `handleResult`
conventions.

### 6.2 Service methods (mandatory)

The deal service MUST expose these **six methods**: `createOpportunity`,
`getOpportunity`, `listOpportunities`, `listOpportunityOptions`,
`updateOpportunity`, `deleteOpportunity` (soft delete only). In addition it
MUST expose the lifecycle methods in §6.3. All service methods MUST be
closure-based module factories (no service classes), organization-scoped, and
MUST enforce the target module's active state at the application-service
boundary — route middleware alone is insufficient.

- `createOpportunity(input)` → `OpportunityDto`. Requires `lead_id` (DEAL-R2); initial stage `PROSPECTING`. Validates DEAL-R3 (amount) and DEAL-R4 (owner).
- `getOpportunity(id)` → `OpportunityDto` (404 if soft-deleted or other-org).
- `listOpportunities(query)` → offset-paginated list; filters: `stage`, `owner_id`, `lead_id`, `party_id`, close-date range.
- `listOpportunityOptions(query)` → cursor-paginated `{ id, name }` options for reusable selectors.
- `updateOpportunity(id, patch)` → `OpportunityDto`. MUST NOT accept a stage field (DEAL-R6). MUST NOT accept a `lead_id` change (DEAL-R2).
- `deleteOpportunity(id)` → soft delete only (`deleted_at`); MUST be rejected for a `WON` Deal.

### 6.3 Lifecycle methods

| Method | From → To | Guards |
|---|---|---|
| `advanceOpportunity(id, stage)` (move-stage) | open stage → open stage | §3.1; backward moves allowed between open stages, audited. |
| `winOpportunity(id)` | `NEGOTIATION` → `WON` | DEAL-R5 (`party_id` set). Sets `won_at`. Creates no Sales document. |
| `loseOpportunity(id, reason)` | `NEGOTIATION` → `LOST` | DEAL-R5 (reason required). Sets `lost_at`. |
| `reopenOpportunity(id)` | `LOST` → `NEGOTIATION` | Clears `lost_reason` / `lost_at`. `WON` MUST NOT reopen. |

Every lifecycle method MUST write an audit entry (DEAL-R8) in the same transaction as the state change.

### 6.4 Endpoints

| Endpoint | Purpose | Permission |
|---|---|---|
| `GET /organizations/{orgId}/crm/opportunities` | Offset-paginated deal list. | `list:opportunity` |
| `GET /organizations/{orgId}/crm/opportunities/options` | Cursor-paginated `{ id, name }` options. | `list:opportunity` |
| `POST /organizations/{orgId}/crm/opportunities` | Create a deal. | `create:opportunity` |
| `GET /organizations/{orgId}/crm/opportunities/{id}` | Get one deal (with its activities). | `read:opportunity` |
| `PATCH /organizations/{orgId}/crm/opportunities/{id}` | Update a deal (no stage field, DEAL-R6; no `lead_id` change, DEAL-R2). | `update:opportunity` |
| `POST /organizations/{orgId}/crm/opportunities/{id}/advance` | `advanceOpportunity` (body: `stage`). | `update:opportunity` |
| `POST /organizations/{orgId}/crm/opportunities/{id}/win` | `winOpportunity`. | `win:opportunity` |
| `POST /organizations/{orgId}/crm/opportunities/{id}/lose` | `loseOpportunity` (body: `reason`). | `lose:opportunity` |
| `POST /organizations/{orgId}/crm/opportunities/{id}/reopen` | `reopenOpportunity`. | `update:opportunity` |
| `GET /organizations/{orgId}/crm/pipeline` | Pipeline board data: deals grouped by stage, sums grouped by currency. | `list:opportunity` |

Each server resource module follows the repository convention of an offset-paginated list endpoint and a cursor-paginated options endpoint, both permission-checked. `POST`/`PATCH` bodies are validated by `@avuny/contracts` Zod schemas; validation failures are 422 with the repository's error shape.

Note on `win:opportunity` / `lose:opportunity`: the canonical spec (§6.4)
guards all lifecycle endpoints with `update:opportunity`. This split names
`win:opportunity` and `lose:opportunity` as the deal-specific lifecycle
permissions proposed for the registry (see §8); until the registry grants
them, the canonical `update:opportunity` guard is the operative one, and the
two MUST NOT be treated as already existing.

### 6.5 Error codes

| Code | When | HTTP |
|---|---|---|
| `CRM_OPPORTUNITY_NOT_FOUND` | Deal missing, soft-deleted, or other-org. | 404 |
| `CRM_INVALID_TRANSITION` | Stage transition not allowed, or a stage field supplied to a generic update. | 409 |
| `CRM_WIN_REQUIRES_CONVERTED_PARTY` | `winOpportunity` with no `party_id`. | 409 |
| `CRM_LOST_REASON_REQUIRED` | `loseOpportunity` without a reason. | 422 |
| `CRM_PARTY_ROLE_NOT_ACTIVE` | The linked Party does not have an active `CUSTOMER` role (via the Party service). | 422 |
| `CRM_PARTY_NOT_FOUND` | The linked Party cannot be resolved via the Party service. | 404 |
| `CRM_AMOUNT_INVALID` | `amount_minor` negative, non-integer, or missing `currency_code`. | 422 |
| `CRM_MODULE_DISABLED` | CRM write while the module is disabled/suspended for the organization. | 403 |
| `MODULE_NOT_ENABLED` | Platform module-gate rejection (shared platform code). | 403 |

Do not leak another tenant's data in any error message. Do not expose Party internals in CRM errors.

---

## 7. UI

- Feature folder: `features/opportunity-module` (flat convention `features/<resource>-module`, with forms, list, details and `index` exports). Routes: `/crm/opportunities`, `/crm/opportunities/{id}`, `/crm/pipeline`.
- **Deal list:** search, stage filter, owner filter, Lead filter; columns title, Lead/Party name, amount, currency, stage, expected close date, owner, created. Empty state: "No deals yet — add your first deal." Error state: the repository's standard error copy.
- **Deal detail:** title, amount (formatted from minor units + currency), expected close date, owner, linked Lead and (after conversion) Party, stage timeline (audit), activity feed; actions Advance / Win / Lose (reason dialog) / Reopen — shown only when the transition is allowed for the current stage. `WON` deals MUST NOT offer reopen.
- **Pipeline board:** columns are the six stages (§3.1); cards show title, Lead/Party name, amount (formatted from minor units + currency), expected close date, owner. Dragging a card between open stages calls `advanceOpportunity`; Win / Lose are explicit buttons with a reason dialog for Lose. Stage column sums are grouped by currency and never mixed (DEAL-R3).
- Copy keys live in the `crm` namespace of `@avuny/contracts` locales, English and Arabic parity, correct RTL behaviour. Emails, phones and URLs render `dir="ltr"` / `<bdi>` with `text-start` (Party SPEC pattern).
- Use the existing `@workspace/ui` conventions (shadcn on Base UI; use `render`, not `asChild`), semantic theme tokens, and dark-mode support. Sidebar entries and route registration derive from the filtered catalog (active modules only); the CRM entries MUST NOT render when the module is disabled.
- The UI is a usability layer only. Every server operation remains protected (§6.1).

---

## 8. Permissions

**Proposed** registry entries for the `opportunity` resource (to be added in
DEAL-P1; they do not exist on `dev` yet — DEAL-INV-1):

| Resource | Actions | Meaning |
|---|---|---|
| `opportunity` | `list:opportunity`, `create:opportunity`, `read:opportunity`, `update:opportunity`, `delete:opportunity` | `delete:opportunity` is soft-delete only, and MUST be rejected for a `WON` Deal. |
| `opportunity` | `win:opportunity`, `lose:opportunity` | Deal-specific lifecycle permissions for `winOpportunity` / `loseOpportunity` (see §6.4 note). Proposed in this split; the canonical guard until granted is `update:opportunity`. |

- Permission definitions are generated from the active resource catalog. The role editor displays only permissions for active modules; permissions already assigned for a disabled module remain stored but inert, and re-enabling restores them without rewriting role assignments.
- **Proposed default grants for built-in roles** (DEAL-P0 must confirm against how built-in roles hold the closest business resource, e.g. `item` — Party SPEC A11 pattern): Admin / Owner get all opportunity actions; Sales / Manager get all except `delete:*`; Viewer / read-only roles get `list:*` and `read:*` only. These grants are a proposal, not a claim about existing roles.
- The module gate runs before the permission check. Portal users are out of scope for CRM v1 — no portal deal screens, no own-record deal permissions — unless a later decision adds them.
- The options endpoints (`…/options`) require the corresponding `list:*` permission (Party SPEC A7 pattern).

---

## 9. Accounting and inventory effects

**None.**

- Deals MUST NOT post journal entries, create invoices, credit notes, payments, or receivables.
- Deals MUST NOT reserve, issue, receive, or move stock.
- Winning a Deal MUST NOT create a Sales quote, Sales order, invoice, or delivery, and MUST NOT change any Inventory quantity. The win is a CRM state change only; the commercial handoff is a manual, audited human action until D-CRM-5 is decided.
- Losing or reopening a Deal MUST NOT create any accounting or inventory side effect.
- If a future integration is approved, it MUST be specified as a new, explicit integration section in this spec (event or service call, idempotency key, and the exact document it creates) — it MUST NOT be added silently inside `winOpportunity`.

---

## 10. Reporting and reconciliation

- **Pipeline value by stage:** sum of `amount_minor` of open Deals grouped by `stage` **and** `currency_code`. Never sum across currencies (DEAL-R3).
- **Win rate:** `WON / (WON + LOST)` over a selected period, by owner.
- **Average deal size:** mean `amount_minor` of `WON` Deals, grouped by `currency_code`, over a selected period.
- **Aging:** open Deals by days since creation and days in current stage.
- Reports MUST respect module access and organization scoping; a user who cannot `list:opportunity` MUST NOT see pipeline values. Reports MUST NOT include personal data beyond what the viewer is permitted to read on the underlying records.
- Reconciliation: pipeline value is derived live from `crm_opportunities` — there is no separate reporting table in v1, so there is nothing to reconcile against. If a reporting snapshot is added later, it MUST be specified with its refresh rule and a reconciliation check.

---

## 11. Acceptance criteria

Namespaced criteria (`DEAL-AC#`), each mapped to the global `AC#` in the
canonical spec (§11). Each maps to a test in `TEST-PLAN.md`.

| ID | Criterion | Maps to |
|---|---|---|
| DEAL-AC1 | A Deal cannot be created without a `lead_id`; its `lead_id` cannot change after creation. | AC5 (R3) |
| DEAL-AC2 | A Deal in `NEGOTIATION` without a converted Party cannot be won (`CRM_WIN_REQUIRES_CONVERTED_PARTY`); after conversion it can. | AC6 (R8) |
| DEAL-AC3 | Losing without a reason is rejected; with a reason it succeeds and records `lost_reason` and `lost_at`. A `LOST` Deal can be reopened to `NEGOTIATION`; a `WON` Deal cannot be reopened. | AC7 (R8, §3.2) |
| DEAL-AC4 | A generic `PATCH` supplying a stage is rejected with `CRM_INVALID_TRANSITION`; only the lifecycle endpoints change stage. | AC8 (R10) |
| DEAL-AC5 | Money is stored as `bigint` minor units; negative amounts are rejected; pipeline sums are grouped by currency and never mixed. | AC10 (R4, INV-CRM-6) |
| DEAL-AC6 | A user from organization A cannot read, list, update or delete organization B's Deals (all four return 404 / empty). | AC11 (R1, INV-CRM-5) |
| DEAL-AC7 | With the CRM module disabled, writes are rejected (`CRM_MODULE_DISABLED`, 403), data is retained, and re-enabling restores the exact prior state. | AC12 (R14, §3.4) |
| DEAL-AC8 | With Sales disabled, the full deal flow (create → advance → win, after Lead conversion) works end to end; no Sales document is created on win. | AC13 (INV-CRM-8, §9) |
| DEAL-AC9 | Every stage transition, win, loss and reopen writes an audit entry with actor, organization, previous and new values; audit metadata contains ids and field names only. | AC14 (R15) |

---

## 12. Implementation tasks

Phases with task ids, "done when", and gates. See `PROGRESS.md`. Task ids are
`DEAL-P#-##`; gates are `DEAL-G#`. Canonical SPEC §12 P3 (server:
Opportunities) is covered here in DEAL-P2; canonical P5 acceptance is covered
here in DEAL-P5. Lead, activity and pipeline-stage work belong to their own
splits and are NOT tasks here.

### DEAL-P0 — Decisions and verification (gate DEAL-G0)

| ID | Task | Done when |
|---|---|---|
| DEAL-P0-01 | Record D-CRM-1, D-CRM-4, D-CRM-5, D-CRM-6, D-CRM-10 as OPEN in `PROGRESS.md`; confirm the safe v1 interim for each (§14) with the product owner. | Decisions table filled, interims confirmed. |
| DEAL-P0-02 | Read the nearest `AGENTS.md` files (db, contracts, server, web) and list every convention this spec relies on; confirm or correct §6.1 (route prefix), the permission-enum mechanism, and the module-registration path (DEAL-INV-1). | A verification note in `PROGRESS.md`; §6.1 updated if the repo differs. |
| DEAL-P0-03 | Create this folder's `PROGRESS.md` and `TEST-PLAN.md` skeletons. | Files exist, DEAL-P0 tasks ticked with evidence. |

**Gate DEAL-G0:** D-CRM interims confirmed, repository conventions verified, PROGRESS/TEST-PLAN skeletons exist. No phase may start before DEAL-G0 is green.

### DEAL-P1 — Contracts and database (gate DEAL-G1)

| ID | Task | Done when |
|---|---|---|
| DEAL-P1-01 | Contracts: `OpportunityStage`, Zod schemas (`CreateOpportunitySchema`, `OpportunityDtoSchema`, `MoveStageSchema`), DTOs, error codes (§6.5), locale keys (`crm` namespace, en/ar). | `pnpm typecheck` in contracts passes; locale keys complete. |
| DEAL-P1-02 | DB migration: `crm_opportunities` + indexes + CHECKs (§5). One logical change, no hand-edited SQL. | Migration applies cleanly; `crm_pipeline_stages` is **not** created. |
| DEAL-P1-03 | Registry: add `opportunity` resource with `productModule: 'crm'` (§8); product-module registration per DEAL-P0-02. | Registry tests pass; catalog shows the deal resource only when CRM is enabled. |

**Gate DEAL-G1:** Contracts + migration + registry green; `validate:modules` (if present) passes.

### DEAL-P2 — Server: Deals and pipeline endpoint (gate DEAL-G2)

| ID | Task | Done when |
|---|---|---|
| DEAL-P2-01 | Deal service: six methods (§6.2) + lifecycle `advanceOpportunity`, `winOpportunity`, `loseOpportunity`, `reopenOpportunity` (§6.3); audit entries (DEAL-R8). | Unit tests for DEAL-R2/R3/R5/R6 pass. |
| DEAL-P2-02 | Deal routes + `GET …/crm/pipeline` (§6.4, §10). | DEAL-AC1–AC5 pass in integration tests. |
| DEAL-P2-03 | **Only if D-CRM-1 approved:** pipeline-stage resolution via `../pipeline/SPEC.md`. If not approved, record the deferral and skip. | Either stage resolution exists with tests, or the deferral is recorded. |

**Gate DEAL-G2:** DEAL-AC1–AC5, DEAL-AC6 (deal part) green; D-CRM-1 outcome recorded.

### DEAL-P3 — Web: deal list, board, detail (gate DEAL-G3)

| ID | Task | Done when |
|---|---|---|
| DEAL-P3-01 | Web: deal list, deal detail, pipeline board (§7). | Playwright e2e for the happy path passes; RTL checked. |
| DEAL-P3-02 | Web strings (en/ar), routes, nav entry, locale parity. | Parity script passes; no hard-coded strings in `features/opportunity-module`. |

**Gate DEAL-G3:** Deal list, board and detail work against the real API; forbidden user blocked server-side.

### DEAL-P4 — Reporting, disable, Sales-disabled hardening (gate DEAL-G4)

| ID | Task | Done when |
|---|---|---|
| DEAL-P4-01 | Reporting (§10) + audit-trail visibility. | DEAL-AC9 verified end to end; pipeline sums grouped by currency in tests. |
| DEAL-P4-02 | Disable/suspend behaviour (§3.4), Sales-disabled flow. | DEAL-AC7, DEAL-AC8 green. |

**Gate DEAL-G4:** DEAL-AC7–AC9 green; no deal action creates a Sales document.

### DEAL-P5 — Acceptance and verify (gate DEAL-G5)

| ID | Task | Done when |
|---|---|---|
| DEAL-P5-01 | Full verify: `typecheck`, `lint`, `test` green; `pnpm --filter @avuny/books-server test:int` green; e2e run; manual pass (create/edit/delete incl. blocking rules, search, tabs, pagination, empty state, forbidden user, Arabic/RTL). | All green with evidence in PROGRESS.md. |
| DEAL-P5-02 | Acceptance: every DEAL-AC (§11) has a passing named test; permission matrix, tenant-isolation, and concurrency suites include the deal routes; `TEST-PLAN.md` complete. | DEAL-AC1–AC9 all green. |

**Gate DEAL-G5:** DEAL-AC1–AC9 green; lint, typecheck, unit, integration and e2e tests pass. The module is ready for review — **not** for self-merge.

---

## 13. Repository checks before implementation

DEAL-P0 MUST confirm each of these against the repository as it is on `dev` — this spec does not assert them, it lists them as checks:

1. The `crm` product module is absent from `packages/contracts/src/modules/product-modules.ts` on `dev` (verified 2026-11-29 in the canonical spec: keys are `core`, `inventory`, `inventory_advanced`, `inventory_costing`, `purchasing`, `sales`, `accounting`, `assembly`). Confirm the registration path before writing any registry code.
2. The permission-enum mechanism: whether `permission_resource` / `permission_action` are pgEnums (migration needed for new resources, including `win` / `lose` actions) or plain text synced by a seed.
3. The route prefix and organization segment convention (§6.1, ⚠ verify).
4. The module-gate mechanism (`requireModule`) and how a not-yet-registered product module is handled — confirm deal routes cannot be mounted before registration.
5. The Party service surface available to deals: resolving a Party by id and `assertActiveRole` — names, signatures, and error mapping (deals never create a Party; conversion is the lead split's work).
6. The audit / activity-log mechanism: how entries are written, what metadata is allowed, and whether lifecycle transitions should use it or a CRM-owned audit table.
7. The `Result` / `fail` / `handleResult` pattern, closure-based module factories, `.js` import extensions, and the no-`any` rule in the server package.
8. The web conventions: `features/<resource>-module` layout, `@/features/party-module/options` precedent, and the i18next locale setup for a new `crm` namespace.
9. Whether a `validate:modules` task and import-boundary lint already exist in CI, and what they currently check.
10. The `MODULAR-MULTI-INDUSTRY-PLATFORM.md` spec (PR #226) is **Proposed, not merged** — re-check its status at DEAL-P0 and record any conflict with this spec.

---

## 14. Decisions to preserve

### 14.1 Open decisions — deal-specific only, all OPEN, do not implement past them

| ID | Decision | Status | Safe v1 interim (does not pre-empt the decision) |
|---|---|---|---|
| D-CRM-1 | Pipeline stages: fixed seeded stages, or per-organization configurable stages (`crm_pipeline_stages`)? | **OPEN** | Fixed seeded stages (§5.2). The table MUST NOT be created until D-CRM-1 is approved (DEAL-P2-03). Owned by `../pipeline/SPEC.md`. |
| D-CRM-4 | Deal currency: org base currency only, or any currency with no conversion in v1? | **OPEN** | Store `currency_code` per Deal, no FX conversion, sums grouped by currency (DEAL-R3). Confirm the restriction, if any, at DEAL-G0. |
| D-CRM-5 | Win handoff: manual handoff to Sales, or auto-create a Sales quote/order on win? | **OPEN** | Manual handoff only; a win creates no Sales document (§9). Auto-creation is deferred. |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? | **OPEN** | Single `owner_id` per Deal (DEAL-R4). Team assignment is out of v1. |
| D-CRM-10 | Quotations: estimate-only fields in CRM, or a separate sales-quotation module? | **OPEN** | No quotation fields in CRM. Quoting, orders, and invoices live in Sales (§9). |

Decisions that belong to other splits and are NOT decided here: D-CRM-2 (conversion linking, lead split), D-CRM-3 (follow-ups, activity split), D-CRM-7 (product-module shape, shared — see `../README.md`), D-CRM-8 (registry granularity, shared), D-CRM-9 (contact persons/tags, lead/Party), D-CRM-11 (campaigns/ticketing, out of v1).

### 14.2 Decisions already made by this spec (preserve them)

- Sales is optional; the full deal flow MUST work with Sales disabled (DEAL-INV-8).
- Disable never means delete (DEAL-INV-7, DEAL-R7).
- No parallel customers table; Party is the only customer identity (DEAL-INV-3).
- Deals never query Party tables directly; they use the Party service only (DEAL-INV-2).
- Money is `bigint` minor units + `currency_code`; no float money, no FX in v1 (DEAL-INV-6, DEAL-R3).
- Deal stage changes only through lifecycle methods, never by generic `PATCH` (DEAL-R6).
- `crm` is a proposed product module, not yet in the on-dev catalog; registration is P0 work (DEAL-INV-1).
- The Modular Multi-Industry Platform spec v0.2 (PR #226) is treated as **Proposed, not merged**; this spec does not depend on its merge.

---

*End of Deals (Opportunities) specification — v0.1 (Proposed), Avuny-Bot-005, 2026-11-29. Local draft only; no GitHub branch, file, or PR was created.*
