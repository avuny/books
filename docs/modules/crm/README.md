# CRM — Split Module README

| | |
|---|---|
| Version | 0.1 · 2026-11-29 |
| Status | **Proposed** — local draft only |
| Owner | Avuny-Bot-005 |
| Source of truth | `../crm/SPEC.md` v0.1 (526 lines, canonical), `../crm/IMPLEMENTATION-PLAN.md`, `../crm/PROGRESS.md`, `../crm/TEST-PLAN.md` |
| Template | `docs/templates/MODULE-SPEC.md` |

> **PR #231 — open, not merged.** Branch `bot-005/crm-split-modules` → `dev`.
> This README is the index for the split CRM docs. It does not replace the
> canonical flat spec. Where this README and `../crm/SPEC.md` disagree,
> **SPEC.md wins**; record the conflict in the split PROGRESS tracker and
> fix this README, never the other way round.

> **Superseded layout:** PR #230 (`docs(crm): professional CRM docs set v0.1`,
> branch `bot-005/crm-docs`, opened 2026-11-29, not merged) is the flat
> 4-file version — `docs/modules/crm/SPEC.md`, `IMPLEMENTATION-PLAN.md`,
> `PROGRESS.md`, `TEST-PLAN.md`. This split supersedes that *layout only*:
> the content, rules (R1–R15), acceptance criteria (AC1–AC14) and decisions
> (D-CRM-1..11) are unchanged. Do not edit the flat files and the split
> files as if they were two different specs.

## 1. What CRM is

CRM is a **business product module** (`crm`) — a professional CRM that stays
a CRM. It owns the pre-sale relationship only:

- capture **leads**, qualify them, and convert them;
- track **opportunities** (deals) through a pipeline;
- record **activities** and follow-ups on a lead / opportunity timeline;
- show the **pipeline board** and follow-up queue.

It MUST NOT become a second invoicing engine, a second stock ledger, or a
second customer master.

- **Depends on:** `core` only (hard dependency). Party (shared contacts) is
  reached **via the Party service only** — never by querying Party tables.
- **Integrates with (optional):** `sales`. Sales is optional (INV-CRM-8):
  the full CRM flow works with Sales disabled (AC13), and a win creates no
  Sales document in v1 (D-CRM-5, OPEN).
- **Product module:** `crm` — **not yet registered** (SPEC §13, INV-CRM-1).
  The on-`dev` catalog lists `core`, `inventory`, `inventory_advanced`,
  `inventory_costing`, `purchasing`, `sales`, `accounting`, `assembly` — no
  `crm`. Registration is P0 work; no CRM route, permission or UI may ship
  before it.
- **Status:** Proposed. Nothing in it is approved until the P0 gate (G0)
  records the decision (SPEC §12).

### 1.1 Non-goals (v1)

Quoting, sales orders, invoices, receipts, credit notes, or any accounting
posting; stock reservation, delivery, or warehouse behaviour; marketing
automation, email campaigns, sequences, or bulk mail (sending — campaign
records, static lists, first-touch attribution and reporting-only revenue
are in scope narrowly per D-CRM-11a); automatic lead
matching / linking / merging against existing Parties; team assignment,
round-robin, or territory routing; per-organization custom pipeline stages
unless D-CRM-1 is approved; multi-currency conversion or FX; automatic
creation of a Sales quote or order on win; a separate task / follow-up
module. See SPEC §1.2.

## 2. Module map

