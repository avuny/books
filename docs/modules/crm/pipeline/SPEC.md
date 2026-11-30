# Pipeline (Pipeline & Stages Configuration) — Implementation Specification

| | |
|---|---|
| Version | 0.1 · 2026-11-29 |
| Status | Proposed — local draft only |
| Owner | Avuny-Bot-005 |
| Depends on | `core`, `deal/` (Opportunity), Party via the Party service only |
| Product module | `crm` — **not yet registered** (canonical SPEC §13, INV-CRM-1) |
| Source of truth | `../../crm/SPEC.md` v0.1 (canonical, 526 lines), `../../crm/IMPLEMENTATION-PLAN.md` |

> **This is part of `deal/`, not a standalone module.**
> The pipeline is the stage model and board view over Opportunities. Its
> plan, progress, and tests live in this folder since D-CRM-1 was decided
> 2026-11-30 (see §12, §14.1): `IMPLEMENTATION-PLAN.md`, `PROGRESS.md`,
> and `TEST-PLAN.md`.

> **No GitHub branch, file, or PR was created for this draft.** Local draft
> only.

## 0. Reading order for agents

Every applicable `AGENTS.md` (`packages/db`, `packages/contracts`,
`apps/server` modules, `apps/web`) → `../README.md` (§§1–4: what CRM is,
module map, shared rules, shared decisions) → canonical `../../crm/SPEC.md`
(§§0–2, then §3.2, §5.2, §5 pipeline stages, §6.3–§6.4, §10, §11, §12 P3,
§14 D-CRM-1) → `../deal/SPEC.md` → this file (§§0–3, then the section for
the current phase, then §12).

**Precedence.** (1) The nearest `AGENTS.md`; (2) canonical
`../../crm/SPEC.md`; (3) `../README.md`; (4) `../deal/SPEC.md`; (5) this
file; (6) the closest existing module (`party`, then `sales-order`). Where
this file and the canonical SPEC disagree, **the canonical SPEC wins**;
record the conflict in `../deal/` progress tracking and fix this file,
never the other way round. Any other conflict: **stop and ask**; do not
work around it.

**Notation.** MUST / SHOULD / MAY are normative. `⚠ verify` marks an
assumption about the repository that Phase 0 must confirm. IDs: decisions
`D-CRM-#` (canonical SPEC §14, all OPEN), business rules `R#` and
acceptance criteria `AC#` (canonical SPEC §§4, 11 — referenced, not
renumbered here), pipeline acceptance criteria `PIP-AC#` (§11 of this
file), shared rules are `../README.md` §3 items 1–12 (referenced by
number, e.g. "shared rule 9").

**Scope of this file.** This file specifies: the seeded stage list and
its order, the stage model and allowed transitions, stage history
(audit), the *conditional* `crm_pipeline_stages` table definition (only
if D-CRM-1 is approved), the pipeline board payload and the move-stage
operation, the kanban UI, pipeline reporting, and pipeline acceptance
criteria. It does **not** specify Opportunity creation, fields, or
ownership (see `../deal/`), Lead lifecycle (see `../lead/`), or Activities
(see `../activity/`).

---

## 1. Goals and non-goals

### 1.1 Goals

1. Give every organization one readable pipeline: every open Opportunity
   visible in exactly one stage column, in a fixed, shared order.
2. Make every stage move explicit and auditable: no silent stage writes,
   no stage change without an actor, a previous value, and a new value.
3. Make win and loss unambiguous terminal outcomes: a win requires a
   converted Party; a loss requires a reason; a win is terminal.
4. Make pipeline value trustworthy: sums are grouped by currency and
   never mixed, and are derived live from `crm_opportunities` — there is
   no separate reporting table to drift from the truth.
5. Keep the v1 pipeline cheap to ship and safe to extend: fixed seeded
   stages now, with the per-organization table fully specified but
   **not created** until D-CRM-1 is approved.

### 1.2 Non-goals (v1)

- Per-organization custom pipeline stages (rename / reorder / add /
  remove) unless D-CRM-1 is approved. The `crm_pipeline_stages` table in
  §5 is **conditional** and MUST NOT be created, seeded, or referenced
  until then.
- Quoting, sales orders, invoices, or any accounting posting on win (see
  §9; D-CRM-5, OPEN).
- A probability / weighted-pipeline field. See §2.3: the canonical SPEC
  has no probability field, and this file does **not** invent one.
- Lead scoring, stage automation, or automatic stage moves (e.g. moving
  a stage because a TASK completed — R12 forbids status side effects).
- A separate pipeline-stage permission resource in v1. Pipeline actions
  use the `opportunity` resource permissions (see §8; D-CRM-8 interim:
  three resources `lead` / `opportunity` / `crm_activity`).
- Marketing automation, campaigns, or support ticketing (D-CRM-11,
  PLANNED-only; see `../campaign/`).

---

## 2. Domain model and boundaries

### 2.1 Entities

