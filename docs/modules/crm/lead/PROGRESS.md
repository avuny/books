# PROGRESS — CRM Lead split

> **Status 2026-12-05:** Lead (#236): shipped to `dev` via #244, #246, #249, #251. The task table below was not re-ticked; see `apps/server/src/api/modules/lead/lead.todo.md` and `apps/web/src/features/lead-module/lead.todo.md` for completed tasks.

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v0.1 · 2026-11-29 · Status: Proposed |
| Issue | [#236](https://github.com/avuny/books/issues/236) — implementation tracker |
| Plan | [`IMPLEMENTATION-PLAN.md`](./IMPLEMENTATION-PLAN.md) · 2026-11-29 · Status: Proposed |
| Test plan | [`TEST-PLAN.md`](./TEST-PLAN.md) · reconciled to SPEC v0.1 (LEAD-AC1–LEAD-AC8, LEAD-R1–LEAD-R10) 2026-11-29 |
| Canonical source | [`../../books-bot-005/crm/SPEC.md`](../../books-bot-005/crm/SPEC.md) v0.1 (526 lines) |
| Shared CRM rules | [`../README.md`](../README.md) |
| Last updated | 2026-11-29 |
| Current phase | **Phase 0 — Discovery and decisions** |
| Tasks done | 0 / 19 |
| Gates passed | 0 / 6 |

> Docs-only so far. No code has been written for Leads. The spec is proposed, not
> approved, and this file is a tracker for the work in `docs/modules/crm/lead/`.
> It is drafted by Avuny-Bot-005 as a local draft; it is not yet a GitHub
> branch, file, or PR.
>
> Task structure: the tasks below are the IMPLEMENTATION-PLAN.md Lead tasks
> exactly (LP0-01..04, LP1-01..03, LP2-01..04, LP3-01..03, LP4-01..02,
> LP5-01..03 = 19 tasks, gates LG0–LG5) — **not** the flat CRM 39-task table.
> The decision log follows SPEC.md §14 (D-CRM-2, D-CRM-6, D-CRM-9 lead-specific;
> D-CRM-7/8 context-only). Where the plan and the spec disagree, the spec wins —
> see Deviations.

## How to use this file

**Resume protocol (every session).** 1) Read the `AGENTS.md` files, SPEC.md §0–§3
and the SPEC section of the current phase. 2) Read this file top to bottom.
3) Continue at **Next action**.

**While working**

- Tick a task only when its *done when* is true **and** evidence is recorded
  (command + result, or file list) in the Verification log.
- After every task update *Tasks done*, *Gates passed*, *Last updated*, the
  Status board and **Next action**.