| Submodule | Path | Owns | Status |
|---|---|---|---|
| Lead | `lead/` | `crm_leads`: prospect snapshot (name, company, email, phone), source, owner, status `NEW → CONTACTED → QUALIFIED → CONVERTED` / `DISQUALIFIED`; conversion to Party via the Party service | SPEC + plan + progress + tests to be split here |
| Deal (Opportunity) | `deal/` | `crm_opportunities`: exactly one `lead_id` (immutable), `amount_minor` + `currency_code`, stage `PROSPECTING → QUALIFICATION → PROPOSAL → NEGOTIATION → WON / LOST`, `party_id` (set at conversion, required to win), owner | SPEC + plan + progress + tests to be split here |
| Activity | `activity/` | `crm_activities`: `CALL` / `EMAIL` / `MEETING` / `NOTE` / `TASK`; exactly one parent (Lead XOR Opportunity); `TASK` follow-ups with required `due_at` | SPEC + plan + progress + tests to be split here |
| Pipeline | `pipeline/` | **SPEC + own plan/progress/tests since D-CRM-1 was decided 2026-11-30 (fixed seeded stages)** — the pipeline board view and `GET /organizations/{orgId}/crm/pipeline` (opportunities grouped by stage, sums grouped by currency), plus the canonical stage resolver. No separate table, routes, or permissions in v1. `crm_pipeline_stages` is **conditional** — it MUST NOT be created, seeded, or referenced (SPEC §5.1, P3-03; D-CRM-1 decided fixed seeded stages). | SPEC + plan + progress + tests in this folder; endpoints built in `deal/` |
| Campaign | `campaign/` | **Proposed (implementable)** — campaigns, attribution + reporting only, no sending (D-CRM-11a APPROVED 2026-12-01): `crm_campaigns` + `crm_campaign_recipients`, first-touch `campaign_id` on Leads, per-campaign report. Support ticketing is still PLANNED-only (D-CRM-11b, OPEN). | SPEC v1.0 + plan + progress + tests in this folder; implementation per `campaign/IMPLEMENTATION-PLAN.md` |

Each submodule directory, when split, holds its own `SPEC.md`,
`IMPLEMENTATION-PLAN.md`, `PROGRESS.md`, and `TEST-PLAN.md` excerpted from
the canonical flat files — with the shared rules in §3 and the shared
decisions in §4 stated once here and **referenced, not restated with
different wording**, in the submodules.

> Flat-file note: the canonical files live at `../crm/` (`SPEC.md`,
> `IMPLEMENTATION-PLAN.md`, `PROGRESS.md`, `TEST-PLAN.md`). Until the split
> files are written and reconciled, `../crm/` remains the only authoritative
> copy.

## 3. Shared rules — MUST NOT be duplicated inconsistently

These rules apply to **every** submodule. A submodule SPEC MUST reference
them by id; it MUST NOT restate them in different words, weaken them, or
add a local exception. If a submodule needs a change to a shared rule, the
change is made once here (and in canonical `../crm/SPEC.md`) and then
propagated — never fixed locally in one submodule.