| Entity | Owns | Description |
|---|---|---|
| **Opportunity** | `deal/` | A potential deal attached to exactly one Lead. Carries the stage (`crm_opportunities.stage`), `amount_minor` + `currency_code`, `expected_close_date`, `owner_id`, `party_id`, `lost_reason`, `won_at`, `lost_at`. Stage is a property of the Opportunity, not a separate record, in v1. |
| **Pipeline stage** | This file (conditional) | A named step in the opportunity pipeline. In v1 it is the seeded `OpportunityStage` enum only — there is no stage row. Per-organization stage rows exist only if D-CRM-1 is approved (§5.2). |
| **Stage history** | Audit (shared rule 7) | The ordered record of an Opportunity's stage changes. In v1 this is audit entries (R15), not a separate table (see §3.3). |

### 2.2 What pipeline owns and must not touch

Pipeline **owns**: the seeded stage list and order (§2.4), the transition
rules (§3.1), the board payload shape (§6.3), and — conditionally — the
`crm_pipeline_stages` table definition (§5.2).

Pipeline **must not**:

- Create, own, or change Opportunity fields other than `stage` (and the
  `won_at` / `lost_at` / `lost_reason` fields the lifecycle methods set
  alongside a terminal move). Amount, currency, close date, owner, and
  `lead_id` belong to `../deal/`.
- Query Party tables directly, create Parties, or store a second customer
  master (shared rules 1–2; INV-CRM-2, INV-CRM-3).
- Write to Sales, Inventory, Purchasing, or Accounting tables, or call
  their private services (shared rule 4; INV-CRM-4).
- Change an organization's entitlement or module state, or delete data
  on module disable (shared rule 8; R14, INV-CRM-7).
- Sum money across currencies, or convert currencies (shared rule 6;
  R4, D-CRM-4 OPEN).

### 2.3 Probability — open inconsistency, do not invent a field

> **⚠ Open inconsistency (flagged, not decided).** The canonical SPEC
> defines **no probability field**: `crm_opportunities` (§5.1) has no
> probability column and §5.2 defines no stage → probability mapping.
> The flat `IMPLEMENTATION-PLAN.md` §6 (P2-02, P2-03) assumes one: it
> lists "probability" among the `crm_opportunities` fields and says the
> move-stage service "recomputes probability default".
>
> **This file does not resolve that conflict.** No probability column,
> no probability value in any contract, API payload, or UI, and no
> stage → probability mapping is specified here. A decision is required
> at G0 / in `../deal/` before any probability appears anywhere — the
> options are (a) no probability in v1, (b) a read-only value derived
> from stage at read time, or (c) a stored column. Until that decision
> is recorded, (a) applies: **no probability in v1**. A derived value,
> if ever approved, MUST be read-only, MUST NOT be stored as a float,
> and MUST NOT feed money sums. Do not invent a `D-CRM-#` id for this
> here; the decision is recorded in `../deal/` at G0 (see §14).

### 2.4 Seeded stages (v1, fixed)

The six `OpportunityStage` values, **in this order** (canonical SPEC
§3.2, §5.2). This order is the board column order (§7) and the seeding
order if `crm_pipeline_stages` is ever materialised (§5.2).

| # | Stage | Meaning | Kind |
|---|---|---|---|
| 1 | `PROSPECTING` | Initial stage on create. | Open |
| 2 | `QUALIFICATION` | Needs and fit being established. | Open |
| 3 | `PROPOSAL` | A proposal has been sent. | Open |
| 4 | `NEGOTIATION` | Terms being negotiated. Only from here may an opportunity be won or lost. | Open |
| 5 | `WON` | Terminal, successful. | Terminal |
| 6 | `LOST` | Terminal, unsuccessful, with a reason (R8). Reopenable. | Terminal |

Open stages: `PROSPECTING`, `QUALIFICATION`, `PROPOSAL`, `NEGOTIATION`.
Terminal stages: `WON`, `LOST`. A board column exists for all six stages,
including the terminal ones; `WON` and `LOST` columns are read-mostly
(no drag-in from an open stage except through the win/lose endpoints,
§6.4).

---

## 3. Lifecycle and stage model

### 3.1 Allowed transitions

```text
PROSPECTING -> QUALIFICATION -> PROPOSAL -> NEGOTIATION -> WON / LOST
LOST -> NEGOTIATION           (reopen, §6.3)
```

- **Forward moves** between open stages follow the chain above.
- **Backward moves** between the four open stages are allowed (e.g.
  `PROPOSAL` → `QUALIFICATION`) when the work genuinely regresses; each
  move is audited (§3.3).
- **Win / lose** are allowed only from `NEGOTIATION`, only through the
  dedicated endpoints (§6.4), never through a generic stage move.
  Win requires `party_id` set (R8; global AC6). Lose requires a
  non-empty `lost_reason` (R8; global AC7). Win sets `won_at`; lose
  sets `lost_at` and stores `lost_reason`.
- **Reopen** is allowed only `LOST` → `NEGOTIATION`. It clears
  `lost_reason` / `lost_at`. `WON` is terminal and MUST NOT be reopened
  (global AC7).
- Any other transition MUST be rejected with `CRM_INVALID_TRANSITION`
  (409). This includes `WON` → anything, any open stage → `WON` /
  `LOST` via the move endpoint, and any move naming an unknown stage.

### 3.2 No silent stage writes