- A phase is complete only when its gate (LG#) is fully ticked. Do not start
  the next phase before.
- Record every decision, deviation and blocker below. Never silently change
  SPEC.md; propose changes under *Deviations*.
- Never tick a test group as written or passing without running it.
- Leads reuse the Party module for customer identity (`assertActiveRole`,
  customer role). Do not create a separate Customer identity module or
  duplicate Party tables. See Decision log D-CRM-2.
- CRM is a `business` product module in the Avuny Modular Multi-Industry
  Platform spec v0.2 (PR #226, not merged). Its manifest, registry entry and
  `productModule: crm` follow that spec once PR #226 is decided — see
  `../README.md` and Decision log PR-226.

Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action

> **LP0-01 … LP0-04** — Complete the SPEC §13 repository checks (Lead part),
> resolve **D-CRM-2, D-CRM-6, D-CRM-9** (SPEC §14, all OPEN) and the §6.4 open
> points (`qualify:lead` / `convert:lead` vs `update:lead`; `DELETE` soft-delete
> route convention; whether a `markContacted` endpoint is needed), and map the
> LEAD acceptance criteria into TEST-PLAN.md. Confirm ownership with Khaled
> (owner / approver for CRM scope and for D-CRM-1 … D-CRM-11).
> Do not start Phase 1 until LG0 is ticked.

## Status board

| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 0 | Discovery and decisions | 0 / 4 | LG0 | not started |
| 1 | Contracts, database, registry | 0 / 3 | LG1 | not started |
| 2 | Server: Leads | 0 / 4 | LG2 | not started |
| 3 | Web: Leads | 0 / 3 | LG3 | not started |
| 4 | Reporting, disable, Sales-disabled | 0 / 2 | LG4 | not started |
| 5 | Hardening and acceptance | 0 / 3 | LG5 | not started |
| **Total** | | **0 / 19** | | |

---

## Tasks

### Phase 0 — Discovery and decisions · SPEC §12 (P0), PLAN §4

| ID | Task | Done when | Status |
|---|---|---|---|
| LP0-01 | Complete the SPEC §13 repository checks (Lead part): Party module capability/role API, `MODULES` registry shape, `organizations.modules_version` / `module.crm` entitlement, existing `lead` names in code and locales | Each item answered in the PROGRESS decision log with file references; no answer inferred from a table name | [ ] |
| LP0-02 | Confirm SPEC §6.1 (route prefix), the permission-enum mechanism (Party A2 pattern), and the module-registration path (INV-LEAD-1) | A verification note in PROGRESS.md; SPEC §6.1 updated if the repo differs | [ ] |
| LP0-03 | Resolve D-CRM-2, D-CRM-6, D-CRM-9 (§3) and the §6.4 open points (`qualify:lead` / `convert:lead` vs `update:lead`; `DELETE` soft-delete route convention; whether a `markContacted` endpoint is needed) | All recorded as `decided` with rationale, or deferred with owner + date | [ ] |
| LP0-04 | Write this split's `SPEC.md` from `docs/templates/MODULE-SPEC.md` (Lead §§0–14), map SPEC acceptance criteria into `TEST-PLAN.md` | SPEC reviewed against the canonical SPEC; every LEAD-AC maps to a TEST-PLAN row | [ ] |

**Gate LG0:** LP0-01..LP0-04 done; D-CRM-2, D-CRM-6, D-CRM-9 decided; SPEC §§1–3 read by the
implementing agent and signed off in PROGRESS.md.

### Phase 1 — Contracts, database, registry · PLAN §5

| ID | Task | Done when | Status |
|---|---|---|---|
| LP1-01 | Contracts: lead constants, error codes (`CRM_LEAD_NOT_FOUND`, `CRM_LEAD_ALREADY_CONVERTED`, `CRM_CONVERSION_REQUIRES_QUALIFIED`, `CRM_DISQUALIFY_REASON_REQUIRED`, …), Zod schemas (`CreateLeadSchema`, `LeadDtoSchema`), locales en/ar | Contracts build; locale parity script passes with `--errors` | [ ] |
| LP1-02 | Registry: product module `crm` + resource `lead` in `packages/contracts/src/modules/registry.ts`; `productModule: "crm"` on every lead resource entry | `getCatalog([…, "crm"])` returns lead permissions, activity-log actions, sidebar nodes, route ownership; `validate:modules` passes | [ ] |
| LP1-03 | DB: `crm_leads` table + migration (fields per SPEC §5: contact/company name, email, phone, source, status, owner, `converted_party_id` nullable soft ref, `organization_id`, timestamps) | Migration applies cleanly; tenant-scoped indexes present; no CRM columns added to shared contacts; no other CRM table created | [ ] |

**Gate LG1:** Lead contracts + migration + registry green; `validate:modules` (if present) passes.

### Phase 2 — Server: Leads · PLAN §6

| ID | Task | Done when | Status |
|---|---|---|---|
| LP2-01 | Service: lead repository, mapper, errors/error-map, permissions, service (`create/get/list/update/delete`, status transitions) + unit tests | Service unit tests green for forbidden / not-found / happy path; LEAD-R2/R3/R4/R7 covered | [ ] |
| LP2-02 | Lifecycle: `qualifyLead`, `disqualifyLead`, `convertLead` (via Party service), `reopenLead`; audit entries (LEAD-R10) | LEAD-AC1–LEAD-AC4 pass in integration tests | [ ] |
| LP2-03 | RBAC: catalog entry, `SYSTEM_ROLES` update, `labels.resources.lead` + actions in both locales; API routes list/get/create/update/delete + qualify/disqualify/convert/reopen under `/organizations/{orgId}/crm/leads`, `requireModule("crm")` + permission gate, regenerate client (`pnpm codegen`, `pnpm api:generate`) | OpenAPI shows each `operationId`; typecheck green; web `@/api` exports `useLeadList`, `useCreateLead`, …; `canAccess` covered by a test for allow, deny, and no-statement | [ ] |
| LP2-04 | Route integration tests: one `lead.routes.int.test.ts` driving the real app against the test DB (create → read → update → delete, qualify/disqualify/convert/reopen, 401, 403, tenant isolation, every DB-decided conflict, 422) | `pnpm --filter @avuny/books-server test:int` green; file covers every lead route and every `ErrorCode` the lead routes can return | [ ] |

**Gate LG2:** LEAD-AC1–LEAD-AC4, LEAD-R7 (lead part of global AC8), LEAD-AC5 (lead part) green.

### Phase 3 — Web: Leads · PLAN §7

| ID | Task | Done when | Status |
|---|---|---|---|
| LP3-01 | Web: lead list (status tabs + search, status/owner/source filters), details, create/edit dialog, disqualify reason dialog, delete confirm; `@/api` imported only in `lead-api.ts`; no `useTranslation` in pure views | Vitest passes; list → details → back works; forbidden user sees hidden buttons and server 403 | [ ] |
| LP3-02 | Web: convert dialog (SPEC §7) reusing the Party picker/display component for the preview only — no linking UI — plus the Sales-disabled degraded notice | E2E convert flow passes; convert shows the Party to be created and that conversion cannot be undone | [ ] |
| LP3-03 | UI strings + routes + verify: web string map en + ar, route tree regenerates, nav entry, Arabic/RTL check, `CHANGELOG.md` `Unreleased` entry | Parity script passes; no hard-coded strings (`grep -rn '>[A-Z][a-z]' features/lead-module` smoke test); Phase 8 verify green | [ ] |

**Gate LG3:** Lead web flows work end to end against the real API; RTL checked.

### Phase 4 — Reporting, disable, Sales-disabled · PLAN §8

| ID | Task | Done when | Status |
|---|---|---|---|
| LP4-01 | Reporting: lead conversion rate (`CONVERTED / (CONVERTED + DISQUALIFIED)`, by source and period, SPEC §10), org-scoped and permission-gated (`list:lead`) | Report matches live `crm_leads` counts in tests | [ ] |
| LP4-02 | Disable/suspend behaviour (SPEC §3.4) and Sales-disabled flow (LEAD-AC7): Lead writes rejected while disabled, data retained, re-enable restores state; full Lead flow (create → qualify → convert) works with Sales disabled and creates no Sales document | LEAD-AC6, LEAD-AC7 green; audit-trail visibility verified (LEAD-AC8 end to end) | [ ] |

**Gate LG4:** LEAD-AC6, LEAD-AC7 green; LEAD-AC8 verified end to end.

### Phase 5 — Hardening and acceptance · PLAN §9

| ID | Task | Done when | Status |
|---|---|---|---|
| LP5-01 | Full verify (new-module Phase 8): `typecheck`, `lint`, `test` green; `pnpm --filter @avuny/books-server test:int` green (test DB up); e2e specs added/extended under `apps/web/e2e/specs` and run; manual pass (create/edit/delete incl. blocking rules, search, tabs, pagination, empty state, forbidden user, Arabic/RTL) | All green with evidence in PROGRESS.md; `AGENTS.md` §6 definition of done fully ticked | [ ] |
| LP5-02 | Acceptance: every LEAD-AC has a passing named test; permission matrix, tenant-isolation, and concurrency suites include the Lead routes; `TEST-PLAN.md` complete | LEAD-AC1–LEAD-AC8 all green | [ ] |
| LP5-03 | Registry + docs + release notes: update `docs/features/REGISTRY.md`, PROGRESS.md; post-deploy smoke covers one Lead write path; CHANGELOG `Unreleased` entry finalised; PR to `dev` (no self-merge, never to `main`) | PR open with gate evidence linked | [ ] |

**Gate LG5:** Lead slice status `done` in the registry; all gates LG0–LG4 evidence linked in
PROGRESS.md.

---

## Decision log

Defaults are already applied in SPEC.md. Confirm each one or change it (and update SPEC.md accordingly). All rows below are **OPEN** — none has been answered yet. Meanings follow SPEC.md §14 (canonical).

| ID | Decision (SPEC §14) | Status | Owner response · date |
|---|---|---|---|
| D-CRM-2 | Conversion linking: when a Lead converts, always create a new Party, or allow linking to an existing Party? Safe v1 interim: always create a new Party via the Party service; no automatic matching, no linking UI in v1. | OPEN | — |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? Safe v1 interim: single `owner_id` per Lead (LEAD-R3). Team assignment is out of v1. | OPEN | — |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? Safe v1 interim: deferred to Party; CRM stores only the Lead contact snapshot (§2.1); no tags / segmentation tables in v1. | **APPROVED 2026-12-02** (Khaled 00:31: contact-person management deferred to Party, no CRM contact directory; tags and segments were covered earlier by the 2026-12-01 19:51 summary) | — |
| D-CRM-7 | Product module: standalone `crm` business module, or part of `sales`? Context only — see `../README.md`; not decided in this split. | OPEN | — |
| D-CRM-8 | Registry granularity: one `crm` resource, or three resources `lead` / `opportunity` / `crm_activity`? Context only — see `../README.md`; not decided in this split. | OPEN | — |
| D1 | Transaction-capable DB driver is available before CRM multi-row writes are built (lead conversion must be atomic). Confirm the same driver covers Leads, do not assume it. (Carried from the flat CRM PROGRESS.md; see TEST-PLAN.md rollback caveat.) | OPEN | — |
| PR-226 | Avuny Modular Multi-Industry Platform spec v0.2 (PR #226, branch `bot-005/modular-multi-industry-platform-spec`, docs-only, not merged) is the CRM product-module authority: CRM is a `business` module, depends on `core`, integrates with `sales`; do not implement the manifest / registry until PR #226 is reviewed or the owner confirms its direction | OPEN | — |
| OWN-1 | Ownership: confirm with Khaled that he is the owner / approver for CRM scope and for D-CRM-1 … D-CRM-11, D1 and PR-226 | OPEN | — |

## Deviations

None yet, except the open points noted in SPEC.md §6.4 (proposed `qualify:lead` /
`convert:lead` vs canonical `update:lead`; `DELETE` soft-delete route convention;
whether a `markContacted` endpoint is needed). No deviation from the canonical
SPEC.md has been made; the canonical SPEC is still proposed and has not been changed.

| # | Date | Section | Deviation | Reason | Approved by |
|---|---|---|---|---|---|
| — | — | — | — | — | — |

## Verification log

Newest first. One row per command run that proves a task, gate or suite. No verification commands have been run yet, except the drafting entry below.

| Date | Task | Command | Result |
|---|---|---|---|
| 2026-11-29 | Drafting (P0) | Drafted this split's SPEC.md, IMPLEMENTATION-PLAN.md, PROGRESS.md, TEST-PLAN.md from canonical CRM SPEC v0.1 (526 lines), IMPLEMENTATION-PLAN.md, PROGRESS.md, TEST-PLAN.md, and `docs/templates/MODULE-SPEC.md` / `TEST-PLAN.md` (dev) | Docs-only; no code written, no tests run, no GitHub branch/file/PR created |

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

## Acceptance checklist (SPEC §11 — LEAD-AC1–LEAD-AC8)

- [ ] LEAD-AC1 Create a Lead creates no Party
- [ ] LEAD-AC2 Lead cannot qualify without name + email or phone
- [ ] LEAD-AC3 Disqualify without reason rejected; with reason succeeds, reason visible
- [ ] LEAD-AC4 Convert QUALIFIED creates exactly one Party, sets ids, Lead CONVERTED; second convert fails, no second Party
- [ ] LEAD-AC5 Tenant isolation: org A cannot access org B's Leads (404 / empty)
- [ ] LEAD-AC6 CRM disabled rejects writes, data retained, re-enable restores state
- [ ] LEAD-AC7 Sales disabled: Lead flow (create → qualify → convert) works, no Sales document created
- [ ] LEAD-AC8 Every Lead transition audited, metadata ids/field names only
