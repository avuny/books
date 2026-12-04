# PROGRESS — CRM Module

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 · 2026-11-29 · Status: Proposed |
| Plan | [`IMPLEMENTATION-PLAN.md`](./IMPLEMENTATION-PLAN.md) · 2026-11-29 · Status: Proposed |
| Test plan | [`TEST-PLAN.md`](./TEST-PLAN.md) · reconciled to SPEC v0.1 (AC1–AC14, R1–R15) 2026-11-29 |
| Last updated | 2026-12-05 |
| Current phase | **Shipped to `dev` — all five CRM modules complete** |
| Tasks done | see per-module trackers below (root task list is the original 39-task plan, superseded) |
| Gates passed | see per-module trackers below |

> Historical note (2026-11-29): this was written when CRM was docs-only. See the
> status section below for the current state.
>
> Task structure reconciled 2026-11-29: tasks below are the
> IMPLEMENTATION-PLAN.md tasks exactly (P0-01..06, P1-01..09, P2-01..07,
> P3-01..07, P4-01..05, P5-01..05 = 39 tasks, gates G0–G5), and the decision
> log follows SPEC.md §14 (D-CRM-1..D-CRM-11, all OPEN). Where the plan and
> the spec disagree on a resource name or a behaviour, the spec wins — see
> Deviations.

## Status as of 2026-12-05 (read this first)

CRM was split into five modules, each with its own issue and tracker. All five
issues are closed and their code is merged to `dev`. The checklist and status
board further down are the original 2026-11-29 plan and were never ticked; they
are kept for history and do **not** reflect the real state.

| Module | Issue | Merged PRs (dev) | Per-module tracker |
|---|---|---|---|
| Lead | #236 | #244, #246, #249, #251 | [`lead/PROGRESS.md`](./lead/PROGRESS.md) |
| Deal (opportunity) | #237 | #298, #308, #320, #326, #327 | [`deal/PROGRESS.md`](./deal/PROGRESS.md) |
| Activity | #238 | #342 (P4+P5). Earlier stacked PRs #332, #336, #339 were closed unmerged; their code is on `dev` | [`activity/PROGRESS.md`](./activity/PROGRESS.md) |
| Pipeline | #239 | #351, #357 | [`pipeline/PROGRESS.md`](./pipeline/PROGRESS.md) |
| Campaign | #240 | #417, #420, #501, #553, #593, #627 (15 / 15) | [`campaign/PROGRESS.md`](./campaign/PROGRESS.md) |

Other: CRM on Pro and Max plans (#607, #616). App Modes P0 CRM destination rows
(#632, #638). Umbrella issue #235 is closed. The authoritative per-task detail
for Lead, Deal, Activity and Pipeline is in the `*.todo.md` files next to the
code, which record the completed tasks. The per-module PROGRESS tables for those
four have not been re-ticked task by task.


## How to use this file

**Resume protocol (every session).** 1) Read the `AGENTS.md` files, SPEC.md §0–§3
and the SPEC section of the current phase. 2) Read this file top to bottom.
3) Continue at **Next action**.

**While working**

- Tick a task only when its *done when* is true **and** evidence is recorded
  (command + result, or file list) in the Verification log.
- After every task update *Tasks done*, *Gates passed*, *Last updated*, the
  Status board and **Next action**.