Shared rule 9 (R10; global AC8): Opportunity stage MUST change only
through the lifecycle methods in §6.4 (`advanceOpportunity`,
`winOpportunity`, `loseOpportunity`, `reopenOpportunity`). A generic
`PATCH /organizations/{orgId}/crm/opportunities/{id}` MUST NOT accept a
stage field; if one is supplied it MUST be rejected with
`CRM_INVALID_TRANSITION` (409). The board drag-and-drop (§7) calls the
lifecycle endpoint; it never writes `stage` directly.

### 3.3 Stage history

- Every stage change, win, loss, and reopen MUST write an audit entry
  with actor, organization, record id, previous value, new value, and
  timestamp, in the same transaction as the state change (shared rule 7;
  R15; global AC14). Audit metadata MUST contain ids and field names
  only — no personal data (names, emails, phones) in log metadata.
- The Opportunity detail view shows the stage timeline derived from
  these audit entries (§7).
- **No separate stage-history table is created in v1.** The canonical
  SPEC does not define one, and this file does not invent one. Which
  mechanism carries the entries — the platform activity log or a
  CRM-owned audit table — is canonical SPEC §13 item 6, to be confirmed
  at P0. If a reporting snapshot is added later, it MUST be specified
  with its refresh rule and a reconciliation check (canonical SPEC §10);
  the P5 reconciliation check "stage-history vs current stage" (flat
  IMPLEMENTATION-PLAN §9, P5-01) applies once the mechanism is known.
- Audit entries are never deleted (shared rule 7). Disabling the module
  MUST NOT purge them (shared rule 8).

### 3.4 Module disable / suspension (pipeline)

While the `crm` module is disabled for an organization, the pipeline
board and all stage-move endpoints are unavailable and writes MUST be
rejected (`MODULE_NOT_ENABLED` / `CRM_MODULE_DISABLED`, 403). All stage
data and history are retained (shared rule 8; global AC12). Re-enabling
restores the exact prior state. Read access while disabled follows the
platform's disabled-module policy; pipeline MUST NOT invent its own read
policy (canonical SPEC §3.4).

---

## 4. Business rules

Pipeline is governed by the shared rules in `../README.md` §3 and the
canonical rules in `../../crm/SPEC.md` §4. **They are referenced here by
id, not restated** — if a wording conflict appears, the canonical SPEC
wins (see §0).

| Pipeline-relevant rule | Reference | What it means for pipeline |
|---|---|---|
| Tenant isolation | Shared rule 5; R1, INV-CRM-5; global AC11 | Every board query and stage move is scoped by `organization_id` from the session. A stage move on another organization's Opportunity returns 404. Board data never leaks across organizations. |
| Money: minor units, grouped by currency | Shared rule 6; R4, INV-CRM-6; global AC10 | Pipeline sums group by `currency_code`, never sum across currencies (see §6.3, §10). No FX conversion in v1 (D-CRM-4, OPEN). |
| Win / lose rules | R8; global AC6, AC7 | Win only from `NEGOTIATION` with `party_id` set; lose only from `NEGOTIATION` with a non-empty `lost_reason`. A win creates no Sales document (shared rule 3; D-CRM-5, OPEN). |
| No silent stage writes | Shared rule 9; R10; global AC8 | §3.2. Stage changes only via lifecycle methods; generic `PATCH` with a stage field is rejected. |
| Every transition is audited | Shared rule 7; R15; global AC14 | §3.3. Every stage change, win, loss, and reopen writes an audit entry in the same transaction. |
| Disable never deletes | Shared rule 8; R14; global AC12 | §3.4. |
| Single owner in v1 | Shared rule 10; R5; D-CRM-6, OPEN | The board shows the Opportunity `owner_id`; pipeline adds no assignment or routing. |
| One Lead per Opportunity | R3; global AC5 | The board groups Opportunities, never Leads; an Opportunity's `lead_id` is immutable and pipeline never changes it. |

Rules R2, R6, R7, R9, R11, R12, R13 apply to pipeline only through
`../lead/` and `../deal/` / `../activity/`; they impose no additional
pipeline behaviour and are not repeated here.

---

## 5. Database design

Columns are indicative. Follow the existing domain-folder schema layout,
Drizzle conventions, and one relations file per domain. Money is `bigint`
minor units. `organization_id` is non-null on every row.

### 5.1 Stage storage in v1 (seeded enum, no table)

- `crm_opportunities.stage` is `text` NOT NULL, default `PROSPECTING`
  (canonical SPEC §5.1). The value MUST be one of the six
  `OpportunityStage` values (§2.4), enforced by a named `ck_*` CHECK
  constraint built from the `@avuny/contracts` constants (Party SPEC
  pattern). All enum-like values live in `@avuny/contracts` as
  constants; the DB stores `text` + CHECK. Do not use `varchar(n)`
  literals that duplicate limits.
- Existing index `(organization_id, stage)` on `crm_opportunities`
  serves the board query (§6.3). No new index is specified for pipeline
  in v1.
- **No probability column.** See §2.3.

### 5.2 Conditional table — `crm_pipeline_stages` (only if D-CRM-1 approved)

> **CONDITIONAL — only if D-CRM-1 is approved.** Until D-CRM-1 is
> approved this table MUST NOT be created, seeded, or referenced
> (canonical SPEC §5.1, §5.6; `../README.md` §4, D-CRM-1; SPEC §12
> P3-03). The definition below is the complete specification to use
> *when and if* approval lands — it is not an instruction to create
> the table now.
>
> **Outcome recorded 2026-11-30:** D-CRM-1 was decided as fixed seeded
> stages (§14.1), so this table is **not** created in v1. The definition
> below is retained as the specification to use only if a future
> decision re-opens per-organization configurability.

