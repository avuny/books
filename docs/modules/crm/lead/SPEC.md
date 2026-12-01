# Lead — Implementation Specification (CRM split)

| | |
|---|---|
| Version | 0.1 · 2026-11-29 |
| Status | Proposed (draft — local only, no GitHub branch, file, or PR) |
| Owner | Avuny-Bot-005 |
| Split of | [`../crm/SPEC.md`](../../books-bot-005/crm/SPEC.md) — canonical CRM SPEC v0.1 (526 lines) |
| Companion | `PROGRESS.md`, `IMPLEMENTATION-PLAN.md`, `TEST-PLAN.md` (this directory) |
| Shared CRM rules | [`../README.md`](../README.md) — Party master, Sales optional, money, audit, disable |

> **Scope: Leads only.** This file is the lead slice of the canonical CRM spec.
> It adapts MODULE-SPEC §§0–14 to Leads and nothing else. Opportunities live in
> the companion split (`../deal/`), Activities/follow-ups in `../activity/`.
> Where this file and the canonical SPEC disagree, the canonical SPEC wins;
> record the deviation in `PROGRESS.md` and do not work around it.
>
> **Shared rules are referenced, not restated.** Party as the single customer
> master, Sales as optional, money handling, the shared audit mechanism, and
> module disable/suspend behaviour are defined once in `../README.md` (and in
> canonical SPEC §§2.2, 3.4, 9). This file states only what Leads add to them.
> Do not copy their wording here in a form that could drift or conflict.

## 0. Reading order for agents

Every applicable `AGENTS.md` (`packages/db`, `packages/contracts`, `apps/server`
modules, `apps/web`) → `../README.md` → this file (§§0–2, then the section for
the current phase, then §12) → `PROGRESS.md`.

**Precedence.** (1) The nearest `AGENTS.md`; (2) the canonical CRM SPEC
(`../crm/SPEC.md`); (3) `../README.md`; (4) this split spec; (5) the closest
existing module (`party`, then `sales-order`). Where this spec leaves a
project-specific detail open, copy the repository. Any conflict: **stop and
ask**; do not work around it.

**Notation.** MUST / SHOULD / MAY are normative. `⚠ verify` marks an
assumption about the repository that Phase 0 must confirm. IDs in this file are
namespaced: rules `LEAD-R#` (each maps to a global `R#`, §4), acceptance
criteria `LEAD-AC#` (each maps to a global `AC#`, §11), tasks `LP#-##`
(`IMPLEMENTATION-PLAN.md`), gates `LG#`. Global ids (`R#`, `AC#`, `D-CRM-#`)
always mean the canonical SPEC's numbering. Error codes are `UPPER_SNAKE`
(§6.5); the canonical codes are `CRM_LEAD_*` — "LEAD_NOT_FOUND" in task
wording is shorthand for `CRM_LEAD_NOT_FOUND`.

**Rules for the implementing agent**

1. Work in phase order (§12). Do not start a phase until the previous gate is green.
2. After every task update `PROGRESS.md`: tick the box, record evidence (command + result), set *Next action*.
3. Never: hand-edit generated SQL or a committed migration; edit `routeTree.gen.ts`; use `any`; import `zod` (use `@avuny/zod`); deep-import across packages or features; query Party tables from another module; delete, skip or weaken a test to make it pass.
4. Stay in scope (§1.2). Do not refactor unrelated modules, and do not build Opportunity, Activity, campaign, or deal behaviour in this split.
5. Record every decision, deviation and blocker in `PROGRESS.md`.
6. This spec is **Proposed**. Nothing in it is approved until the P0 gate (§12) records the decision.

---

## 1. Goals and non-goals

### 1.1 Goals

1. Capture prospects as Leads — a CRM-owned contact snapshot plus source, owner and status — without creating any customer identity (LEAD-R2).
2. Qualify Leads against an explicit, server-enforced bar (LEAD-R4) and convert only qualified Leads, exactly once, into exactly one Party with a `CUSTOMER` role (LEAD-R5).
3. Make every Lead status change auditable with actor, organization, previous and new values (LEAD-R10).
4. Keep Leads usable with Sales disabled and preserved when CRM is disabled (see `../README.md`).

### 1.2 Non-goals (v1)

- Quoting, sales orders, invoices, receipts, credit notes, or any accounting posting. CRM has **no** accounting or inventory effects — see `../README.md` / canonical SPEC §9.
- Stock reservation, delivery, or warehouse behaviour.
- Opportunities, pipeline stages, pipeline board, win/lose — see `../deal/`.
- Activities and follow-ups (including the `CONTACTED` trigger via outreach) — see `../activity/`; this file defines only the Lead side of that trigger (§3).
- Marketing automation, email campaigns, sequences, or bulk mail.
- Automatic lead matching, linking or merging against existing Parties (Party SPEC §2.2: no automatic matching; D-CRM-2, §14).
- Contact persons, tags, and segmentation (D-CRM-9, §14 — deferred to Party).
- Team assignment, round-robin, or territory routing (D-CRM-6, §14).
- Per-organization custom pipeline stages (D-CRM-1 — not a Lead concern; see `../deal/`).

### 1.3 Relationship to the canonical CRM spec and the platform spec