| # | Shared rule | Source |
|---|---|---|
| 1 | **Party is the customer master.** There is exactly one customer identity: a Party with an active `CUSTOMER` role. CRM MUST NOT store a second customer master, customer profile, or customer contact collection. After conversion the Party is the source of truth for customer contact details; the Lead snapshot is retained as a historical record and MUST NOT be synced back to the Party. | R13, INV-CRM-3 |
| 2 | **Never query Party tables directly.** All Party reads and writes go through the Party service (`assertActiveRole`, role assignment, party creation). Never `SELECT` from `parties` / `party_roles` / `party_emails` / `party_phones` / `party_addresses` in CRM code. CRM stores Party ids as plain `uuid` soft references (no DB FK into Party tables). | R2, R7, INV-CRM-2 |
| 3 | **Sales is optional.** Every CRM workflow MUST work with Sales disabled; a win MUST NOT require Sales and MUST NOT create a Sales document, invoice, or journal. The win handoff is a manual, audited human action until D-CRM-5 is decided. | R8, INV-CRM-8, AC13 |
| 4 | **No invoicing / ledger in CRM.** CRM MUST NOT post journals, move stock, create invoices, credit notes, payments, or receivables, or change an organization's entitlement or module state. CRM has no accounting or inventory effects. | §9, INV-CRM-4 |
| 5 | **Tenant isolation.** Every CRM row carries a non-null `organization_id`, and every query is scoped by it. Service methods MUST receive the organization from the authenticated session, never from a client-supplied tenant id alone. Cross-organization references are impossible by construction; other-org rows return 404 / empty. | R1, INV-CRM-5, AC11 |
| 6 | **Money is `bigint` minor units + `currency_code`, no FX.** `amount_minor` MUST be a `bigint` of minor currency units, `>= 0`. No float / decimal money, no FX conversion in v1. Reporting MUST group sums by currency, never sum across currencies. | R4, INV-CRM-6, AC10 |
| 7 | **Audit after commit / every transition is audited.** Every Lead status change, Opportunity stage change, conversion, win, loss, reopen, and TASK completion MUST write an audit / activity-log entry with actor, organization, record id, previous value, new value and timestamp, in the same transaction as the state change (SPEC §6.3). Audit metadata MUST contain ids and field names only — no personal data (names, emails, phones) in log metadata. Audit entries are never deleted. | R15, AC14 |
| 8 | **Disable never deletes.** Disabling or suspending the `crm` module MUST NOT delete, archive-away, or purge any CRM row, setting, or audit record, and MUST NOT set `deleted_at` on any row. While disabled, writes MUST be rejected (`MODULE_NOT_ENABLED` / `CRM_MODULE_DISABLED`, 403). Re-enabling MUST restore the exact prior state, including stored role permissions, without rewriting role assignments. | R14, INV-CRM-7, AC12 |
| 9 | **Lifecycle only via lifecycle methods.** Lead status and Opportunity stage MUST change only through the lifecycle methods in SPEC §6.3 (`qualifyLead`, `disqualifyLead`, `convertLead`, `reopenLead`, `advanceOpportunity`, `winOpportunity`, `loseOpportunity`, `reopenOpportunity`). A generic `PATCH` MUST NOT accept a status/stage field; if one is supplied it MUST be rejected with `CRM_INVALID_TRANSITION` (409). | R10, AC8 |
| 10 | **Single owner in v1.** Every Lead and Opportunity MUST have exactly one `owner_id` (a user of the organization) at creation; it MAY be changed by an authorized user. Team assignment is out of v1. | R5, D-CRM-6 |
| 11 | **Soft delete only.** Lists MUST exclude `deleted_at IS NOT NULL` rows; `get` on a soft-deleted row MUST return 404. Nothing in v1 hard-deletes a CRM row. `delete:lead` MUST be rejected when the Lead has Opportunities; `delete:opportunity` MUST be rejected for a `WON` opportunity. | SPEC §5.5, §8 |
| 12 | **Module gate before permission check.** All endpoints are permission-checked and module-gated (`requireModule('crm')`, once registered). The module gate runs before the permission check. Registry granularity is three resources — `lead`, `opportunity`, `crm_activity` — each with `productModule: 'crm'` (D-CRM-8 interim). | SPEC §6.1, §8 |

## 4. Shared decisions — D-CRM-1..11

All decisions are **OPEN** unless a row says otherwise. Do not implement
past the safe v1 interim. The safe v1 interim is as stated; confirming a
decision means updating SPEC §14, this table, and the affected submodule
SPEC together.

