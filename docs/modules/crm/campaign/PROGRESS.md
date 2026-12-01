# PROGRESS — Campaigns (attribution + reporting only)

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v1.0 · 2026-12-01 · Status: Proposed |
| Issue | [#240](https://github.com/avuny/books/issues/240) — implementation tracker |
| Plan | [`IMPLEMENTATION-PLAN.md`](./IMPLEMENTATION-PLAN.md) · 2026-12-01 · Status: Proposed |
| Test plan | [`TEST-PLAN.md`](./TEST-PLAN.md) · reconciled to SPEC v1.0 (CAM-AC1–CAM-AC8, CAM-R1–CAM-R9) 2026-12-01 |
| Canonical spec | [`../crm/SPEC.md`](../crm/SPEC.md) · Status: Proposed |
| Shared rules | [`../README.md`](../README.md) — referenced, not copied |
| Last updated | 2026-12-01 |
| Current phase | **CAM-P0 — Decisions and verification** |
| Tasks done | 0 / 15 |
| Gates passed | 0 / 6 |

> Docs-only so far. No code has been written for Campaigns. The spec is
> proposed, not approved, and this file is a tracker for the work in
> `crm-split/campaign/`.
>
> Task structure: the IMPLEMENTATION-PLAN.md campaign tasks exactly
> (CAM-P0-01..03, CAM-P1-01..03, CAM-P2-01..03, CAM-P3-01..02,
> CAM-P4-01..02, CAM-P5-01..02 = 15 tasks, gates CAM-G0–CAM-G5), and the
> decision log follows SPEC.md §14 (D-CRM-11a APPROVED, D-CRM-11b /
> D-CRM-9 / D-CRM-10 OPEN). Where the plan and the spec disagree, the
> canonical CRM spec wins — see Deviations.

## How to use this file

**Resume protocol (every session).** 1) Read the `AGENTS.md` files, SPEC.md
§0–§3 and the SPEC section of the current phase. 2) Read this file top to
bottom. 3) Continue at **Next action**.

**While working**

- Tick a task only when its *done when* is true **and** evidence is recorded
  (command + result, or file list) in the Verification log.
- After every task update *Tasks done*, *Gates passed*, *Last updated*, the
  Status board and **Next action**.