The canonical CRM SPEC v0.1 (`../crm/SPEC.md`) is the source of truth; this
file is its Lead slice. The Avuny Modular Multi-Industry Platform spec v0.2
(PR #226, **Proposed, not merged**) lists `crm` as a general business module;
whether `crm` is a standalone product module (D-CRM-7) and the registry
granularity (D-CRM-8) are product/registry context only — see `../README.md`,
do not redefine them here. If PR #226 changes before merge, P0 MUST re-check
this split against it and record any conflict in `PROGRESS.md`.

---

## 2. Domain model and boundaries

### 2.1 Entities (Lead only)

| Entity | Owns | Description |
|---|---|---|
| **Lead** | CRM | A prospect that is not yet a customer. CRM-owned contact snapshot (name, company, email, phone) plus source, owner and status. A Lead is **not** a Party. |

### 2.2 What Lead code owns and must not touch

Lead code **owns**: `crm_leads` — its rows, invariants, status transitions and audit entries.

Lead code **must not**:

- **Query Party tables directly.** All Party reads and writes go through the Party service. Never `SELECT` from `parties` / `party_roles` / `party_emails` / `party_phones` / `party_addresses` in Lead code. Party is the single customer master — see `../README.md`.
- **Create a parallel customers table.** There is exactly one customer identity: a Party with an active `CUSTOMER` role. (LEAD-R8.)
- **Write to Sales, Inventory, Purchasing or Accounting tables**, or call their private services/repositories. Cross-module contact is through public service interfaces and declared integrations only. Sales is optional — see `../README.md`.
- **Post journals, move stock, create invoices, or change an organization's entitlement or module state.** Lead code is a consumer of the module gate, not its owner.

### 2.3 Relationships

- One Lead → zero or more Opportunities. (Opportunities are defined in `../deal/`; Lead code MUST NOT create or own them. Conversion sets their `party_id` — §3.3 — through the Opportunity service, never by direct table writes.)
- One Lead → zero or more Activities. (Defined in `../activity/`; an outreach Activity is one trigger for `CONTACTED`, §3.1.)
- A converted Lead → one Party (`converted_party_id`, soft reference, no DB foreign key into Party tables — see §5.1). The Party is created by the Party service at conversion; CRM stores only the returned Party id.
- A Lead → one owner (`owner_id`, a user in the organization). Single-owner in v1 (LEAD-R3, D-CRM-6).

### 2.4 Invariants (Lead part)

| ID | Invariant |
|---|---|
| INV-LEAD-1 | The `crm` product module is **not** in the on-dev catalog (canonical SPEC INV-CRM-1). Registration is P0/P1 work shared across splits — see `../README.md`. No Lead route, permission or UI may ship before it. |
| INV-LEAD-2 | Lead code never queries Party tables directly; it uses the Party service only. |
| INV-LEAD-3 | No parallel customers table. The Party with an active `CUSTOMER` role is the only customer identity. |
| INV-LEAD-4 | Lead code has no accounting or inventory effects (see `../README.md`). |
| INV-LEAD-5 | Every Lead row carries a non-null `organization_id`, and every query is scoped by it. Cross-organization references are impossible by construction. |
| INV-LEAD-6 | Disabling the CRM module never deletes Lead data (LEAD-R9; see `../README.md`). |
| INV-LEAD-7 | Sales is **optional**. Every Lead workflow MUST work with Sales disabled; conversion MUST NOT require Sales. |

---

## 3. Lifecycle and status model

### 3.1 Lead status

| Status | Meaning |
|---|---|
| `NEW` | Captured, not yet contacted. Initial status on create. |
| `CONTACTED` | At least one outreach activity recorded, or manually marked contacted. |
| `QUALIFIED` | Meets the qualification bar (LEAD-R4); eligible for conversion. |
| `DISQUALIFIED` | Rejected, with a reason (LEAD-R6). Terminal unless reopened. |
| `CONVERTED` | Converted to a Party with a `CUSTOMER` role (LEAD-R5). Terminal. |

**Allowed transitions**

```text
NEW -> CONTACTED -> QUALIFIED -> CONVERTED
NEW / CONTACTED / QUALIFIED -> DISQUALIFIED
DISQUALIFIED -> NEW            (reopen, §6.3)
```

Any other transition MUST be rejected with `CRM_INVALID_TRANSITION` (409).
`CONVERTED` is terminal: no transition out. Status changes are made only
through the lifecycle methods in §6.3, never by a generic `PATCH` of a status
field (LEAD-R7).

**How `NEW → CONTACTED` happens.** Either an outreach Activity is recorded
against the Lead (defined in `../activity/` — the Activity service notifies the
Lead service; Lead code does not own Activities), or an authorized user
manually marks the Lead contacted. The canonical SPEC defines no dedicated
`markContacted` endpoint; P0 MUST confirm whether one is needed or whether
the Activity trigger plus a status move inside `qualifyLead`'s guard path is
sufficient, and record the outcome in `PROGRESS.md`. Do not invent a second
lifecycle endpoint without that confirmation.

### 3.2 Reopen

`DISQUALIFIED → NEW` clears `disqualified_reason`. A reopened Lead must
re-qualify from scratch (`NEW → CONTACTED → QUALIFIED`).

### 3.3 Conversion (Lead → Party)

1. The Lead MUST be `QUALIFIED` (LEAD-R5). Otherwise `CRM_CONVERSION_REQUIRES_QUALIFIED` (409).
2. The service calls the Party service to create a Party from the Lead snapshot and assign the `CUSTOMER` role. It MUST NOT create Party rows directly and MUST NOT attempt automatic matching against existing Parties (D-CRM-2, §14: always create a new Party; no matching, no linking UI in v1).
3. On success the Lead becomes `CONVERTED`, `converted_party_id` is set, and every open Opportunity of that Lead gets its `party_id` set to the new Party (via the Opportunity service — Lead code never writes Opportunity tables directly).
4. Conversion is idempotent only in the sense that a second call MUST fail with `CRM_LEAD_ALREADY_CONVERTED` (409) — it MUST NOT create a second Party.
5. If the Party service call fails, the whole conversion MUST roll back: the Lead stays `QUALIFIED` and no Party is left behind by CRM. (Neon / proxy rollback caveat: see `TEST-PLAN.md` — until an interactive-transaction driver lands, assert the observable equivalent, never a rollback that cannot be observed.)

### 3.4 Module disable / suspension (Lead part)

Shared behaviour is defined in `../README.md` (canonical SPEC §3.4, LEAD-R9):
disabling `crm` preserves all Lead data, settings and audit records; while
disabled, Lead routes and UI are unavailable and writes MUST be rejected
(`MODULE_NOT_ENABLED` / `CRM_MODULE_DISABLED`, 403); re-enabling restores the
exact prior state, including stored role permissions for `lead`, without
rewriting role assignments. Lead code MUST NOT invent its own disabled-module
read policy.

---

## 4. Business rules

Numbered `LEAD-R1..LEAD-R10`, each mapped to a global rule. Tests reference
the `LEAD-R#` ids; the global `R#` is shown for traceability. MUST / SHOULD /
MAY are normative.

| ID | Rule | Maps to |
|---|---|---|
| **LEAD-R1 — Tenant isolation.** Every Lead read and write MUST be scoped by `organization_id`. A request MUST NOT read, list, update or delete a Lead belonging to another organization. Service methods MUST receive the organization from the authenticated session, never from a client-supplied tenant id alone. | R1 |
| **LEAD-R2 — Lead creation creates no Party.** Creating a Lead MUST NOT create a Party, assign a role, or touch Party tables. A Lead's contact snapshot is CRM-owned pre-conversion data only. | R2 |
| **LEAD-R3 — Owner is a single user.** Every Lead MUST have exactly one `owner_id` (a user of the organization) at creation; it MAY be changed by an authorized user. Team assignment is out of v1 (D-CRM-6, §14). | R5 |
| **LEAD-R4 — Qualification bar.** A Lead MAY move to `QUALIFIED` only when it has a contact name and at least one contact channel (email or phone). The service MUST enforce this; the UI MUST NOT be the only check. | R6 |
| **LEAD-R5 — Conversion requires qualification.** Only a `QUALIFIED` Lead MAY be converted (§3.3). Conversion MUST go through the Party service and MUST set `converted_party_id` (and the Opportunities' `party_id`, via the Opportunity service) in the same transaction as the status change. | R7 |
| **LEAD-R6 — Disqualify needs a reason.** Disqualifying a Lead REQUIRES a non-empty `disqualified_reason`. The reason MUST be stored and shown in the Lead detail. | R9 |
| **LEAD-R7 — No silent status writes.** Lead status MUST change only through the lifecycle methods in §6.3. A generic update MUST NOT accept a status field; if one is supplied it MUST be rejected with `CRM_INVALID_TRANSITION`. | R10 (lead part) |
| **LEAD-R8 — No duplicate customer identity.** Lead code MUST NOT create, maintain or sync a customer table, customer profile, or customer contact collection. After conversion, the Party is the source of truth for customer contact details; the Lead snapshot is retained as a historical record and MUST NOT be synced back to the Party. | R13 |
| **LEAD-R9 — Disable never deletes.** Disabling or suspending the CRM module MUST NOT delete, archive-away, or purge any Lead row, setting, or audit record. (Shared wording in `../README.md`.) | R14 |
| **LEAD-R10 — Every transition is audited.** Every Lead status change, conversion, and reopen MUST write an audit entry with actor, organization, record id, previous value, new value and timestamp, in the same transaction as the state change. Audit metadata MUST contain ids and field names only — no personal data (names, emails, phones) in log metadata. (Shared audit mechanism in `../README.md`.) | R15 (lead part) |

Rules that are **not** Lead rules (defined in the companion splits / shared README, not here): one Lead per Opportunity (R3, `../deal/`), money as minor units (R4 — Leads carry no money), win/lose rules (R8, `../deal/`), exactly one activity parent (R11) and follow-ups not driving status (R12) (`../activity/`).

---

## 5. Database design

Columns are indicative. Follow the existing domain-folder schema layout, Drizzle conventions, and one relations file per domain. Reuse existing tables where possible; do not create duplicates just to match this document. `organization_id` is non-null on every row.

### 5.1 Table

| Table | Purpose and key fields |
|---|---|
| `crm_leads` | `id` uuid PK, `organization_id` uuid NOT NULL, `owner_id` uuid NOT NULL, `company_name` text, `contact_name` text NOT NULL, `email` text, `phone` text, `source` text (see §5.2), `status` text NOT NULL (`NEW` default), `disqualified_reason` text, `converted_party_id` uuid (soft reference, **no DB FK** into Party tables), `created_at`, `updated_at`, `deleted_at` (soft delete, see §5.3). Unique: none beyond PK. Indexes: `(organization_id, status)`, `(organization_id, owner_id)`, `(organization_id, created_at)`. |

**Why a soft reference to Party.** Party tables are owned by the Party module. A DB foreign key from CRM into `parties` would couple the modules at the schema level and let CRM reads bypass the Party service. CRM therefore stores the Party id as a plain `uuid`, resolves it only through the Party service, and treats a missing Party as `CRM_PARTY_ROLE_NOT_ACTIVE` / `CRM_PARTY_NOT_FOUND` at the service layer — never as a DB constraint failure.

### 5.2 Enumerations and constants

- `LeadStatus`: `NEW`, `CONTACTED`, `QUALIFIED`, `DISQUALIFIED`, `CONVERTED`.
- `LeadSource` (v1, fixed list in contracts — extend only by a contracts change, not by free text): `WEBSITE`, `REFERRAL`, `WALK_IN`, `PHONE`, `SOCIAL`, `EVENT`, `OTHER`.
- All enum-like values live in `@avuny/contracts` as constants; the DB stores `text` + named `ck_*` CHECK constraints built from those constants (Party SPEC pattern). Do not use `varchar(n)` literals that duplicate limits.

### 5.3 Soft delete and retention

- `deleted_at` on `crm_leads`. Lists MUST exclude `deleted_at IS NOT NULL` rows. `get` on a soft-deleted row MUST return 404 (`CRM_LEAD_NOT_FOUND`).
- Nothing in v1 hard-deletes a Lead row. Disabling the module MUST NOT set `deleted_at` on any row (LEAD-R9).
- `delete:lead` (soft-delete only) MUST be rejected when the Lead has Opportunities — use Disqualify instead (canonical SPEC §8; Opportunities are defined in `../deal/`).

### 5.4 Migrations

- One logical change per migration; never hand-edit generated SQL or a committed migration (AGENTS.md). The P1 migration creates `crm_leads` and its indexes/checks; it MUST NOT create `crm_opportunities`, `crm_activities`, or `crm_pipeline_stages`.

---

## 6. Contracts and API

### 6.1 Route prefix — ⚠ verify

Endpoints live under `/organizations/{orgId}/crm/leads…` (per the canonical SPEC §6.1). **⚠ verify in P0:** confirm against `apps/server` AGENTS.md and the closest existing module whether the organization segment is `{orgId}` in the path or resolved from the session, and whether CRM routes are mounted under a different prefix. If the repository convention differs, follow the repository, record the deviation in `PROGRESS.md`, and update this section — do not invent a second routing convention.

All endpoints are permission-checked and module-gated (`requireModule('crm')` — once registered, INV-LEAD-1). The module gate runs before the permission check. Error responses use the repository's `Result` / `fail` / `handleResult` conventions.

### 6.2 Service methods

The Lead service MUST expose the **six core methods** — the three Lead methods of the canonical six mandatory methods (canonical SPEC §6.2; the other three are Opportunity methods in `../deal/`), plus the standard resource methods:

- `createLead(input)` → `LeadDto`. Validates LEAD-R2, LEAD-R3; initial status `NEW`.
- `getLead(id)` → `LeadDto` (404 if soft-deleted or other-org).
- `listLeads(query)` → offset-paginated list; filters: `status`, `owner_id`, `source`, search on name/company/email.
- `updateLead(id, patch)` → `LeadDto`. MUST NOT accept a status field (LEAD-R7).
- `deleteLead(id)` → soft-delete only; rejected when the Lead has Opportunities (see §5.3).
- `listLeadOptions(query)` → cursor-paginated `{ id, name }` options for reusable selectors.

And the **lifecycle methods** in §6.3. All service methods MUST be closure-based module factories (no service classes), organization-scoped, and MUST enforce the target module's active state at the application-service boundary — route middleware alone is insufficient.

### 6.3 Lifecycle methods

| Method | From → To | Guards |
|---|---|---|
| `qualifyLead(id)` | `CONTACTED` → `QUALIFIED` | LEAD-R4 (name + a contact channel). |
| `disqualifyLead(id, reason)` | `NEW` / `CONTACTED` / `QUALIFIED` → `DISQUALIFIED` | LEAD-R6 (reason required). |
| `convertLead(id)` | `QUALIFIED` → `CONVERTED` | §3.3, LEAD-R5. Creates the Party via the Party service. |
| `reopenLead(id)` | `DISQUALIFIED` → `NEW` | Clears `disqualified_reason`. |

Every lifecycle method MUST write an audit entry (LEAD-R10) in the same transaction as the state change. (`CONTACTED` is reached as described in §3.1; there is no separate lifecycle method for it in the canonical SPEC.)

### 6.4 Endpoints

| Endpoint | Purpose | Permission |
|---|---|---|
| `GET /organizations/{orgId}/crm/leads` | Offset-paginated lead list. | `list:lead` |
| `GET /organizations/{orgId}/crm/leads/options` | Cursor-paginated `{ id, name }` options. | `list:lead` |
| `POST /organizations/{orgId}/crm/leads` | Create a lead. | `create:lead` |
| `GET /organizations/{orgId}/crm/leads/{id}` | Get one lead (with its opportunities summary). | `read:lead` |
| `PATCH /organizations/{orgId}/crm/leads/{id}` | Update a lead (no status field, LEAD-R7). | `update:lead` |
| `DELETE /organizations/{orgId}/crm/leads/{id}` | Soft-delete a lead; rejected when it has Opportunities (§5.3). | `delete:lead` |
| `POST /organizations/{orgId}/crm/leads/{id}/qualify` | `qualifyLead`. | `qualify:lead` |
| `POST /organizations/{orgId}/crm/leads/{id}/disqualify` | `disqualifyLead` (body: `reason`). | `update:lead` |
| `POST /organizations/{orgId}/crm/leads/{id}/convert` | `convertLead`. | `convert:lead` |
| `POST /organizations/{orgId}/crm/leads/{id}/reopen` | `reopenLead`. | `update:lead` |

> ⚠ **Deviation note (confirm at P0).** The canonical SPEC §6.4 maps all four lifecycle endpoints to `update:lead`. This split proposes the finer-grained `qualify:lead` (qualify) and `convert:lead` (convert) permissions. P0 MUST confirm this against the permission-registry mechanism (canonical SPEC §13 item 2) and the role-grant proposal in §8; if the registry cannot carry them, fall back to `update:lead` for all lifecycle endpoints and record the decision in `PROGRESS.md`. Do not implement both.

Each server resource module follows the repository convention of an offset-paginated list endpoint and a cursor-paginated options endpoint, both permission-checked. `POST`/`PATCH` bodies are validated by `@avuny/contracts` Zod schemas; validation failures are 422 with the repository's error shape. The `DELETE` route above is the canonical SPEC §8 soft-delete behaviour expressed as a route; the canonical §6.4 endpoint table lists no `DELETE` route — P0 MUST confirm the route convention for soft-deletes (route vs. lifecycle-style endpoint) before implementing it.

### 6.5 Error codes

Canonical codes (canonical SPEC §6.5). Lead-scoped shorthand in parentheses.

| Code | When | HTTP |
|---|---|---|
| `CRM_LEAD_NOT_FOUND` (`LEAD_NOT_FOUND`) | Lead missing, soft-deleted, or other-org. | 404 |
| `CRM_INVALID_TRANSITION` | Status transition not allowed, or a status field supplied to a generic update (LEAD-R7). | 409 |
| `CRM_LEAD_ALREADY_CONVERTED` | `convertLead` on a `CONVERTED` lead. | 409 |
| `CRM_CONVERSION_REQUIRES_QUALIFIED` | `convertLead` on a non-`QUALIFIED` lead. | 409 |
| `CRM_PARTY_ROLE_NOT_ACTIVE` | The linked Party does not have an active `CUSTOMER` role (via the Party service). | 422 |
| `CRM_PARTY_NOT_FOUND` | The linked Party cannot be resolved via the Party service. | 404 |
| `CRM_DISQUALIFY_REASON_REQUIRED` | `disqualifyLead` without a reason. | 422 |
| `CRM_MODULE_DISABLED` | Lead write while the module is disabled/suspended for the organization. | 403 |
| `MODULE_NOT_ENABLED` | Platform module-gate rejection (shared platform code). | 403 |

Do not leak another tenant's data in any error message. Do not expose Party internals in Lead errors.

---

## 7. UI

- Feature folder: `features/lead-module` (flat convention `features/<resource>-module`, with forms, list, details and `index` exports). Routes: `/crm/leads`, `/crm/leads/{id}`. (Opportunity/pipeline/follow-up routes live in the companion splits.)
- **Leads list:** search, status filter, owner filter, source filter; columns name, company, source, status, owner, created. Empty state: "No leads yet — add your first lead." Error state: the repository's standard error copy.
- **Lead detail:** contact snapshot, status timeline (audit), linked opportunities (summary only — detail lives in `../deal/`), activity feed (rendered by `../activity/`), actions Qualify / Disqualify (reason dialog) / Convert / Reopen — shown only when the transition is allowed for the current status.
- **Convert flow:** a confirmation dialog showing the Party that will be created (name, email, phone from the Lead snapshot) and that conversion cannot be undone. On success, navigate to the new Party (Customer) view. The dialog reuses the Party picker/display component to render that preview — it MUST NOT offer selecting an existing Party to link to (D-CRM-2: no linking UI in v1). If Sales is disabled, the dialog hides all invoicing copy and shows the degraded notice (see LEAD-AC7).
- Copy keys live in the `crm` namespace of `@avuny/contracts` locales, English and Arabic parity, correct RTL behaviour. Emails, phones and URLs render `dir="ltr"` / `<bdi>` with `text-start` (Party SPEC pattern).
- Use the existing `@workspace/ui` conventions (shadcn on Base UI; use `render`, not `asChild`), semantic theme tokens, and dark-mode support. Sidebar entries and route registration derive from the filtered catalog (active modules only); the Lead entries MUST NOT render when the module is disabled.
- The UI is a usability layer only. Every server operation remains protected (§6.1).

---

## 8. Permissions

**Proposed** registry entries (to be added in P0/P1; they do not exist on `dev` yet — INV-LEAD-1). Resource `lead`, `productModule: 'crm'` (registry granularity D-CRM-8 is shared context — see `../README.md`).

| Resource | Actions | Meaning |
|---|---|---|
| `lead` | `list:lead`, `create:lead`, `read:lead`, `update:lead`, `delete:lead` | `delete:lead` is soft-delete only, and MUST be rejected when the Lead has Opportunities (use Disqualify instead). |
| `lead` | `qualify:lead`, `convert:lead` | Lifecycle permissions proposed by this split for `qualifyLead` and `convertLead` (§6.4 deviation note — confirm at P0; fall back to `update:lead` if the registry cannot carry them). |

- Permission definitions are generated from the active resource catalog. The role editor displays only permissions for active modules; permissions already assigned for a disabled module remain stored but inert, and re-enabling restores them without rewriting role assignments.
- **Proposed default grants for built-in roles** (P0 must confirm against how built-in roles hold the closest business resource, e.g. `item` — Party SPEC A11 pattern): Admin / Owner get all Lead actions; Sales / Manager get all except `delete:lead`; Viewer / read-only roles get `list:lead` and `read:lead` only. These grants are a proposal, not a claim about existing roles.
- The module gate runs before the permission check. Portal users are out of scope for CRM v1 — no portal Lead screens, no own-record Lead permissions — unless a later decision adds them.
- The options endpoint (`…/leads/options`) requires `list:lead` (Party SPEC A7 pattern).
- Accounting/inventory permissions: **none**. Lead code has no accounting or inventory effects — see `../README.md`.

---

## 9. Accounting and inventory effects

**None.** See `../README.md` (canonical SPEC §9). Converting, qualifying, disqualifying, or reopening a Lead MUST NOT post a journal, create an invoice, reserve or move stock, or create any Sales document. The win handoff is not a Lead concern (see `../deal/`).

---

## 10. Reporting and reconciliation

- **Lead conversion rate:** `CONVERTED / (CONVERTED + DISQUALIFIED)` over a selected period, by source. This is the Lead report owned by this split.
- Other CRM reports (pipeline value by stage, win rate, follow-up queue, aging) are owned by the companion splits / shared reporting — see `../README.md`; Leads contribute only the conversion-rate input above.
- Reports MUST respect module access and organization scoping; a user who cannot `list:lead` MUST NOT see lead conversion values. Reports MUST NOT include personal data beyond what the viewer is permitted to read on the underlying records.
- Reconciliation: the conversion rate is derived live from `crm_leads` — there is no separate reporting table in v1, so there is nothing to reconcile against. Conversion reconciliation itself (exactly one Party, `converted_party_id` set, Opportunities' `party_id` set) is specified in §3.3 and tested in `TEST-PLAN.md`.

---

## 11. Acceptance criteria

Numbered `LEAD-AC1..LEAD-AC8`, each mapped to a global criterion. Each maps to a test in `TEST-PLAN.md`.

| ID | Criterion | Maps to |
|---|---|---|
| LEAD-AC1 | A user with `create:lead` can create a Lead; no Party is created (verified by querying Party via its service — zero new Parties). | AC1 (R2, R5) |
| LEAD-AC2 | A Lead cannot be qualified without a contact name and an email or phone; the service rejects it (not only the UI). | AC2 (R6) |
| LEAD-AC3 | Disqualifying without a reason is rejected with `CRM_DISQUALIFY_REASON_REQUIRED`; with a reason it succeeds and the reason is visible. | AC3 (R9) |
| LEAD-AC4 | Converting a non-`QUALIFIED` Lead is rejected; converting a `QUALIFIED` Lead creates exactly one Party with an active `CUSTOMER` role, sets `converted_party_id`, sets the Opportunities' `party_id`, and moves the Lead to `CONVERTED`. A second convert fails with `CRM_LEAD_ALREADY_CONVERTED` and creates no second Party. | AC4 (R7, §3.3) |
| LEAD-AC5 | A user from organization A cannot read, list, update or delete organization B's Leads (all return 404 / empty). | AC11 (R1) |
| LEAD-AC6 | With the CRM module disabled, Lead writes are rejected (`CRM_MODULE_DISABLED`, 403), data is retained, and re-enabling restores the exact prior state. | AC12 (R14, §3.4) |
| LEAD-AC7 | With Sales disabled, the Lead flow (create → qualify → convert) works end to end; no Sales document is created. (The full flow through win is the global AC13; the win part is owned by `../deal/`.) | AC13 (INV-CRM-8, §9) |
| LEAD-AC8 | Every Lead status transition, conversion, and reopen writes an audit entry with actor, organization, previous and new values; audit metadata contains ids and field names only. | AC14 (R15) |

**Cross-reference table (global → lead)**

| Global AC | Lead AC | Global rule(s) | Lead rule(s) |
|---|---|---|---|
| AC1 | LEAD-AC1 | R2, R5 | LEAD-R2, LEAD-R3 |
| AC2 | LEAD-AC2 | R6 | LEAD-R4 |
| AC3 | LEAD-AC3 | R9 | LEAD-R6 |
| AC4 | LEAD-AC4 | R7 | LEAD-R5 |
| AC11 | LEAD-AC5 | R1 | LEAD-R1 |
| AC12 | LEAD-AC6 | R14 | LEAD-R9 |
| AC13 | LEAD-AC7 | INV-CRM-8 | — (shared; see `../README.md`) |
| AC14 | LEAD-AC8 | R15 | LEAD-R10 |

Note: global AC8 (generic `PATCH` supplying a status/stage is rejected, R10) has no separate LEAD-AC — its Lead part is LEAD-R7 and is tested via the LEAD-R rows in `TEST-PLAN.md`. Global AC5–AC7, AC9, AC10 belong to the companion splits.

---

## 12. Implementation tasks

Phases with task ids, "done when", and gates. See `IMPLEMENTATION-PLAN.md` (lead subset only) and `PROGRESS.md`. Task ids are `LP#-##`; gates are `LG#`.

### P0 — Decisions and verification (gate LG0)

| ID | Task | Done when |
|---|---|---|
| LP0-01 | Record D-CRM-2, D-CRM-6, D-CRM-9 as OPEN in `PROGRESS.md`; confirm the safe v1 interim for each (§14) with the product owner. | Decisions table filled, interims confirmed. |
| LP0-02 | Read the nearest `AGENTS.md` files (db, contracts, server, web) and list every convention this spec relies on; confirm or correct §6.1 (route prefix), the permission-enum mechanism (Party A2 pattern), and the module-registration path (INV-LEAD-1). | A verification note in `PROGRESS.md`; §6.1 updated if the repo differs. |
| LP0-03 | Confirm the §6.4 open points: `qualify:lead` / `convert:lead` vs `update:lead`, the `DELETE` soft-delete route convention, and whether a `markContacted` endpoint is needed (§3.1). | Decisions recorded in `PROGRESS.md`; §6.3/§6.4 updated accordingly. |
| LP0-04 | Create this split's `PROGRESS.md` and `TEST-PLAN.md` skeletons. | Files exist, P0 tasks ticked with evidence. |

**Gate LG0:** Lead interims confirmed, repository conventions verified, §6.4 open points decided, PROGRESS/TEST-PLAN skeletons exist. No phase may start before LG0 is green.

### P1 — Contracts and database (gate LG1)

| ID | Task | Done when |
|---|---|---|
| LP1-01 | Contracts: `LeadStatus`, `LeadSource`, Zod schemas, DTOs, error codes (§6.5), locale keys (`crm` namespace, en/ar) — Lead part only. | `pnpm typecheck` in contracts passes; locale keys complete. |
| LP1-02 | DB migration: `crm_leads` + indexes + CHECKs (§5). One logical change, no hand-edited SQL. | Migration applies cleanly; no other CRM table is created. |
| LP1-03 | Registry: add the `lead` resource with `productModule: 'crm'` (§8); product-module registration per LP0-02 (shared with the other splits — see `../README.md`). | Registry tests pass; catalog shows Lead only when enabled. |

**Gate LG1:** Contracts + migration + registry green; `validate:modules` (if present) passes.

### P2 — Server: Leads (gate LG2)

| ID | Task | Done when |
|---|---|---|
| LP2-01 | Lead service: `createLead`, `getLead`, `listLeads`, `listLeadOptions`, `updateLead`, `deleteLead` (§6.2); pure rules module for LEAD-R4/LEAD-R6/LEAD-R7. | Unit tests for LEAD-R2/R3/R4/R7 pass. |
| LP2-02 | Lead lifecycle: `qualifyLead`, `disqualifyLead`, `convertLead` (via Party service), `reopenLead`; audit entries (LEAD-R10). | LEAD-AC1–LEAD-AC4 pass in integration tests. |
| LP2-03 | Lead routes + module gate + permissions (§6.4). | Route integration tests pass; other-org access returns 404 (LEAD-AC5). |

**Gate LG2:** LEAD-AC1–LEAD-AC4, LEAD-R7 (lead part of global AC8), LEAD-AC5 (lead part) green.

### P3 — Web: Leads (gate LG3)

| ID | Task | Done when |
|---|---|---|
| LP3-01 | Web: Leads list/detail, create/edit forms, disqualify reason dialog, reopen (§7). | Vitest passes; list → details → back works; forbidden user sees hidden buttons and server 403. |
| LP3-02 | Web: convert dialog (§7) reusing the Party picker/display component for the preview only; Sales-disabled state hides invoicing copy. | E2E convert flow passes; no linking UI exists. |
| LP3-03 | UI strings + routes + verify: `crm` namespace en/ar, route tree regenerates, nav entry, Arabic/RTL check. | Parity script passes; no hard-coded strings. |

**Gate LG3:** Lead web flows work end to end against the real API; RTL checked.

### P4 — Reporting, disable, Sales-disabled (gate LG4)

| ID | Task | Done when |
|---|---|---|
| LP4-01 | Reporting: lead conversion rate (§10) by source and period, org-scoped and permission-gated. | Report matches live `crm_leads` counts in tests. |
| LP4-02 | Disable/suspend behaviour (§3.4) and Sales-disabled flow (LEAD-AC7): writes rejected while disabled, data retained, re-enable restores state; full Lead flow works with Sales disabled. | LEAD-AC6, LEAD-AC7 green. |

**Gate LG4:** LEAD-AC6, LEAD-AC7 green; audit-trail visibility verified (LEAD-AC8 end to end).

### P5 — Hardening and acceptance (gate LG5)

| ID | Task | Done when |
|---|---|---|
| LP5-01 | Full verify: `typecheck`, `lint`, unit, integration and e2e tests pass; manual pass (create/edit/delete incl. blocking rules, search, tabs, pagination, empty state, forbidden user, Arabic/RTL). | All green with evidence in `PROGRESS.md`. |
| LP5-02 | Acceptance: every LEAD-AC has a passing named test; permission matrix, tenant-isolation, and concurrency suites include the Lead routes; `TEST-PLAN.md` complete. | LEAD-AC1–LEAD-AC8 green. |

**Gate LG5:** LEAD-AC1–LEAD-AC8 green; lint, typecheck, unit, integration and e2e tests pass. The Lead slice is ready for review — **not** for self-merge.

---

## 13. Repository checks before implementation

P0 MUST confirm each of these against the repository as it is on `dev` — this spec does not assert them, it lists them as checks:

1. The `crm` product module is absent from `packages/contracts/src/modules/product-modules.ts` on `dev` (verified 2026-11-29 in the canonical SPEC: keys are `core`, `inventory`, `inventory_advanced`, `inventory_costing`, `purchasing`, `sales`, `accounting`, `assembly`). Confirm the registration path before writing any registry code (shared with the other splits — see `../README.md`).
2. The permission-enum mechanism: whether `permission_resource` / `permission_action` are pgEnums (migration needed for new resources) or plain text synced by a seed (Party SPEC A2) — and whether the proposed `qualify:lead` / `convert:lead` actions can be carried (§6.4).
3. The route prefix and organization segment convention (§6.1, ⚠ verify).
4. The module-gate mechanism (`requireModule`) and how a not-yet-registered product module is handled — confirm Lead routes cannot be mounted before registration.
5. The Party service surface available to Lead conversion: party creation, role assignment, and `assertActiveRole` — names, signatures, and error mapping.
6. The audit / activity-log mechanism: how entries are written, what metadata is allowed, and whether Lead lifecycle transitions should use it or a CRM-owned audit table (shared — see `../README.md`).
7. The `Result` / `fail` / `handleResult` pattern, closure-based module factories, `.js` import extensions, and the no-`any` rule in the server package.
8. The web conventions: `features/<resource>-module` layout, the Party picker/display component reusable for the convert-dialog preview, and the i18next locale setup for the `crm` namespace.
9. Whether a `validate:modules` task and import-boundary lint already exist in CI, and what they currently check.
10. The `MODULAR-MULTI-INDUSTRY-PLATFORM.md` spec (PR #226) is **Proposed, not merged** — re-check its status at P0 and record any conflict with this spec.

---

## 14. Decisions to preserve

### 14.1 Lead-specific open decisions — all OPEN, do not implement past them

| ID | Decision | Status | Safe v1 interim (does not pre-empt the decision) |
|---|---|---|---|
| D-CRM-2 | Conversion linking: when a Lead converts, always create a new Party, or allow linking to an existing Party? | **OPEN** | Always create a new Party via the Party service; no automatic matching, no linking UI in v1 (Party SPEC §2.2). |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? | **OPEN** | Single `owner_id` per Lead (LEAD-R3). Team assignment is out of v1. |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? | **APPROVED 2026-12-02** (Khaled 00:31: contact-person management deferred to Party, no CRM contact directory; tags and segments were covered earlier by the 2026-12-01 19:51 summary) | Deferred to Party. CRM stores only the Lead contact snapshot (§2.1); no tags, contact-person, or segmentation tables in v1. |

### 14.2 Context-only decisions (reference `../README.md`, do not redefine here)

| ID | Decision | Status | Note |
|---|---|---|---|
| D-CRM-7 | Product module: is `crm` a standalone business product module, or part of `sales`? | **OPEN** | Standalone `crm`, `dependsOn: ["core"]`, `integratesWith: ["sales"]`, as proposed in PR #226 (not merged). Registration is shared P0/P1 work — see `../README.md`. |
| D-CRM-8 | Registry granularity: one `crm` resource, or three resources `lead` / `opportunity` / `crm_activity`? | **OPEN** | Three resources as in §8, each with `productModule: 'crm'`. Shared registry context — see `../README.md`. |

Other global decisions (D-CRM-1 pipeline stages, D-CRM-3 follow-ups, D-CRM-4 currency, D-CRM-5 win handoff, D-CRM-10 quotations, D-CRM-11 campaigns/ticketing) are **not** Lead decisions; they are recorded in the canonical SPEC §14 and `../README.md`. Do not decide them in this split.

### 14.3 Decisions already made by this spec (preserve them)

- Lead creation creates no Party (LEAD-R2).
- Conversion always creates a new Party; a second convert fails, it never links (LEAD-R5, D-CRM-2 interim).
- Single owner per Lead (LEAD-R3, D-CRM-6 interim).
- No tags / contact persons / segmentation in Leads (D-CRM-9 interim).
- Lead status changes only through lifecycle methods, never by generic `PATCH` (LEAD-R7).
- Disable never means delete (LEAD-R9).
- No parallel customers table; Party is the only customer identity (LEAD-R8).
- Lead code never queries Party tables directly; it uses the Party service only (INV-LEAD-2).
- `crm` is a proposed product module, not yet in the on-dev catalog; registration is P0/P1 work (INV-LEAD-1).
- The Modular Multi-Industry Platform spec v0.2 (PR #226) is treated as **Proposed, not merged**; this spec does not depend on its merge.

---

*End of Lead split specification — v0.1 (Proposed), Avuny-Bot-005, 2026-11-29. Local draft only: no GitHub branch, file, or PR was created for this draft.*