| Column | Type / constraint |
|---|---|
| `id` | uuid PK |
| `organization_id` | uuid NOT NULL |
| `name` | text NOT NULL |
| `position` | integer NOT NULL |
| `is_default` | boolean NOT NULL DEFAULT false |
| `is_terminal` | boolean NOT NULL DEFAULT false |
| `created_at` | timestamptz NOT NULL |
| `updated_at` | timestamptz NOT NULL |

- Unique `(organization_id, position)`; unique `(organization_id,
  name)`.
- **Seeding on approval:** the six `OpportunityStage` values (§2.4)
  become the default rows for the organization, in order, positions
  1–6 (`PROSPECTING` 1, `QUALIFICATION` 2, `PROPOSAL` 3, `NEGOTIATION`
  4, `WON` 5, `LOST` 6), with `is_default = true` and `is_terminal =
  true` for `WON` and `LOST` only. Seeding MUST be idempotent.
- **What this table does not contain:** no pricing or discount rules;
  no `is_won` / `is_lost` flags (those appear in the flat
  IMPLEMENTATION-PLAN §6 P2-02 but are **not** in the canonical SPEC
  §5.1 — `is_terminal` is the canonical field; see §13). No probability
  column (see §2.3). No per-stage owner or routing.
- **Migration:** the table gets its own migration **only** if D-CRM-1
  is approved, and never in the same migration as the core CRM tables
  (canonical SPEC §5.6). One logical change per migration; never
  hand-edit generated SQL or a committed migration.
- **Stage resolution (if approved):** a stage move MUST validate that
  the target stage belongs to the organization's pipeline before
  writing; a stage belonging to another organization MUST be rejected
  (404 / `CRM_INVALID_TRANSITION` per the deal service contract — the
  exact code is fixed in `../deal/` when the table lands). Until then,
  the target stage is validated against the seeded enum only.
- **Soft delete:** `deleted_at` applies to this table as to the other
  CRM tables (canonical SPEC §5.5) if it is ever created; lists MUST
  exclude soft-deleted rows.

### 5.3 What is deliberately not a table

- No `crm_stage_history` table in v1 (§3.3).
- No pipeline-settings table in v1. Rename / reorder of stages is a
  D-CRM-1-approved feature only, and its settings surface is specified
  when the table lands — not here.

---

## 6. Contracts and API

### 6.1 Route prefix — ⚠ verify

Endpoints live under `/organizations/{orgId}/crm/…` (canonical SPEC
§6.1). **⚠ verify in P0:** confirm against `apps/server` AGENTS.md and
the closest existing module whether the organization segment is `{orgId}`
in the path or resolved from the session, and whether CRM routes are
mounted under a different prefix. If the repository convention differs,
follow the repository, record the deviation in `../deal/` progress
tracking, and update this section — do not invent a second routing
convention.

All endpoints are permission-checked and module-gated
(`requireModule('crm')` — once registered, INV-CRM-1). The module gate
runs before the permission check (shared rule 12). Error responses use
the repository's `Result` / `fail` / `handleResult` conventions.

### 6.2 Contracts (stage enum vs table)

- `OpportunityStage` (`PROSPECTING`, `QUALIFICATION`, `PROPOSAL`,
  `NEGOTIATION`, `WON`, `LOST`) lives in `@avuny/contracts` as
  constants, with Zod schemas and DTOs (canonical SPEC §6.2, P1-01).
  The DB stores `text` + named `ck_*` CHECK constraints built from
  those constants (§5.1).
- **In v1 the enum is the contract.** There is no stage DTO backed by a
  table, no pipeline-stage resource, and no stage CRUD. The conditional
  table (§5.2) becomes a contract only if D-CRM-1 is approved — at
  which point its DTO, Zod schemas, and stage-resolution rules are
  specified in `../deal/` (or in a pipeline plan created under §12),
  not retrofitted here by assumption.
- `POST` / `PATCH` bodies are validated by `@avuny/contracts` Zod
  schemas; validation failures are 422 with the repository's error
  shape.
- **Naming note — "move-stage".** The flat IMPLEMENTATION-PLAN §6 calls
  the move operation `move-stage` (`MoveStageSchema`,
  `POST …/move-stage`, P2-01–P2-04). The canonical SPEC §6.3–§6.4 calls
  it `advanceOpportunity` (`POST …/opportunities/{id}/advance`). The
  canonical SPEC wins: the endpoint is `advance` (§6.4). "Move-stage"
  in this file means that same operation — the drag-and-drop / move
  action — not a separate endpoint.

### 6.3 Pipeline board payload — `GET /organizations/{orgId}/crm/pipeline`

| | |
|---|---|
| Endpoint | `GET /organizations/{orgId}/crm/pipeline` |
| Purpose | Pipeline board data: Opportunities grouped by stage, sums grouped by currency (canonical SPEC §6.4). |
| Permission | `list:opportunity` |
| Service | Read-only derivation from `crm_opportunities`, live — there is no separate reporting table in v1 (canonical SPEC §10). |