| ID | Decision | Status | Safe v1 interim |
|---|---|---|---|
| D-CRM-1 | Pipeline stages: fixed seeded stages, or per-organization configurable stages (`crm_pipeline_stages`)? | OPEN | Fixed seeded stages (the six `OpportunityStage` values, in order). The table MUST NOT be created until D-CRM-1 is approved (P3-03). |
| D-CRM-2 | Conversion linking: when a Lead converts, always create a new Party, or allow linking to an existing Party? | OPEN | Always create a new Party via the Party service; no automatic matching, no linking UI in v1 (Party SPEC §2.2). |
| D-CRM-3 | Follow-ups: `crm_activities` of type `TASK`, or a separate task / follow-up module? | OPEN (choice recorded) | Follow-ups are `TASK` activities (SPEC §5.4). No separate follow-up table and no separate task module in v1. |
| D-CRM-4 | Opportunity currency: org base currency only, or any currency with no conversion in v1? | OPEN | Store `currency_code` per opportunity, no FX conversion, sums grouped by currency (R4). |
| D-CRM-5 | Win handoff: manual handoff to Sales, or auto-create a Sales quote/order on win? | OPEN | Manual handoff only; a win creates no Sales document (SPEC §9). Auto-creation is deferred. |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? | OPEN | Single `owner_id` per Lead/Opportunity (R5). Team assignment is out of v1. |
| D-CRM-7 | Product module: is `crm` a standalone business product module, or part of `sales`? | OPEN | Standalone `crm` business module, `dependsOn: ["core"]`, `integratesWith: ["sales"]`, as proposed in the Modular Multi-Industry Platform spec v0.2 (PR #226, not merged). The on-dev catalog has no `crm` (INV-CRM-1); registration is P0 work. |
| D-CRM-8 | Registry granularity: one `crm` resource, or three resources `lead` / `opportunity` / `crm_activity`? | OPEN | Three resources as in SPEC §8, each with `productModule: 'crm'`. |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? | **APPROVED 2026-12-02** (Khaled 00:31: contact-person management deferred to Party, no CRM contact directory; tags and segments were covered earlier by the 2026-12-01 19:51 summary) | Deferred to Party. CRM stores only the Lead contact snapshot (SPEC §2.1); no tags, contact-person, or segmentation tables in v1. |
| D-CRM-10 | Quotations: estimate-only fields in CRM, or a separate sales-quotation module? | OPEN | No quotation fields in CRM. Quoting, orders, and invoices live in Sales (SPEC §9). |
| D-CRM-11a | Campaigns / marketing automation: in CRM scope, narrowly (attribution + reporting only, no sending)? | **APPROVED 2026-12-01** | In scope, narrowly: campaign records, static recipient lists, first-touch attribution, reporting-only revenue. Sending, sequences and tracking are cut from v1; platform email infrastructure is a phase-2 prerequisite. |
| D-CRM-11b | Support ticketing: in CRM scope, or planned only? | OPEN | Planned only. No spec, no build. Split from D-CRM-11 on 2026-12-01 so closing the campaign half does not drag in a ticketing build. |

## 5. Reading order

1. **This README** — what CRM is, the module map, the shared rules (§3)
   and shared decisions (§4).
2. **The submodule SPEC §§0–3** for the submodule being worked on
   (goals/non-goals, domain model and boundaries, lifecycle and status
   model) — after reading the nearest `AGENTS.md` files (`packages/db`,
   `packages/contracts`, `apps/server` modules, `apps/web`).
3. **The submodule SPEC section for the current phase**, then SPEC §12
   (implementation tasks / gates).
4. **`PROGRESS.md` → Next action** — the live resume point. Tick a task
   only when its *done when* is true and evidence is recorded.

**Precedence.** (1) The nearest `AGENTS.md`; (2) canonical
`../crm/SPEC.md`; (3) this README; (4) the submodule SPEC; (5) the closest
existing module (`party`, then `sales-order`). Any other conflict:
**stop and ask**; do not work around it.

## 6. How the submodules fit together

```text
Lead (lead/)
  │  NEW → CONTACTED → QUALIFIED → CONVERTED
  │  NEW / CONTACTED / QUALIFIED → DISQUALIFIED → (reopen) → NEW
  ├─ converts (QUALIFIED only, via Party service, exactly once)
  │    → Party with active CUSTOMER role (converted_party_id)
  │    → every open Opportunity of the Lead gets party_id set
  │
  └─ Opportunity / Deal (deal/)
       │  exactly one lead_id, immutable; PROSPECTING → QUALIFICATION
       │  → PROPOSAL → NEGOTIATION → WON / LOST
       │  win requires party_id (i.e. converted Lead); lose needs a reason;
       │  LOST reopenable to NEGOTIATION, WON terminal
       │
       └─ Pipeline board (pipeline/, SPEC-only part of deal/)
            opportunities grouped by stage, sums grouped by currency

Lead / Opportunity ── Activity timeline (activity/)
  exactly one parent per activity (Lead XOR Opportunity);
  CALL / EMAIL / MEETING / NOTE / TASK;
  TASK = follow-up: required due_at, completed_at on completion;
  completing a TASK never changes the parent's status/stage (R12).

Campaign (campaign/) ── implementable surface (D-CRM-11a, 2026-12-01):
  campaign records, static recipient lists, first-touch attribution,
  reporting-only revenue. No sending in v1. Support ticketing stays
  PLANNED-only (D-CRM-11b). Nothing in lead/, deal/, activity/ or
  pipeline/ may assume sending exists.
```

The end-to-end journey is: create a Lead → log activities and set a
follow-up TASK → qualify the Lead → convert to a Party customer → advance
the Opportunity through the pipeline → win it (manual handoff to Sales,
if Sales is enabled). Every step is audited (R15).

## 7. Implementation order — P0–P5 overall

Phases run in order; do not start a phase until the previous gate is green.
Task ids are `P#-##`; gates are `G#`. Canonical detail: SPEC §12 and
`../crm/IMPLEMENTATION-PLAN.md` §§4–9; tracker: `../crm/PROGRESS.md`
(0 / 39 tasks, 0 / 6 gates, 2026-11-29).

| Phase | Title | Scope | Gate |
|---|---|---|---|
| P0 | Decisions and verification | Record D-CRM-1..D-CRM-6 as OPEN, confirm safe v1 interims; verify repo conventions (§6.1 route prefix, permission-enum mechanism, module-registration path); create PROGRESS / TEST-PLAN skeletons; confirm `crm` registration design | G0 |
| P1 | Contracts and database | Contracts (statuses, stages, activity types, sources, Zod schemas, DTOs, error codes, en/ar locales); migration `crm_leads` + `crm_opportunities` + `crm_activities` + indexes + CHECKs (`crm_pipeline_stages` NOT created); registry: `lead`, `opportunity`, `crm_activity` with `productModule: 'crm'` | G1 |
| P2 | Server: Leads | Lead service + lifecycle (`qualify` / `disqualify` / `convert` via Party service / `reopen`) + audit; Lead routes + module gate + permissions | G2 — AC1–AC4, AC8 (lead part), AC11 (lead part) green |
| P3 | Server: Opportunities and pipeline | Opportunity service + lifecycle (`advance` / `win` / `lose` / `reopen`); Opportunity routes + `GET …/crm/pipeline`; `crm_pipeline_stages` **only if D-CRM-1 approved**, otherwise record the deferral and skip | G3 — AC5–AC7, AC10 green; D-CRM-1 outcome recorded |
| P4 | Server: Activities and follow-ups | Activity service (`createActivity`, `listActivities`, `completeTask`); R11/R12 enforcement; Activity routes + follow-up queue query (overdue / due today / this week) | G4 — AC9 green; no activity changes parent status (R12) |
| P5 | Web, reporting, hardening | Web: Leads list/detail, Opportunities, pipeline board, follow-ups view; reporting (§10) + audit-trail visibility; disable/suspend behaviour, Sales-disabled flow, full acceptance run AC1–AC14 | G5 — AC1–AC14 green; lint, typecheck, unit, integration and e2e tests pass. Ready for review — **not** for self-merge. |

Note on numbering: the flat IMPLEMENTATION-PLAN numbers its phases P1–P5
differently from SPEC §12 (PLAN P1 = SPEC P2 Leads, PLAN P2 = SPEC P3
Opportunities, PLAN P3 = SPEC P4 Activities, PLAN P4 = SPEC conversion /
Sales integration, PLAN P5 = SPEC P5 hardening). **SPEC §12 wins**; the
table above follows SPEC §12. The PROGRESS tracker reconciles the two
(39 tasks, G0–G5).

## 8. Cross-reference — global acceptance criteria and business rules

Canonical: SPEC §11 (AC1–AC14) and SPEC §4 (R1–R15). Tests:
`../crm/TEST-PLAN.md`. Use these exact mappings; do not invent others.

### 8.1 Acceptance criteria (AC1–AC14)

| ID | Criterion | Maps to |
|---|---|---|
| AC1 | Create a Lead; no Party is created | R2, R5 |
| AC2 | Qualify bar: a Lead cannot be qualified without a contact name and an email or phone; the service rejects it (not only the UI) | R6 |
| AC3 | Disqualify without a reason is rejected (`CRM_DISQUALIFY_REASON_REQUIRED`); with a reason it succeeds and the reason is visible | R9 |
| AC4 | Convert a `QUALIFIED` Lead: exactly one Party with an active `CUSTOMER` role, `converted_party_id` set, Opportunities' `party_id` set, Lead → `CONVERTED`. Converting a non-`QUALIFIED` Lead is rejected; a second convert fails with `CRM_LEAD_ALREADY_CONVERTED` and creates no second Party | R7 |
| AC5 | An Opportunity requires `lead_id` (immutable) | R3 |
| AC6 | Win requires a converted Party: an Opportunity in `NEGOTIATION` without `party_id` cannot be won (`CRM_WIN_REQUIRES_CONVERTED_PARTY`); after conversion it can | R8 |
| AC7 | Lose needs a reason; `lost_reason` / `lost_at` recorded. A `LOST` opportunity can be reopened to `NEGOTIATION`; a `WON` opportunity cannot be reopened | R8 |
| AC8 | A generic `PATCH` supplying a status or stage is rejected with `CRM_INVALID_TRANSITION`; only the lifecycle endpoints change status/stage | R10 |
| AC9 | An Activity has exactly one parent (`CRM_ACTIVITY_PARENT_REQUIRED` otherwise); a `TASK` needs `due_at`; completing a `TASK` does not change its parent's status/stage | R11, R12 |
| AC10 | Money is `bigint` minor units; negative amounts are rejected; pipeline sums are grouped by currency and never mixed | R4 |
| AC11 | Tenant isolation: a user from organization A cannot read, list, update or delete organization B's Leads, Opportunities or Activities (404 / empty) | R1 |
| AC12 | CRM disabled rejects writes (`CRM_MODULE_DISABLED`, 403), data is retained, and re-enabling restores the exact prior state | R14 |
| AC13 | Sales disabled: the full CRM flow (create → qualify → convert → win) works end to end; no Sales document is created | INV-CRM-8 (§9) — see R8 |
| AC14 | Every transition is audited, with actor, organization, previous and new values; audit metadata contains ids and field names only | R15 |

### 8.2 Business rules (R1–R15)

| ID | Rule |
|---|---|
| R1 | Tenant isolation — every CRM read/write scoped by `organization_id` from the session |
| R2 | Lead creation creates no Party |
| R3 | One Lead per Opportunity — `lead_id` required, immutable |
| R4 | Money is `bigint` minor units, `>= 0`, + `currency_code`; no FX; sums grouped by currency |
| R5 | Single owner (`owner_id`) per Lead / Opportunity |
| R6 | Qualify bar — contact name + at least one contact channel (email or phone) |
| R7 | Conversion requires qualification; via the Party service; sets `converted_party_id` + Opportunities' `party_id` in the same transaction |
| R8 | Win / lose — win only from `NEGOTIATION` with `party_id` set; lose only from `NEGOTIATION` with a non-empty `lost_reason`; win creates no Sales document |
| R9 | Disqualify needs a reason — non-empty `disqualified_reason`, stored and shown |
| R10 | No silent status writes — lifecycle methods only; generic update with a status/stage field is rejected |
| R11 | Activity: exactly one parent (Lead XOR Opportunity), enforced by DB CHECK + service validation |
| R12 | Follow-ups do not drive status — completing / creating / missing a `TASK` never changes parent status/stage |
| R13 | No duplicate customer identity — no CRM customer table, profile, or contact collection; no sync back to Party |
| R14 | Disable never deletes — disabling / suspending MUST NOT delete, archive-away, or purge any CRM row, setting, or audit record |
| R15 | Every transition is audited — actor, organization, record id, previous/new values, timestamp; metadata ids and field names only |

### 8.3 Where each AC / rule is tested

Per-submodule TEST-PLAN excerpts map AC/R to tests; the canonical map is
`../crm/TEST-PLAN.md`: lead service (`lead.service.spec.ts`), opportunity
service (`opportunity.service.spec.ts`), activity service
(`activity.service.spec.ts`), route integration
(`crm.routes.int.test.ts`), web unit, and e2e (`crm.e2e.ts` — main journey,
convert flow, permission-denied, module-disabled, a11y, RTL).

---

*End of CRM split README — v0.1 (Proposed), Avuny-Bot-005, 2026-11-29.
PR #231, branch bot-005/crm-split-modules → dev, open, not merged.*