- A phase is complete only when its gate (CAM-G#) is fully ticked. Do not
  start the next phase before.
- Record every decision, deviation and blocker below. Never silently change
  SPEC.md; propose changes under *Deviations*.
- Never tick a test group as written or passing without running it.
- Campaigns reuse the Party module for customer identity
  (`assertActiveRole`, customer role) via the Party service only. Do not
  create a separate Customer identity module or duplicate Party tables.
  See Decision log D-CRM-9.
- Campaigns are part of the `crm` business product module in the Avuny
  Modular Multi-Industry Platform spec v0.2 (PR #226, merged 2026-11-29).
  Its manifest, registry entry and `productModule: crm` follow that spec.

Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action

> **CAM-P0-01 … CAM-P0-03** — Record **D-CRM-11a (APPROVED), D-CRM-11b,
> D-CRM-9, D-CRM-10 (OPEN)** (SPEC §14), complete the SPEC §13 repository
> checks for campaigns (route prefix, permission-registry mechanism,
> module gate, Party service surface for converted-Party resolution, Lead
> service surface for the attribution hook, audit mechanism), and map the
> SPEC acceptance criteria CAM-AC1–CAM-AC8 into TEST-PLAN.md. Do not start
> CAM-P1 until CAM-G0 is ticked.

## Status board

| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| CAM-P0 | Decisions and verification | 0 / 3 | CAM-G0 | not started |
| CAM-P1 | Contracts, database, registry | 0 / 3 | CAM-G1 | not started |
| CAM-P2 | Server: campaigns, recipients, attribution | 0 / 3 | CAM-G2 | not started |
| CAM-P3 | Web: campaign list, detail, recipients | 0 / 2 | CAM-G3 | not started |
| CAM-P4 | Reporting, disable, Sales-disabled hardening | 0 / 2 | CAM-G4 | not started |
| CAM-P5 | Hardening and acceptance | 0 / 2 | CAM-G5 | not started |
| **Total** | | **0 / 15** | | |

---

## Tasks

### CAM-P0 — Decisions and verification · SPEC §12 (CAM-P0), PLAN §4

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P0-01 | Record D-CRM-11a (APPROVED 2026-12-01), D-CRM-11b, D-CRM-9, D-CRM-10 (OPEN) in `PROGRESS.md`; confirm the interim for each (SPEC §14) with the product owner | Decisions table filled, interims confirmed | [ ] |
| CAM-P0-02 | Complete the SPEC §13 repository checks for campaigns: `crm` module registration + permission-registry mechanism, route prefix (§6.1 ⚠ verify), module gate, Party service surface for converted-Party resolution, Lead service surface for the attribution hook (§6.4), audit mechanism | Each item answered in the decision log with file references; no answer inferred from a table name | [ ] |
| CAM-P0-03 | Create this folder's `PROGRESS.md` and `TEST-PLAN.md` skeletons; map SPEC acceptance criteria CAM-AC1–CAM-AC8 into TEST-PLAN.md | Files exist; TEST-PLAN.md has one row per CAM-AC | [ ] |

**Gate CAM-G0:** CAM-P0-01..CAM-P0-03 done; campaign decisions recorded;
SPEC §§1–3 read by the implementing agent and signed off in PROGRESS.md.

### CAM-P1 — Contracts, database, registry · PLAN §5

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P1-01 | Contracts: campaign constants, error codes (`CRM_CAMPAIGN_NOT_FOUND`, `CRM_CAMPAIGN_NOT_ATTRIBUTABLE`, `CRM_CAMPAIGN_RECIPIENT_REQUIRED`, `CRM_CAMPAIGN_RECIPIENT_INVALID`, `CRM_CAMPAIGN_RECIPIENT_DUPLICATE`, `CRM_CAMPAIGN_FROZEN`, `CRM_CAMPAIGN_COST_INVALID`, …), Zod schemas (`CreateCampaignSchema`, `CampaignDtoSchema`, `AddRecipientSchema`, `CampaignReportSchema`), locales en/ar | Contracts build; locale parity script passes with `--errors` | [ ] |
| CAM-P1-02 | DB: `crm_campaigns` + `crm_campaign_recipients` tables + migration (fields per SPEC §5: `name`, `channel`, `status`, `start_date` / `end_date` with CHECK, `cost_minor` bigint + `currency_code` with CHECK, `owner_id`, `organization_id`, timestamps, `deleted_at`; recipient XOR CHECK + unique enrolment indexes; nullable `campaign_id` on `crm_leads` with index) | Migration applies cleanly; tenant-scoped indexes present; no send / tracking / segment / suppression table is created | [ ] |
| CAM-P1-03 | Registry: resource `campaign` in `packages/contracts/src/modules/registry.ts`; `productModule: "crm"` on the entry; default role grants drafted (§8) | `getCatalog([…, "crm"])` returns campaign permissions; `validate:modules` passes | [ ] |

**Gate CAM-G1:** contracts + migration + registry green; `validate:modules`
(if present) passes.

### CAM-P2 — Server: campaigns, recipients, attribution · PLAN §6

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P2-01 | Service: campaign CRUD (six methods, SPEC §6.2) + lifecycle `activateCampaign`, `completeCampaign`, `cancelCampaign` (§6.3) + recipients `listRecipients` / `addRecipient` / `removeRecipient` + `getCampaignReport` (§10) + unit tests; audit entries (CAM-R9) | Unit tests green for CAM-R2/R3/R5/R8/R9: forbidden / not-found / invalid-transition / happy path | [ ] |
| CAM-P2-02 | Routes: list/get/create/update/delete + `POST …/activate`, `…/complete`, `…/cancel` + recipients list/add/remove + `GET …/campaigns/{id}/report` (§6.1, §10); regenerate client (`pnpm codegen`, `pnpm api:generate`) | OpenAPI `operationId`s present; typecheck green; CAM-AC1–AC4 pass in integration tests | [ ] |
| CAM-P2-03 | Attribution hook: lead creation accepts optional `campaign_id` (same-org, `DRAFT` / `ACTIVE` only, else `CRM_CAMPAIGN_NOT_ATTRIBUTABLE` 409); lead update rejects `campaign_id` (`CRM_INVALID_TRANSITION` 409); conversion does not touch `campaign_id` | CAM-AC2 green in unit + integration tests; no other write path sets `campaign_id` | [ ] |

**Gate CAM-G2:** a campaign can be created, activated, enrolled,
attributed to, completed and reported on; no campaign action works when
its campaign belongs to another organization; CAM-AC1–AC4 green.

> ⚠ SPEC note: there is **no send endpoint** in v1 (CAM-R4). Do not add
> `POST …/send`, a schedule endpoint, or any tracking-event endpoint.
> Do not add a send / tracking / segment / suppression table.

### CAM-P3 — Web: campaign list, detail, recipients · PLAN §7

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P3-01 | Web: campaign list + detail, status lifecycle buttons (only legal moves), recipient list with add/remove, report section, Lead attribution display + campaign picker on Lead create | List, detail and recipients work against the real API; forbidden user blocked server-side | [ ] |
| CAM-P3-02 | UI strings + routes + verify: en/ar strings, routes `crm/campaigns/{index,$campaignId}.tsx`, nav entry, RTL check, CHANGELOG + tracking checklist | Parity script passes; Phase 8 verify green | [ ] |

**Gate CAM-G3:** campaign list, detail, recipients and report work
against the real API; lifecycle buttons call the lifecycle endpoints; a
Lead attributed to a campaign shows it, and the picker is hidden once a
Lead has a `campaign_id`.

### CAM-P4 — Reporting, disable, Sales-disabled hardening · PLAN §8

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P4-01 | Reporting (§10) + audit-trail visibility: per-campaign report (leads sourced, converted leads, won opportunities, revenue grouped by currency, cost side by side, no ROI) | Revenue sums grouped by currency in tests; CAM-AC4 verified end to end; recipients are never counted as sourced leads | [ ] |
| CAM-P4-02 | Disable/suspend behaviour (§3.4), Sales-disabled flow: writes rejected with `CRM_MODULE_DISABLED` while disabled; full campaign flow works with Sales disabled and creates no Sales document | CAM-AC6, CAM-AC7 green | [ ] |

**Gate CAM-G4:** CAM-AC4, CAM-AC6, CAM-AC7 green; no campaign action
creates a Sales document.

### CAM-P5 — Hardening and acceptance · PLAN §9

| ID | Task | Done when | Status |
|---|---|---|---|
| CAM-P5-01 | Full verify (new-module Phase 8): `typecheck`, `lint`, `test` green; `pnpm --filter @avuny/books-server test:int` green (test DB up); e2e specs run; manual pass (create/edit/delete incl. blocking rules, search, tabs, pagination, empty state, forbidden user, Arabic/RTL) | All green with evidence in PROGRESS.md; `AGENTS.md` §6 definition of done fully ticked | [ ] |
| CAM-P5-02 | Acceptance: every SPEC CAM-AC (§11) has a passing named test; permission matrix, tenant-isolation, and first-touch attribution suites include the campaign routes; `TEST-PLAN.md` complete | CAM-AC1–AC8 all green | [ ] |

**Gate CAM-G5:** CAM-AC1–AC8 green; all gates CAM-G0–CAM-G4 evidence
linked in PROGRESS.md.

---

## Decision log

Defaults are already applied in SPEC.md. Confirm each one or change it (and
update SPEC.md accordingly). Campaign decisions only; decisions owned by
other splits (D-CRM-1 pipeline stages, D-CRM-2 conversion linking, D-CRM-3
follow-ups, D-CRM-4 currency, D-CRM-5 win handoff, D-CRM-6 ownership,
D-CRM-7 product-module shape, D-CRM-8 registry granularity) are NOT listed
here — see the canonical SPEC §14 and `../README.md` §4.

| ID | Decision (SPEC §14) | Status | Owner response · date |
|---|---|---|---|
| D-CRM-11a | Campaigns / marketing automation: in CRM scope, narrowly (attribution + reporting only, no sending)? | **APPROVED 2026-12-01** | Owner: yes, narrowly — named use case is which campaigns bring in leads that convert and what revenue they produce, reporting only. Nothing else depends on it. |
| D-CRM-11b | Support ticketing: in CRM scope, or planned only? | OPEN | Owner 2026-12-01: campaigns only; split D-CRM-11 so closing the campaign half does not drag in a ticketing build that has no spec. |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? Safe v1 interim: static recipient lists only (CAM-R3); no segment engine in v1. | OPEN | Owner 2026-12-01: defaults accepted — static lists, D-CRM-9 stays OPEN. |
| D-CRM-10 | Quotations: estimate-only fields in CRM, or a separate sales-quotation module? Safe v1 interim: no quotation fields in CRM; campaign-attributed revenue is reporting-only (CAM-R7). | OPEN | Owner 2026-12-01: defaults accepted — revenue reporting-only, D-CRM-10 stays OPEN. |

## Deviations

None yet.

| # | Date | Section | Deviation | Reason | Approved by |
|---|---|---|---|---|---|
| — | — | — | — | — | — |

## Verification log

Newest first. One row per command run that proves a task, gate or suite. No
verification commands have been run yet.

| Date | Task | Command | Result |
|---|---|---|---|
| 2026-12-01 | Draft | Promoted campaign SPEC v0.1 (Planned) to v1.0 (Proposed) + wrote IMPLEMENTATION-PLAN.md, PROGRESS.md, TEST-PLAN.md from owner decisions recorded 2026-12-01 (issue #240) | Docs-only; no code written, no tests run |

## Discovery findings (fill during CAM-P0)

| # | Task | Question | Finding | Source file |
|---|---|---|---|---|
| — | — | — | — | — |

## Commands (fill in CAM-P0)

| Purpose | Command | Notes |
|---|---|---|
| Install | `pnpm install` | Root pnpm workspace |
| contracts: typecheck · lint · test · build | `pnpm --filter @avuny/contracts typecheck && pnpm --filter @avuny/contracts test && pnpm --filter @avuny/contracts build` | Vitest + tsc build |
| db: typecheck · lint | `pnpm --filter @avuny/db typecheck && pnpm --filter @avuny/db build` | No vitest in db |
| db: `drizzle-kit generate` | `pnpm --filter @avuny/db db:generate` | Drizzle Kit SQL generation |
| db: apply migrations to a local empty database | `pnpm --filter @avuny/db db:migrate` | Migrates target db |
| server: typecheck · lint · unit | `pnpm --filter @avuny/books-server test` | Hono server suite |
| server: integration | `pnpm --filter @avuny/books-server test:int` | Real app + real test DB |
| Orval generation | `pnpm api:generate` (or `pnpm openapi:generate && pnpm api:generate`) | OpenAPI spec -> Orval client |
| web: typecheck · lint · test | `pnpm --filter @avuny/books-web typecheck && pnpm --filter @avuny/books-web test` | Vite + Vitest |
| web: e2e | `pnpm --filter @avuny/books-web e2e` | Playwright browser suite |

## Acceptance checklist (SPEC §11 — CAM-AC1–CAM-AC8)

- [ ] CAM-AC1 Campaign created in `DRAFT`; no send, no enrolment, no Party write on creation (CAM-R4)
- [ ] CAM-AC2 First-touch attribution: set at creation, never overwritten, update rejected, unattributed stays NULL, attribution to `COMPLETED` / `CANCELLED` rejected (CAM-R2)
- [ ] CAM-AC3 Static recipient list: enrol a Lead or a converted Party, exactly one addressee; duplicate rejected; snapshot not re-resolved (CAM-R3)
- [ ] CAM-AC4 Reporting-only revenue: report shows leads sourced, converted, won, revenue grouped by currency; no Sales document created (CAM-R7)
- [ ] CAM-AC5 Tenant isolation: org A cannot access org B's campaigns (404 / empty) (CAM-R1)
- [ ] CAM-AC6 CRM disabled rejects writes, data retained, re-enable restores state (CAM-R6)
- [ ] CAM-AC7 Sales disabled: full campaign flow works, no Sales document created (§9)
- [ ] CAM-AC8 Every mutation audited, metadata ids/field names only (CAM-R9)