Response shape (derived from canonical SPEC §6.4 and §10; field names
are fixed here so board and reporting agree):

```text
{
  organization_id: string,            // uuid, from the session
  stages: [
    {
      stage: OpportunityStage,        // one of the six seeded values, in §2.4 order
      count: number,                  // open + terminal opportunities in this stage
      totals: [                       // one entry per currency present; NEVER summed across currencies (R4)
        { currency_code: string, amount_minor: string }  // bigint rendered as string; >= 0
      ],
      opportunities: [ OpportunityDto ]  // board cards, §7; paginated per column by the deal contract
    }
  ]
}
```

- `stages` is returned in seeded order (§2.4), all six stages present
  even when a column is empty (`count: 0`, `totals: []`).
- `totals` group by `currency_code` within the stage (shared rule 6;
  R4; global AC10). A stage with Opportunities in two currencies has
  two `totals` entries, never one merged sum.
- Soft-deleted Opportunities are excluded. Only rows of the caller's
  organization are returned (shared rule 5; global AC11).
- A user who cannot `list:opportunity` MUST NOT see pipeline values
  (§8, §10).

### 6.4 Stage-move endpoints (lifecycle methods)

These are the `../deal/` lifecycle methods as they apply to stage
movement; their full service contracts live in `../deal/`. They are
listed here so the board's calls are unambiguous.

| Endpoint | Method | From → To | Guards |
|---|---|---|---|
| `POST /organizations/{orgId}/crm/opportunities/{id}/advance` | `advanceOpportunity(id, stage)` — the "move-stage" operation | open stage → open stage | §3.1; backward moves allowed between open stages, audited. Body: `{ stage }`. |
| `POST /organizations/{orgId}/crm/opportunities/{id}/win` | `winOpportunity(id)` | `NEGOTIATION` → `WON` | R8 (`party_id` set). Sets `won_at`. |
| `POST /organizations/{orgId}/crm/opportunities/{id}/lose` | `loseOpportunity(id, reason)` | `NEGOTIATION` → `LOST` | R8 (reason required). Sets `lost_at`, stores `lost_reason`. Body: `{ reason }`. |
| `POST /organizations/{orgId}/crm/opportunities/{id}/reopen` | `reopenOpportunity(id)` | `LOST` → `NEGOTIATION` | Clears `lost_reason` / `lost_at`. `WON` MUST NOT reopen. |

- Permission for all four: `update:opportunity` (§8).
- Every method MUST write an audit entry (R15) in the same transaction
  as the state change (§3.3).
- `advance` MUST NOT accept `WON` or `LOST` as a target stage; wins
  and losses go through `win` / `lose` only. A move naming an unknown
  stage, or a move from a terminal stage, is `CRM_INVALID_TRANSITION`
  (409).

### 6.5 Error codes (pipeline-relevant)

Canonical codes (canonical SPEC §6.5); pipeline uses only these — no
pipeline-specific error code is introduced in v1.

| Code | When | HTTP |
|---|---|---|
| `CRM_OPPORTUNITY_NOT_FOUND` | Opportunity missing, soft-deleted, or other-org. | 404 |
| `CRM_INVALID_TRANSITION` | Stage transition not allowed, or a stage field supplied to a generic update. | 409 |
| `CRM_WIN_REQUIRES_CONVERTED_PARTY` | `winOpportunity` with no `party_id`. | 409 |
| `CRM_LOST_REASON_REQUIRED` | `loseOpportunity` without a reason. | 422 |
| `CRM_MODULE_DISABLED` | CRM write while the module is disabled/suspended for the organization. | 403 |
| `MODULE_NOT_ENABLED` | Platform module-gate rejection (shared platform code). | 403 |

Do not leak another tenant's data in any error message.

---

## 7. UI

- Feature folder: `features/crm-module` (flat convention
  `features/<resource>-module`). Route: `/crm/pipeline` (canonical
  SPEC §7). The board is part of the Opportunities feature, not a
  separate feature folder, in v1.
- **Pipeline board (kanban):** columns are the six stages (§2.4), in
  seeded order. Cards show title, Lead/Party name, amount (formatted
  from minor units + currency with the repository's money helper — never
  re-derived from floats), expected close date, owner. Column headers
  show count and totals grouped by currency (§6.3).
- **Moving cards:** dragging a card between open stages calls
  `advanceOpportunity` (§6.4). Win / Lose are explicit buttons, not
  drag targets: Lose opens a reason dialog; Win is offered only from
  `NEGOTIATION` and only when the Party condition is met (otherwise the
  button is hidden or disabled with the reason shown — the server
  remains the authority). `WON` cards MUST NOT offer reopen. `LOST`
  cards offer Reopen (to `NEGOTIATION`).
- **Stage history:** the Opportunity detail view shows the stage
  timeline (audit entries, §3.3) alongside the activity feed.
- **Empty state:** a column with no Opportunities shows its empty state
  (per-column, not a whole-board error). The board's empty state when
  no Opportunities exist at all follows the repository's standard empty
  copy; error state uses the repository's standard error copy.
- **Follow-ups view** (`/crm/follow-ups`) is specified in
  `../activity/`; the board does not duplicate it.
