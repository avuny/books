# Implementation plan — CRM Lead split (Leads only)

> Source spec: [`SPEC.md`](./SPEC.md) v0.1 · 2026-11-29 · Status: Proposed
> (Lead slice of the canonical CRM [`SPEC.md`](../../books-bot-005/crm/SPEC.md) v0.1;
> canonical tasks P0–P5, 39 tasks total, of which this split carries the Lead subset only.)
> Shared CRM rules: [`../README.md`](../README.md).
> **The canonical spec wins over this plan; log any deviation in [`PROGRESS.md`](./PROGRESS.md).**
> Progress and resume point: [`PROGRESS.md`](./PROGRESS.md). Tests: [`TEST-PLAN.md`](./TEST-PLAN.md).
> Depends on: Party / shared contacts (core), `organizations` + membership, entitlements
> (`module.crm` feature key). Integrates with (optional): Sales — Lead code never imports
> Sales internals; the Lead flow MUST work with Sales disabled (LEAD-AC7).
> Status: proposed · Owner: Avuny-Bot-005 · Date: 29 Nov 2026

## 1. What the Lead split is — and is not

The Lead split owns the pre-customer prospect: who a prospect is, whether they
qualify, and the one-way conversion into a Party customer. It does **not** own
opportunities, pipeline stages, or win/lose (`../deal/`); activities and
follow-ups (`../activity/`); quoting, orders, or invoices (Sales); or any
accounting or inventory effect (see `../README.md`).

Resources in scope:

| Resource | Owns | Must not own |
|---|---|---|
| `lead` | Prospect record, contact snapshot, source, status, qualification, owner, conversion | The person's master identity — reuse Party / shared contacts |
| `lead` conversion | `QUALIFIED` → `CONVERTED`, exactly one Party with `CUSTOMER` role, `converted_party_id` | Automatic matching/linking to existing Parties; a second Party on re-convert |

Out of scope for this plan: marketing campaigns / bulk email, lead scoring
models, telephony / email-provider integrations, customer portal, contact
persons / tags / segmentation (D-CRM-9, deferred to Party), team assignment
(D-CRM-6), and any industry-specific CRM flavour.

## 2. How an agent executes this plan

1. Read root `AGENTS.md`, `.agents/workflows/new-module.md`, then SPEC sections 1 to 3.
   Do the new-module phases **in order** (Phase 0 Clarify → 1 Contracts → 2 Backend core →
   3 RBAC → 4 API routes → 4b Route integration tests → 5 Web feature → 6 UI strings →
   7 Routes → 8 Verify); each phase ends with a gate. A phase ends only when its gate
   is fully ticked with evidence.
2. Phase 0 first: answer every "Repository checks before implementation" item in the SPEC
   (§13) by reading the code, and record results in the PROGRESS decision log. Do not infer
   from table names. Resolve the Lead decisions D-CRM-2, D-CRM-6, D-CRM-9 (§3) — they block Phase 1.
3. Then Phases P1 to P5 in order. Within a phase, do the new-module sub-phases in order
   for the `lead` resource (contracts → db → service → RBAC → routes → route tests → web →
   strings → routes → verify); do not start web work before the route gate is green.
4. Every task: contracts first (`packages/contracts`), then db migration (append-only),
   server, `pnpm codegen` and `pnpm api:generate`, then web. Copy in locales (en, ar).
   Follow `.agents/rules/*` and the canonical module pattern in
   `apps/server/src/api/modules/party` (routes, deps, error maps).
5. Tests follow `docs/TESTING-PLAN.md` section 4. `TEST-PLAN.md` maps each LEAD-AC /
   LEAD-R to tests; the global AC table it mirrors is canonical SPEC §11.