- A phase is complete only when its gate (G#) is fully ticked. Do not start
  the next phase before.
- Record every decision, deviation and blocker below. Never silently change
  SPEC.md; propose changes under *Deviations*.
- Never tick a test group as written or passing without running it.
- CRM reuses the Party module for customer identity (`assertActiveRole`,
  customer role). Do not create a separate Customer identity module or
  duplicate Party tables. See Decision log D-CRM-2.
- CRM is a `business` product module in the Avuny Modular Multi-Industry
  Platform spec v0.2 (PR #226, not merged). Its manifest, registry entry and
  `productModule: crm` follow that spec once PR #226 is decided — see
  Decision log PR-226.

Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action

> **P0-01 … P0-06** — Complete the SPEC §13 repository checks, write/confirm
> SPEC.md, resolve **D-CRM-1 … D-CRM-6** (SPEC §14, all OPEN), map the
> SPEC acceptance criteria into TEST-PLAN.md, draft permission resources and
> role grants, and set up PROGRESS.md tracking + CHANGELOG. Confirm ownership with
> Khaled (owner / approver for CRM scope and for D-CRM-1 … D-CRM-11).
> Do not start Phase 1 until G0 is ticked.

## Status board

| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 0 | Discovery and decisions | 0 / 6 | G0 | not started |
| 1 | Contracts, registry, and leads | 0 / 9 | G1 | not started |
| 2 | Opportunities and pipeline | 0 / 7 | G2 | not started |
| 3 | Activities and follow-ups | 0 / 7 | G3 | not started |
| 4 | Conversion and Sales integration | 0 / 5 | G4 | not started |
| 5 | Hardening and acceptance | 0 / 5 | G5 | not started |
| **Total** | | **0 / 39** | | |

---

## Tasks

### Phase 0 — Discovery and decisions · SPEC §12 (P0), PLAN §4

| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Complete the SPEC "Repository checks before implementation" list: Party module capability/role API, `MODULES` registry shape, numbering, `organizations.modules_version` / `module.crm` entitlement, existing `lead`/`opportunity`/`activity` names in code and locales | Each item answered in the PROGRESS decision log with file references; no answer inferred from a table name | [ ] |
| P0-02 | Write `SPEC.md` from `docs/templates/MODULE-SPEC.md`: goals/non-goals, domain model (§2.4), lifecycle/status model, business rules R1.., DB design, contracts/API, UI, permissions, reporting, acceptance criteria AC1.. | SPEC reviewed against the platform spec §§6–10 (dependency, event, enforcement rules); every AC maps to a TEST-PLAN row | [ ] |
| P0-03 | Resolve D-CRM-1..D-CRM-6 (§3) and record them in PROGRESS.md | All six `decided` with rationale and file references, or deferred with owner + date | [ ] |
| P0-04 | Copy the TEST-PLAN template and map SPEC acceptance criteria | `TEST-PLAN.md` has one row per AC (see PLAN §10) | [ ] |
| P0-05 | Add permission resources and default role grants (`.agents/rules/60-rbac.md`, new-module Phase 3) | Resources `lead`, `opportunity`, `crm_activity` drafted in the registry plan; role grants drafted for owner/admin/sales roles | [ ] |
| P0-06 | Set up `PROGRESS.md` tracking and the `CHANGELOG.md` `Unreleased` section for CRM | PROGRESS.md exists and first entries are written | [ ] |

**Gate G0:** P0-01..P0-06 done; D-CRM-1..D-CRM-6 decided; SPEC §§1–3 read by the
implementing agent and signed off in PROGRESS.md.

### Phase 1 — Contracts, registry, and leads · PLAN §5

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
| P1-09 | UI strings + routes + verify: web string map en + ar, route tree regenerates, nav entry, Arabic/RTL check, `CHANGELOG.md` `Unreleased` entry, `PROGRESS.md` updated | Parity script passes; no hard-coded strings (`grep -rn '>[A-Z][a-z]' features/lead-module` smoke test); Phase 8 verify green | [ ] |

**Gate G1:** leads work end-to-end against the real API; tenant isolation and permission
matrix suites include the lead routes; every SPEC AC for leads has a passing named test.

### Phase 2 — Opportunities and pipeline · PLAN §6

Dependencies: G1, D-CRM-1, D-CRM-4 decided.

| ID | Task | Done when | Status |
|---|---|---|---|
| P2-01 | Contracts: opportunity + pipeline-stage constants, errors (`OPPORTUNITY_NOT_FOUND`, `OPPORTUNITY_STAGE_INVALID`, `PIPELINE_STAGE_NOT_FOUND`, …), schemas (`CreateOpportunitySchema`, `OpportunityDtoSchema`, `MoveStageSchema`), locales en/ar | Contracts build; locale parity passes | [ ] |
| P2-02 | DB: `crm_opportunities` (lead link, amount minor units + currency, probability, `expected_close_date`, stage, owner) + `crm_pipeline_stages` (org pipeline, order, `is_default`, `is_won`/`is_lost` flags) + seed of default stages on `onEnable` | Migrations append-only; stage seed is idempotent | [ ] |
| P2-03 | Service: opportunity CRUD + `move-stage` transition (validates stage belongs to the org pipeline, records stage history, recomputes probability default), pipeline-stage CRUD/reorder + unit tests | Unit tests green for forbidden / not-found / invalid-stage / happy path | [ ] |
| P2-04 | RBAC + routes: resources `opportunity`, `pipeline-stage`; routes list/get/create/update/delete + `POST …/move-stage`; regenerate client | OpenAPI `operationId`s present; typecheck green | [ ] |
| P2-05 | Route integration tests: stage transitions, invalid stage, won/lost terminal states, tenant isolation, 401/403/422 coverage | `test:int` green; every route and `ErrorCode` covered | [ ] |
| P2-06 | Web: opportunity list + pipeline (kanban) board, drag/confirm stage move, details with stage history, amount + expected-close form; pipeline settings (rename/reorder stages) | Board and list work against the real API; forbidden user blocked server-side | [ ] |
| P2-07 | UI strings + routes + verify: en/ar strings, routes `opportunities/{index,$opportunityId}.tsx`, nav entry, RTL check, CHANGELOG + `PROGRESS.md` | Parity script passes; Phase 8 verify green | [ ] |

> ⚠ SPEC note: `crm_pipeline_stages` and pipeline-stage CRUD/reorder (P2-02, P2-03, P2-04, P2-06) exist **only if D-CRM-1 is approved** (SPEC §5.1: the table MUST NOT be created until then). If D-CRM-1 is not approved, record the deferral and skip those parts; the seeded fixed stages in SPEC §5.2 apply instead.
>
> ⚠ SPEC note: SPEC defines **no probability field** on opportunities (§5: `amount_minor` + `currency_code` only) and no duplicate-lead rule. The `probability` references in P2-01..P2-03 and the duplicate check in P1-04 are PLAN wording carried over verbatim and MUST be re-checked against SPEC at phase start; do not implement them as SPEC requirements.

**Gate G2:** an opportunity can be created from a lead or standalone, moved through the
org pipeline, and closed won/lost with history; no opportunity action works when its
stage belongs to another organization.

### Phase 3 — Activities and follow-ups · PLAN §7

Dependencies: G2, D-CRM-3 decided.

| ID | Task | Done when | Status |
|---|---|---|---|
| P3-01 | Contracts: activity constants, errors (`ACTIVITY_NOT_FOUND`, `ACTIVITY_DUE_REQUIRED`, …), schemas (`CreateActivitySchema`, `CompleteActivitySchema`, `ActivityDtoSchema`), locales en/ar | Contracts build; locale parity passes | [ ] |
| P3-02 | DB: `crm_activities` (parent: `lead_id` XOR `opportunity_id`, `type` enum, `due_at`, `completed_at`, `outcome`, `follow_up_activity_id`, owner) + migration | Migration append-only; parent reference identifies source module + type + id (no bare UUID assumption) | [ ] |
| P3-03 | Service: activity CRUD + `complete` (records outcome, optionally creates the follow-up activity in the same transaction) + overdue / due-today queries + unit tests | Unit tests green for forbidden / not-found / complete-twice / happy path | [ ] |
| P3-04 | RBAC + routes: resource `crm_activity`; routes list/get/create/update/delete + `POST …/complete`; regenerate client | OpenAPI `operationId`s present; typecheck green | [ ] |
| P3-05 | Route integration tests: activity on lead and on opportunity, follow-up creation, completing twice, tenant isolation, 401/403/422 | `test:int` green; every route and `ErrorCode` covered | [ ] |
| P3-06 | Web: activity timeline on lead/opportunity details, follow-up list (overdue / today / upcoming), create/complete flows | Timeline and follow-up list work against the real API | [ ] |
| P3-07 | UI strings + routes + verify: en/ar strings, routes, nav entry, RTL check, CHANGELOG + `PROGRESS.md` | Parity script passes; Phase 8 verify green | [ ] |

**Gate G3:** every lead/opportunity shows its activity timeline; AC9 green; completing a
TASK does not change parent status (R12).

### Phase 4 — Conversion and Sales integration · PLAN §8

Dependencies: G3, D-CRM-2, D-CRM-5 decided; Sales module present in the
repo (read-only integration if Sales is not yet implemented — then P4-03 is deferred
and recorded, not faked).

| ID | Task | Done when | Status |
|---|---|---|---|
| P4-01 | Conversion use-case: lead → Party customer (D-CRM-2), duplicate check, `converted` status, `converted_at/by`, optional opportunity creation, audit event + outbox event `crm.lead.converted`, all in one transaction | Conversion is atomic and idempotent (retry with the same idempotency key creates no second Party/opportunity); integration tests pass | [ ] |
| P4-02 | Won/lost events: `crm.opportunity.won` / `crm.opportunity.lost` published on terminal transition, with stable source key `(organization_id, "crm", "opportunity", id, version)` | Events land in the outbox in the same transaction; consumers are idempotent | [ ] |
| P4-03 | Sales handoff (only when Sales is enabled): from a won opportunity, offer to create a quote / sales order via the Sales public interface; when Sales is disabled the UI hides the handoff and the API returns `MODULE_NOT_ENABLED` for that endpoint only | Handoff creates no Sales document when Sales is disabled; no CRM import of Sales repositories/schemas | [ ] |
| P4-04 | Route + web: `POST /organizations/{orgId}/leads/{leadId}/convert`, convert dialog (duplicate warnings, choose create-opportunity yes/no), won-opportunity handoff button; regenerate client | OpenAPI + typecheck green; `test:int` covers convert, convert-twice, convert-disqualified, tenant isolation | [ ] |
| P4-05 | UI strings + verify: en/ar strings, RTL check, e2e lead → convert → opportunity → won journey, CHANGELOG + `PROGRESS.md` | E2E main journey and permission-denied journey pass | [ ] |

> ⚠ SPEC note: SPEC §3.3 / R7 defines conversion as always creating a new Party
> (no linking, no automatic matching) and a second convert failing with
> `CRM_LEAD_ALREADY_CONVERTED` — not idempotent-replay. SPEC §9 defines win as
> creating no Sales document (D-CRM-5 interim: manual handoff). P4-01 / P4-03
> must be re-checked against SPEC at P4 start; see Deviations.

**Gate G4:** a lead converts to exactly one customer with an audit trail; a won
opportunity offers (but never forces) the Sales handoff; CRM works fully with Sales
disabled.

### Phase 5 — Hardening and acceptance · PLAN §9

Dependencies: G4.

| ID | Task | Done when | Status |
|---|---|---|---|
| P5-01 | Reconciliation checks: lead/opportunity counts vs activities, stage-history vs current stage, won amount vs Sales handoff (when Sales active) — as tests and as a nightly invariant job (`docs/FEATURE-TRACKING.md` §4) | Tests green; job documented | [ ] |
| P5-02 | Full verify (new-module Phase 8): `typecheck`, `lint`, `test` green; `pnpm --filter @avuny/books-server test:int` green (test DB up); e2e specs added/extended under `apps/web/e2e/specs` and run; manual pass (create/edit/delete incl. blocking rules, search, tabs, pagination, empty state, forbidden user, Arabic/RTL) | All green with evidence in PROGRESS.md; `AGENTS.md` §6 definition of done fully ticked | [ ] |
| P5-03 | Acceptance: every SPEC AC (§11) has a passing named test; permission matrix, tenant-isolation, and concurrency suites include the CRM routes | AC table in TEST-PLAN.md fully green | [ ] |
| P5-04 | Registry + docs: update `docs/features/REGISTRY.md`, PROGRESS.md, close audit findings this module resolves; post-deploy smoke covers one CRM write path | Rows updated; smoke spec added | [ ] |
| P5-05 | Release notes: CHANGELOG `Unreleased` entry finalised, `PROGRESS.md` closed, PR to `dev` (no self-merge, never to `main`) | PR open with gate evidence linked | [ ] |

**Gate G5:** module status `done` in the registry; all gates G0–G4 evidence linked in
PROGRESS.md.

---

## Decision log

Defaults are already applied in SPEC.md. Confirm each one or change it (and update SPEC.md accordingly). All rows below are **OPEN** — none has been answered yet. Meanings follow SPEC.md §14 (canonical).

| ID | Decision (SPEC §14) | Status | Owner response · date |
|---|---|---|---|
| D-CRM-1 | Pipeline stages: fixed seeded stages, or per-organization configurable stages (`crm_pipeline_stages`)? Safe v1 interim: fixed seeded stages (§5.2); table MUST NOT be created until approved. | OPEN | — |
| D-CRM-2 | Conversion linking: when a Lead converts, always create a new Party, or allow linking to an existing Party? Safe v1 interim: always create a new Party via the Party service; no automatic matching, no linking UI in v1. | OPEN | — |
| D-CRM-3 | Follow-ups: `crm_activities` of type `TASK`, or a separate task / follow-up module? Safe v1 interim: follow-ups are `TASK` activities (§5.4). | OPEN | — |
| D-CRM-4 | Opportunity currency: org base currency only, or any currency with no conversion in v1? Safe v1 interim: store `currency_code` per opportunity, no FX conversion, sums grouped by currency (R4). | OPEN | — |
| D-CRM-5 | Win handoff: manual handoff to Sales, or auto-create a Sales quote/order on win? Safe v1 interim: manual handoff only; a win creates no Sales document (§9). | OPEN | — |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? Safe v1 interim: single `owner_id` per Lead/Opportunity (R5). | OPEN | — |
| D-CRM-7 | Product module: is `crm` a standalone business product module, or part of `sales`? Safe v1 interim: standalone `crm` business module, `dependsOn: ["core"]`, `integratesWith: ["sales"]`, as proposed in PR #226 (not merged); on-dev catalog has no `crm` (INV-CRM-1). | OPEN | — |
| D-CRM-8 | Registry granularity: one `crm` resource, or three resources `lead` / `opportunity` / `crm_activity`? Safe v1 interim: three resources as in SPEC §8, each with `productModule: 'crm'`. | OPEN | — |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? Safe v1 interim: deferred to Party; CRM stores only the Lead contact snapshot (§2.1); no tags / segmentation tables in v1. | **APPROVED 2026-12-02** (Khaled 00:31: contact-person management deferred to Party, no CRM contact directory; tags and segments were covered earlier by the 2026-12-01 19:51 summary) | — |
| D-CRM-10 | Quotations: estimate-only fields in CRM, or a separate sales-quotation module? Safe v1 interim: no quotation fields in CRM; quoting, orders, and invoices live in Sales (§9). | OPEN | — |
| D-CRM-11 | Campaigns / marketing automation and support ticketing: in CRM scope, or planned only? Safe v1 interim: planned only; both out of v1 (§1.2). | OPEN | — |
| D1 | Transaction-capable DB driver is available before CRM multi-row writes are built (lead conversion must be atomic). Purchase-order D1 was resolved on main by audit #13 (Neon WebSocket pool) — confirm the same driver covers CRM, do not assume it | OPEN | — |
| PR-226 | Avuny Modular Multi-Industry Platform spec v0.2 (PR #226, branch `bot-005/modular-multi-industry-platform-spec`, docs-only, not merged) is the CRM product-module authority: CRM is a `business` module, depends on `core`, integrates with `sales`; do not implement the manifest / registry until PR #226 is reviewed or the owner confirms its direction | OPEN | — |
| OWN-1 | Ownership: confirm with Khaled that he is the owner / approver for CRM scope and for D-CRM-1 … D-CRM-11, D1 and PR-226 | OPEN | — |

## Deviations

None yet, except the plan/spec conflicts noted inline above (P2 pipeline stages conditional on D-CRM-1; P4 conversion/handoff vs SPEC §3.3/§9). No deviation from SPEC.md has been made; SPEC.md itself is still proposed and has not been changed.

| # | Date | Section | Deviation | Reason | Approved by |
|---|---|---|---|---|---|
| — | — | — | — | — | — |

## Verification log

Newest first. One row per command run that proves a task, gate or suite. No verification commands have been run yet, except the analysis entry below.

| Date | Task | Command | Result |
|---|---|---|---|
| 2026-11-29 | Reconciliation | Reconciled PROGRESS / TEST-PLAN / IMPLEMENTATION-PLAN against SPEC.md v0.1: task tables rewritten to PLAN P0–P5 (39 tasks, G0–G5); decision log aligned to SPEC D-CRM-1..D-CRM-11; TEST-PLAN test-map rewritten to SPEC AC1–AC14 / R1–R15 | Docs-only; no code written, no tests run, no GitHub branch/file/PR created |
| 2026-11-29 | Analysis (P0) | Read `AGENTS.md` / repo docs, `docs/templates/MODULE-PROGRESS.md`, `docs/modules/party/PROGRESS.md`, `docs/modules/purchase-order/PROGRESS.md`, and `docs/modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md` (PR #226) | Analysis only; no code written, no tests run; this PROGRESS.md drafted as a docs-only local draft by Avuny-Bot-005 |

## Discovery findings (fill during Phase 0)

| # | Task | Question | Finding | Source file |
|---|---|---|---|---|
| — | — | — | — | — |

## Commands (fill in P0)

| Purpose | Command | Notes |
|---|---|---|
| Install | `pnpm install` | Root pnpm workspace |
| contracts: typecheck · lint · test · build | `pnpm --filter @avuny/contracts typecheck && pnpm --filter @avuny/contracts test && pnpm --filter @avuny/contracts build` | Vitest + tsc build |
| db: typecheck · lint | `pnpm --filter @avuny/db typecheck && pnpm --filter @avuny/db build` | No vitest in db |
| db: `drizzle-kit generate` | `pnpm --filter @avuny/db db:generate` | Drizzle Kit SQL generation |
| db: apply migrations to a local empty database | `pnpm --filter @avuny/db db:migrate` | Migrates target db |
| seed | `pnpm --filter @avuny/books-server seed` | Runs seeds |
| server: typecheck · lint · unit | `pnpm --filter @avuny/books-server test` | Hono server suite |
| server: integration | `pnpm --filter @avuny/books-server test:int` | Real app + real test DB |
| Orval generation | `pnpm api:generate` (or `pnpm openapi:generate && pnpm api:generate`) | OpenAPI spec -> Orval client |
| web: typecheck · lint · test | `pnpm --filter @avuny/books-web typecheck && pnpm --filter @avuny/books-web test` | Vite + Vitest |
| web: e2e | `pnpm --filter @avuny/books-web e2e` | Playwright browser suite |

## Acceptance checklist (SPEC §11 — AC1–AC14)

- [ ] AC1 Create a Lead creates no Party
- [ ] AC2 Lead cannot qualify without name + email or phone
- [ ] AC3 Disqualify without reason rejected; with reason succeeds, reason visible
- [ ] AC4 Convert QUALIFIED creates exactly one Party, sets ids, Lead CONVERTED; second convert fails, no second Party
- [ ] AC5 Opportunity cannot be created without `lead_id`; `lead_id` immutable
- [ ] AC6 Win in NEGOTIATION requires converted Party
- [ ] AC7 Lose requires reason; LOST reopens, WON does not
- [ ] AC8 Generic PATCH status/stage rejected; only lifecycle endpoints change status/stage
- [ ] AC9 Activity exactly one parent; TASK requires `due_at`; completing TASK does not change parent
- [ ] AC10 Money `bigint` minor units; sums grouped by currency
- [ ] AC11 Tenant isolation: org A cannot access org B's CRM rows (404 / empty)
- [ ] AC12 CRM disabled rejects writes, data retained, re-enable restores state
- [ ] AC13 Sales disabled: full CRM flow works, no Sales document created
- [ ] AC14 Every transition audited, metadata ids/field names only