- Copy keys live in the `crm` namespace of `@avuny/contracts` locales,
  English and Arabic parity, correct RTL behaviour. Money, emails,
  phones and URLs render `dir="ltr"` / `<bdi>` with `text-start`
  (Party SPEC pattern).
- Use the existing `@workspace/ui` conventions (shadcn on Base UI; use
  `render`, not `asChild`), semantic theme tokens, and dark-mode
  support. Sidebar entries and route registration derive from the
  filtered catalog (active modules only); the CRM entries MUST NOT
  render when the module is disabled.
- The UI is a usability layer only. Every server operation remains
  protected (§6.1). A forbidden user sees hidden buttons **and** a
  server 403 — the UI MUST NOT be the only check.
- **If D-CRM-1 is approved later**, a pipeline-settings surface
  (rename / reorder stages) is specified at that point. No settings UI
  is specified in v1.

---

## 8. Permissions

Pipeline adds **no permission resource and no permission action** in v1.
It uses the `opportunity` resource, exactly as `../deal/` does
(canonical SPEC §8; D-CRM-8 interim: three resources `lead` /
`opportunity` / `crm_activity`, each with `productModule: 'crm'`).

| Pipeline action | Permission |
|---|---|
| View the pipeline board (`GET …/crm/pipeline`) | `list:opportunity` |
| Move a card between open stages (`advance`) | `update:opportunity` |
| Win / Lose / Reopen | `update:opportunity` |
| View stage history on an Opportunity | `read:opportunity` |

- Shared rules for the registry and default grants are in
  `../README.md` §3 item 12 and §4 (D-CRM-8); they are **referenced,
  not restated** here. In particular: the module gate runs before the
  permission check; permissions already assigned for a disabled module
  remain stored but inert, and re-enabling restores them without
  rewriting role assignments; portal users are out of scope for CRM v1.
- `delete:opportunity` is soft-delete only and MUST be rejected for a
  `WON` opportunity (canonical SPEC §8) — the board MUST NOT offer
  delete on a `WON` card.
- The board MUST NOT render, and its data MUST NOT be returned, to a
  user without `list:opportunity` (see §10).

---

## 9. Accounting and inventory effects

**None.**

Shared rule 4 (`../README.md` §3 item 4) and canonical SPEC §9 apply in
full and are referenced, not restated: CRM MUST NOT post journal
entries, create invoices, credit notes, payments, or receivables; MUST
NOT reserve, issue, receive, or move stock. Winning an opportunity MUST
NOT create a Sales quote, Sales order, invoice, or delivery, and MUST
NOT change any Inventory quantity. The win is a CRM state change only;
the commercial handoff is a manual, audited human action until D-CRM-5
is decided. Losing or reopening an Opportunity MUST NOT create any
accounting or inventory side effect. If a future integration is
approved, it MUST be specified as a new, explicit integration section
in the canonical SPEC — it MUST NOT be added silently inside
`winOpportunity`.

---

## 10. Reporting and reconciliation

- **Pipeline value by stage:** sum of `amount_minor` of open
  Opportunities grouped by `stage` **and** `currency_code`. Never sum
  across currencies (shared rule 6; R4; global AC10). This is the
  `totals` field of the board payload (§6.3). Terminal stages (`WON`,
  `LOST`) are reported separately from open pipeline value; a "total
  pipeline" figure MUST state which stages it includes and MUST still
  be per-currency.
- **Win rate:** `WON / (WON + LOST)` over a selected period, by owner
  and by source (canonical SPEC §10). It aggregates by outcome, not by
  stage name, so it survives a future D-CRM-1 stage change.
- **Aging:** open Opportunities by days since creation and days in
  current stage (canonical SPEC §10). "Days in current stage" is
  derived from the stage-history audit entries (§3.3); until the audit
  mechanism is confirmed at P0 (§13), aging by stage is computed from
  the latest stage-change audit entry only — no separate snapshot table.
- Reports MUST respect module access and organization scoping; a user
  who cannot `list:opportunity` MUST NOT see pipeline values. Reports
  MUST NOT include personal data beyond what the viewer is permitted to
  read on the underlying records.
- Reconciliation: pipeline value is derived live from
  `crm_opportunities` — there is no separate reporting table in v1, so
  there is nothing to reconcile against. If a reporting snapshot is
  added later, it MUST be specified with its refresh rule and a
  reconciliation check (canonical SPEC §10).

---

## 11. Acceptance criteria

Namespaced `PIP-AC#`. Each maps to a test in `TEST-PLAN.md` in this
folder and cross-references the global criterion in canonical SPEC §11.