6. **Commit per task** (`docs/GIT.md`, Conventional Commits, e.g.
   `feat(crm): add lead contracts`, `feat(crm): add lead conversion`).
   Push to a **feature branch off `dev`** (e.g. `bot-005/crm-leads-p1`).
   **Never merge to `main`. No self-merge** (see `docs/no-self-merge`, PR #190):
   open a PR to `dev` and wait for review.
7. Add a `CHANGELOG.md` entry under `Unreleased` for every user-visible change.
8. Money: Leads carry no money fields. Every tenant row carries non-null
   `organization_id`; every route is org-scoped (`/organizations/{orgId}/...`);
   services return `Result` (`ok` / `fail`); errors are `UPPER_SNAKE` codes in
   `@avuny/contracts` (canonical `CRM_LEAD_*`, SPEC §6.5).

## 3. Open decisions — Phase 0 blockers (Lead only)

These are **blockers for Phase 1**. Do not start P1 with any of them `open`.
(D-CRM-7/8 are shared product/registry context — see `../README.md`, not decided here.
D-CRM-1, D-CRM-3, D-CRM-4, D-CRM-5, D-CRM-10, D-CRM-11 belong to the companion splits.)

| ID | Decision | Recommendation (record the final choice in PROGRESS.md) |
|---|---|---|
| D-CRM-2 | Conversion linking: when a Lead converts, always create a new Party, or allow linking to an existing Party? | Always create a new Party via the Party service; no automatic matching, no linking UI in v1 (Party SPEC §2.2, SPEC §3.3). |
| D-CRM-6 | Ownership: single owner per record, or team / round-robin assignment? | Single `owner_id` per Lead (LEAD-R3). Team assignment is out of v1. |
| D-CRM-9 | Contact persons, tags, and segmentation: in CRM, or deferred to Party? | Deferred to Party. CRM stores only the Lead contact snapshot; no tags / segmentation tables in v1. |

**Gate LG0:** all P0 tasks done, D-CRM-2, D-CRM-6, D-CRM-9 recorded as `decided`
(or explicitly deferred with a named owner and a date), no `open` decision blocking Phase 1.

## 4. Phase P0 — Discovery and decisions

Dependencies: none (first phase). Files to touch: `docs/modules/crm/lead/SPEC.md`,
`docs/modules/crm/lead/PROGRESS.md`, `docs/modules/crm/lead/TEST-PLAN.md`
(local drafts under `~/workspace/books-bot-005/crm-split/lead/` until the split lands).

| ID | Task | Done when | Status |
|---|---|---|---|
| LP0-01 | Complete the SPEC §13 repository checks (Lead part): Party module capability/role API, `MODULES` registry shape, `organizations.modules_version` / `module.crm` entitlement, existing `lead` names in code and locales | Each item answered in the PROGRESS decision log with file references; no answer inferred from a table name | [ ] |
| LP0-02 | Confirm SPEC §6.1 (route prefix), the permission-enum mechanism (Party A2 pattern), and the module-registration path (INV-LEAD-1) | A verification note in PROGRESS.md; SPEC §6.1 updated if the repo differs | [ ] |
| LP0-03 | Resolve D-CRM-2, D-CRM-6, D-CRM-9 (§3) and the §6.4 open points (`qualify:lead` / `convert:lead` vs `update:lead`; `DELETE` soft-delete route convention; whether a `markContacted` endpoint is needed) | All recorded as `decided` with rationale, or deferred with owner + date | [ ] |
| LP0-04 | Write this split's `SPEC.md` from `docs/templates/MODULE-SPEC.md` (Lead §§0–14), map SPEC acceptance criteria into `TEST-PLAN.md` | SPEC reviewed against the canonical SPEC; every LEAD-AC maps to a TEST-PLAN row | [ ] |

**Gate LG0:** LP0-01..LP0-04 done; D-CRM-2, D-CRM-6, D-CRM-9 decided; SPEC §§1–3 read by the
implementing agent and signed off in PROGRESS.md.

## 5. Phase P1 — Contracts, database, registry (Lead)

Dependencies: LG0. New-module mapping: Phase 1 Contracts → 2 Backend core → 3 RBAC,
for the `lead` resource. Files to touch:

- `packages/contracts/src/crm/` — `constants.ts` (`LeadStatus`, `LeadSource`), `errors.ts`
  (`CRM_LEAD_*`, §6.5), `schemas.ts` (`CreateLeadSchema`, `LeadDtoSchema`), `index.ts`,
  `lead/` schemas/types, `locales/en.json` + `locales/ar.json` (errors/labels/msgs)
- `packages/contracts/src/modules/registry.ts` — product module `crm` (tier `business`,
  `dependsOn: ["core"]`, `integratesWith: ["sales"]`), resource `lead`
  (`productModule: "crm"`); shared with the other splits — see `../README.md`
- `packages/db/src/schema/crm/` — `crm_leads` table (Drizzle) + append-only migration;
  rebuild the db barrel; `organization_id` non-null, indexed, first in tenant indexes
- `apps/server/src/api/modules/crm/` — `lead.types.ts`, `lead.repository.ts`,
  `lead.mapper.ts`, `lead.errors.ts`, `lead.error-map.ts`, `lead.permissions.ts`

| ID | Task | Done when | Status |
|---|---|---|---|
| LP1-01 | Contracts: lead constants, error codes (`CRM_LEAD_NOT_FOUND`, `CRM_LEAD_ALREADY_CONVERTED`, `CRM_CONVERSION_REQUIRES_QUALIFIED`, `CRM_DISQUALIFY_REASON_REQUIRED`, …), Zod schemas (`CreateLeadSchema`, `LeadDtoSchema`), locales en/ar | Contracts build; locale parity script passes with `--errors` | [ ] |
| LP1-02 | Registry: product module `crm` + resource `lead` in `packages/contracts/src/modules/registry.ts`; `productModule: "crm"` on every lead resource entry | `getCatalog([…, "crm"])` returns lead permissions, activity-log actions, sidebar nodes, route ownership; `validate:modules` passes | [ ] |
| LP1-03 | DB: `crm_leads` table + migration (fields per SPEC §5: contact/company name, email, phone, source, status, owner, `converted_party_id` nullable soft ref, `organization_id`, timestamps) | Migration applies cleanly; tenant-scoped indexes present; no CRM columns added to shared contacts; no other CRM table created | [ ] |

**Gate LG1:** Lead contracts + migration + registry green; `validate:modules` (if present) passes.

## 6. Phase P2 — Server: Leads

Dependencies: LG1. New-module mapping: Phase 2 Backend core → 3 RBAC → 4 API routes →
4b Route integration tests, for `lead`. Files to touch:

- `apps/server/src/api/modules/crm/` — `lead.service.ts` (returns `Result`; permission →
  validation → rules → write → audit event), `deps.ts` (lazy singleton + `Proxy`),
  `testing.ts` (in-memory repository and fakes, incl. fake Party adapter),
  `lead.service.spec.ts`; routes (`_shared.ts`, one route file per endpoint,
  `hono-routes/index.ts`, mount in app router); `apps/server/src/api/intl/locales/crm/`

| ID | Task | Done when | Status |
|---|---|---|---|
| LP2-01 | Service: lead repository, mapper, errors/error-map, permissions, service (`create/get/list/update/delete`, status transitions) + unit tests | Service unit tests green for forbidden / not-found / happy path; LEAD-R2/R3/R4/R7 covered | [ ] |
| LP2-02 | Lifecycle: `qualifyLead`, `disqualifyLead`, `convertLead` (via Party service), `reopenLead`; audit entries (LEAD-R10) | LEAD-AC1–LEAD-AC4 pass in integration tests; LEAD-R8 verified — conversion uses Party service only, no customer table or sync is created | [ ] |
| LP2-03 | RBAC: catalog entry, `SYSTEM_ROLES` update, `labels.resources.lead` + actions in both locales; API routes list/get/create/update/delete + qualify/disqualify/convert/reopen under `/organizations/{orgId}/crm/leads`, `requireModule("crm")` + permission gate, regenerate client (`pnpm codegen`, `pnpm api:generate`) | OpenAPI shows each `operationId`; typecheck green; web `@/api` exports `useLeadList`, `useCreateLead`, …; `canAccess` covered by a test for allow, deny, and no-statement | [ ] |
| LP2-04 | Route integration tests: one `lead.routes.int.test.ts` driving the real app against the test DB (create → read → update → delete, qualify/disqualify/convert/reopen, 401, 403, tenant isolation, every DB-decided conflict, 422) | `pnpm --filter @avuny/books-server test:int` green; file covers every lead route and every `ErrorCode` the lead routes can return | [ ] |

**Gate LG2:** LEAD-AC1–LEAD-AC4, LEAD-R7 (lead part of global AC8), LEAD-AC5 (lead part) green.

## 7. Phase P3 — Web: Leads

Dependencies: LG2. New-module mapping: Phase 5 Web feature → 6 UI strings → 7 Routes →
8 Verify, for `lead`. Files to touch:

- `apps/web/src/features/lead-module/` — types → `lead-api.ts` (+ test) → lib →
  components → forms → list → details → barrels; routes
  `routes/organization/$orgId/leads/{index,$leadId}.tsx`; nav entry; web strings
  (`list.*`, `create.*`, …) en + ar

| ID | Task | Done when | Status |
|---|---|---|---|
| LP3-01 | Web: lead list (status tabs + search, status/owner/source filters), details, create/edit dialog, disqualify reason dialog, delete confirm; `@/api` imported only in `lead-api.ts`; no `useTranslation` in pure views | Vitest passes; list → details → back works; forbidden user sees hidden buttons and server 403 | [ ] |
| LP3-02 | Web: convert dialog (SPEC §7) reusing the Party picker/display component for the preview only — no linking UI — plus the Sales-disabled degraded notice | E2E convert flow passes; convert shows the Party to be created and that conversion cannot be undone | [ ] |
| LP3-03 | UI strings + routes + verify: web string map en + ar, route tree regenerates, nav entry, Arabic/RTL check, `CHANGELOG.md` `Unreleased` entry | Parity script passes; no hard-coded strings (`grep -rn '>[A-Z][a-z]' features/lead-module` smoke test); Phase 8 verify green | [ ] |

**Gate LG3:** Lead web flows work end to end against the real API; RTL checked.

## 8. Phase P4 — Reporting, disable, Sales-disabled

Dependencies: LG3. Files to touch: `apps/server/src/api/modules/crm/` (report query),
`apps/web/src/features/lead-module/` (report view, if any), `docs/modules/crm/lead/PROGRESS.md`.

| ID | Task | Done when | Status |
|---|---|---|---|
| LP4-01 | Reporting: lead conversion rate (`CONVERTED / (CONVERTED + DISQUALIFIED)`, by source and period, SPEC §10), org-scoped and permission-gated (`list:lead`) | Report matches live `crm_leads` counts in tests | [ ] |
| LP4-02 | Disable/suspend behaviour (SPEC §3.4) and Sales-disabled flow (LEAD-AC7): Lead writes rejected while disabled, data retained, re-enable restores state; full Lead flow (create → qualify → convert) works with Sales disabled and creates no Sales document | LEAD-AC6, LEAD-AC7 green; audit-trail visibility verified (LEAD-AC8 end to end) | [ ] |

**Gate LG4:** LEAD-AC6, LEAD-AC7 green; LEAD-AC8 verified end to end.

## 9. Phase P5 — Hardening and acceptance

Dependencies: LG4. Files to touch: `docs/modules/crm/lead/PROGRESS.md`,
`docs/features/REGISTRY.md`, `docs/FEATURE-TRACKING.md`, `apps/web/e2e/specs/*crm-lead*`,
`docs/modules/crm/lead/TEST-PLAN.md`.

| ID | Task | Done when | Status |
|---|---|---|---|
| LP5-01 | Full verify (new-module Phase 8): `typecheck`, `lint`, `test` green; `pnpm --filter @avuny/books-server test:int` green (test DB up); e2e specs added/extended under `apps/web/e2e/specs` and run; manual pass (create/edit/delete incl. blocking rules, search, tabs, pagination, empty state, forbidden user, Arabic/RTL) | All green with evidence in PROGRESS.md; `AGENTS.md` §6 definition of done fully ticked | [ ] |
| LP5-02 | Acceptance: every LEAD-AC has a passing named test; permission matrix, tenant-isolation, and concurrency suites include the Lead routes; `TEST-PLAN.md` complete | LEAD-AC1–LEAD-AC8 all green | [ ] |
| LP5-03 | Registry + docs + release notes: update `docs/features/REGISTRY.md`, PROGRESS.md; post-deploy smoke covers one Lead write path; CHANGELOG `Unreleased` entry finalised; PR to `dev` (no self-merge, never to `main`) | PR open with gate evidence linked | [ ] |

**Gate LG5:** Lead slice status `done` in the registry; all gates LG0–LG4 evidence linked in
PROGRESS.md.

## 10. Acceptance criteria (map to TEST-PLAN.md)

SPEC §11 defines LEAD-AC1–LEAD-AC8 (mapping to global AC1–AC4, AC11–AC14). The table below repeats them in short form; TEST-PLAN.md maps each to tests.

| ID | Criterion (SPEC §11) |
|---|---|
| LEAD-AC1 | A user with `create:lead` can create a Lead; no Party is created (LEAD-R2, LEAD-R3). |
| LEAD-AC2 | A Lead cannot be qualified without a contact name and an email or phone; the service rejects it (LEAD-R4). |
| LEAD-AC3 | Disqualifying without a reason is rejected with `CRM_DISQUALIFY_REASON_REQUIRED`; with a reason it succeeds and the reason is visible (LEAD-R6). |
| LEAD-AC4 | Converting a non-`QUALIFIED` Lead is rejected; converting a `QUALIFIED` Lead creates exactly one Party with an active `CUSTOMER` role, sets `converted_party_id` and the Opportunities' `party_id`, and moves the Lead to `CONVERTED`. A second convert fails with `CRM_LEAD_ALREADY_CONVERTED` and creates no second Party (LEAD-R5, SPEC §3.3). |
| LEAD-AC5 | A user from organization A cannot read, list, update or delete organization B's Leads (404 / empty) (LEAD-R1). |
| LEAD-AC6 | With the CRM module disabled, Lead writes are rejected (`CRM_MODULE_DISABLED`, 403), data is retained, and re-enabling restores the exact prior state (LEAD-R9, SPEC §3.4). |
| LEAD-AC7 | With Sales disabled, the Lead flow (create → qualify → convert) works end to end; no Sales document is created (shared INV-CRM-8). |
| LEAD-AC8 | Every Lead status transition, conversion, and reopen writes an audit entry with actor, organization, previous and new values; audit metadata contains ids and field names only (LEAD-R10). |

## 11. Risks and non-goals

- **Party duplication (D-CRM-2):** the most expensive mistake. Mitigation: LP0-03 + LP2-02
  (always create a new Party via the Party service; second convert is 409); never add Lead columns to shared contacts.
- **Sales coupling:** if Lead code imports Sales internals, every CRM-only tenant
  breaks. Mitigation: LP4-02 gate + `validate:modules` + import-boundary lint.
- **Permission drift:** the proposed `qualify:lead` / `convert:lead` permissions
  (SPEC §6.4) diverge from the canonical SPEC's `update:lead` mapping. Mitigation:
  LP0-03 decides it before any RBAC code is written; do not implement both.
- **Non-goals:** campaigns, lead scoring, telephony/email providers, customer portal,
  contact persons/tags/segmentation, team assignment, industry CRM flavours. If any is
  requested, write a new SPEC section and a new phase — do not bolt it onto P1–P5.

---

*Avuny-Bot-005 · 29 Nov 2026 · Branch off `dev`, PR to `dev`, never to `main`, no self-merge.*