| ID | Criterion | Cross-reference |
|---|---|---|
| PIP-AC1 | The pipeline has exactly the six seeded stages in order (`PROSPECTING`, `QUALIFICATION`, `PROPOSAL`, `NEGOTIATION`, `WON`, `LOST`); a new Opportunity starts in `PROSPECTING`. | SPEC §3.2, §5.2 |
| PIP-AC2 | An Opportunity can move forward through the open stages and backward between open stages; each move is audited with actor, organization, previous and new stage. | SPEC §3.2; R15; global AC14 |
| PIP-AC3 | An Opportunity in `NEGOTIATION` without a converted Party cannot be won (`CRM_WIN_REQUIRES_CONVERTED_PARTY`, 409); after conversion it can, and `won_at` is set. | R8; **global AC6** |
| PIP-AC4 | Losing without a reason is rejected (`CRM_LOST_REASON_REQUIRED`, 422); with a reason it succeeds and records `lost_reason` and `lost_at`. | R8; **global AC7** |
| PIP-AC5 | A `LOST` opportunity can be reopened to `NEGOTIATION` (clearing `lost_reason` / `lost_at`); a `WON` opportunity cannot be reopened (`CRM_INVALID_TRANSITION`). | SPEC §3.2; **global AC7** |
| PIP-AC6 | A generic `PATCH` supplying a stage field is rejected with `CRM_INVALID_TRANSITION` (409); only the lifecycle endpoints change stage. | R10; **global AC8** |
| PIP-AC7 | `GET …/crm/pipeline` returns all six stages in order with counts and sums grouped by stage **and** currency; sums are never mixed across currencies; a stage with Opportunities in two currencies reports two totals. | R4; **global AC10** |
| PIP-AC8 | A user from organization A cannot see organization B's pipeline data or move organization B's Opportunities (404 / empty). | R1; **global AC11** |
| PIP-AC9 | `crm_pipeline_stages` does not exist in v1: no table, no seed, no reference, until D-CRM-1 is approved. | D-CRM-1; SPEC §5.1, §5.6, P3-03 |
| PIP-AC10 | Every stage change, win, loss, and reopen writes an audit entry with actor, organization, record id, previous and new values, and timestamp; audit metadata contains ids and field names only. | R15; **global AC14** |
| PIP-AC11 | No probability field ships in v1: no probability column, contract field, API field, or board column exists until the §2.3 inconsistency is decided at G0. | §2.3 (open inconsistency) |

---

## 12. Implementation tasks

> **Plan, progress, and tests live in this folder since 2026-11-30.**
> The §12 conditional trigger fired when D-CRM-1 was decided (fixed
> seeded stages — see §14.1), so pipeline gained its own
> `IMPLEMENTATION-PLAN.md`, `PROGRESS.md`, and `TEST-PLAN.md` here. The
> pipeline endpoints themselves were built inside Deal P0–P5 and are
> recorded in the plan §9, not re-planned.

Pipeline work is tracked under the canonical phases (canonical SPEC
§12; `../README.md` §7 — SPEC §12 numbering wins where the flat plan
differs):

| Canonical anchor | Pipeline scope in that anchor |
|---|---|
| SPEC §12 P3-01 | Opportunity service + lifecycle: `advanceOpportunity`, `winOpportunity`, `loseOpportunity`, `reopenOpportunity` (§6.4). Done when unit tests for R3/R4/R8/R10 pass. |
| SPEC §12 P3-02 | Opportunity routes + `GET …/crm/pipeline` (§6.3, §6.4). Done when global AC5–AC7 and AC10 pass in integration tests. |
| SPEC §12 P3-03 | **Only if D-CRM-1 approved:** `crm_pipeline_stages` migration, seeding, and stage resolution (§5.2). If not approved, record the deferral and skip. |
| SPEC §12 P5-01 (web) | Pipeline board (§7). Playwright e2e for the happy path passes; RTL checked. |
| SPEC §12 P5-02 | Reporting (§10) + audit-trail visibility. Global AC14 verified end to end. |

**Gate G3** (canonical SPEC §12): global AC5–AC7 and AC10 green;
D-CRM-1 outcome recorded. Pipeline acceptance PIP-AC1–PIP-AC11 is
verified as part of that gate and of G5 (full acceptance run AC1–AC14);
the PIP-AC rows live in `../deal/TEST-PLAN.md`.

**Conditional trigger — when D-CRM-1 is approved:** at that point, and
only then, pipeline gains its own `IMPLEMENTATION-PLAN.md`,
`PROGRESS.md`, and `TEST-PLAN.md` in this directory, covering the
§5.2 migration and seeding, stage resolution, stage CRUD / reorder,
and the pipeline-settings UI. Until approval, do not create them and do
not start that work.

> **Trigger fired 2026-11-30.** D-CRM-1 was decided as **fixed seeded
> stages** (§14.1), not per-organization configurability — so the §5.2
> table is not created and there is no stage CRUD / reorder / settings
> UI. The plan/progress/tests created at that point cover the decision
> record and the canonical stage resolution (DEAL-P2-03) instead; see
> `IMPLEMENTATION-PLAN.md`.

---

## 13. Repository checks before implementation

P0 MUST confirm each of these against the repository as it is on `dev`
— this file does not assert them, it lists them as checks (canonical
SPEC §13 applies in full; the pipeline-relevant items are):

1. The route prefix and organization segment convention (§6.1, ⚠
   verify).
2. The module-gate mechanism (`requireModule`) and how a not-yet-
   registered product module is handled — confirm CRM routes cannot be
   mounted before registration (INV-CRM-1).
3. The audit / activity-log mechanism: how entries are written, what
   metadata is allowed, and whether lifecycle transitions should use it
   or a CRM-owned audit table (§3.3). This decides how stage history
   and "days in current stage" are read.
4. The `Result` / `fail` / `handleResult` pattern, closure-based module
   factories, `.js` import extensions, and the no-`any` rule in the
   server package.
5. The web conventions: `features/<resource>-module` layout, the
   pipeline board's place in the Opportunities feature, and the
   i18next locale setup for a new `crm` namespace.

### 13.1 Known divergences — flat IMPLEMENTATION-PLAN P2 vs canonical SPEC

The canonical SPEC wins in every case. These are recorded here so the
implementing agent does not silently adopt the plan's version. Resolve
at G0 / in `../deal/`; do not implement past them.

| # | Divergence | Canonical position (wins) |
|---|---|---|
| 1 | Plan §6 P2-02 lists a `probability` field on `crm_opportunities` and P2-03 "recomputes probability default". | No probability field (SPEC §5.1, §5.2). See §2.3 — decision required, no field until then. |
| 2 | Plan §6 P2 gate says an opportunity can be created "from a lead or standalone". | R3: an Opportunity MUST reference exactly one `lead_id` and MUST NOT be created without one (global AC5). No standalone creation. |
| 3 | Plan §6 P2-02 specifies `is_won` / `is_lost` flags on `crm_pipeline_stages`. | Canonical fields are `is_default` and `is_terminal` (SPEC §5.1). See §5.2. |
| 4 | Plan §6 P2-04 specifies a `pipeline-stage` resource and a `POST …/move-stage` route. | D-CRM-8 interim is three resources (`lead` / `opportunity` / `crm_activity`); the move operation is `advanceOpportunity` / `POST …/opportunities/{id}/advance` (SPEC §6.3–§6.4, §8). See §6.2. |
| 5 | Plan §6 P2-02 seeds default stages "on `onEnable`". | Seeding happens only via the conditional migration in SPEC §12 P3-03, only if D-CRM-1 is approved (§5.2). No seeding on enable in v1. |
| 6 | Plan §6 P2-03 says the move validates "stage belongs to the org pipeline". | In v1 the stage is validated against the seeded enum only (§5.1); org-pipeline validation applies only if the conditional table lands (§5.2). |

---

## 14. Decisions to preserve

### 14.1 The pipeline decision

| ID | Decision | Status | Safe v1 interim (does not pre-empt the decision) |
|---|---|---|---|
| D-CRM-1 | Pipeline stages: fixed seeded stages, or per-organization configurable stages (`crm_pipeline_stages`)? | **APPROVED — fixed seeded stages** | Fixed seeded stages (§2.4, §5.1). The table MUST NOT be created (SPEC §12 P3-03, §5.2 of this file). Decided 2026-11-30 by user instruction — logical decisions need no confirmation. Pipeline gained its own plan/progress/tests (§12) covering the decision record and canonical stage resolution (DEAL-P2-03). |

### 14.2 Referenced decisions (owned elsewhere — do not re-decide here)

| ID | Decision | Status | Why pipeline cares |
|---|---|---|---|
| D-CRM-4 | Opportunity currency: org base currency only, or any currency with no conversion in v1? | **OPEN** | Pipeline sums are grouped by currency either way (shared rule 6; R4). If D-CRM-4 ever restricts opportunities to one currency, the per-currency `totals` array (§6.3) collapses to one entry — the shape does not change. Full decision: `../README.md` §4, canonical SPEC §14. |
| D-CRM-5 | Win handoff: manual handoff to Sales, or auto-create a Sales quote/order on win? | **OPEN** | `WON` is a CRM state change only in v1 (§9). If auto-creation is ever approved, it MUST be specified as a new explicit integration section — never added silently inside `winOpportunity`. Full decision: `../README.md` §4, canonical SPEC §14. |

All other decisions (D-CRM-2, D-CRM-3, D-CRM-6–D-CRM-11) are owned by
`../README.md` §4 and canonical SPEC §14 and impose no pipeline-specific
behaviour; they are not repeated here.

### 14.3 Open inconsistency carried, not decided

- **Probability** (§2.3): the canonical SPEC has no probability field
  while the flat IMPLEMENTATION-PLAN assumes one. This needs a decision
  recorded in `../deal/` at G0 before any probability appears in
  contracts, API, or UI. No new `D-CRM-#` id is invented in this file.

### 14.4 Decisions already made by the canonical spec (preserve them)

- Lead status and Opportunity stage change only through lifecycle
  methods, never by generic `PATCH` (shared rule 9; R10).
- Sales is optional; the full CRM flow MUST work with Sales disabled
  (shared rule 3; INV-CRM-8).
- Disable never means delete (shared rule 8; INV-CRM-7, R14).
- No parallel customers table; Party is the only customer identity
  (shared rule 1; INV-CRM-3).
- CRM never queries Party tables directly; it uses the Party service
  only (shared rule 2; INV-CRM-2).
- Money is `bigint` minor units + `currency_code`; no float money, no
  FX in v1 (shared rule 6; INV-CRM-6, R4).
- `crm` is a proposed product module, not yet in the on-dev catalog;
  registration is P0 work (INV-CRM-1).

---

*End of Pipeline specification — v0.1 (Proposed), Avuny-Bot-005,
2026-11-29. Part of `deal/`; plan/progress/tests live in this folder
since D-CRM-1 was decided 2026-11-30. No GitHub branch, file, or PR was
created for this draft.*
