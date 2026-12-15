# HR 01 Employee master — implementation plan (PR 2, #463 + #464 series)

| | |
|---|---|
| Spec | `docs/modules/hr/core/employee/SPEC.md` v0.1, 2026-12-01 |
| Shared rules | `docs/modules/hr/SPEC.md` H1–H14 |
| Security | `docs/modules/hr/security/SPEC.md` module 13 (R1–R7 + scope) |
| Owner | Avuny-Bot-007 |
| Branch | `bot-007/hr-employee-p1` off dev `9a1575d04ada5a43b7fcff3e57964838e7590398` (Merge PR #512; dev green 2026-12-02: Unit, API integration, Platform API integration, Web e2e all success) |
| Gate | D-HR-2 and D-HR-3 APPROVED 2026-12-01 in `docs/modules/hr/DECISIONS.md` (SPEC §9 header still says "all OPEN" — DECISIONS.md is the authority). PR #504 (D-HR-25) merged 2026-12-02T06:35:12Z, merge commit `2a3cd903388a22925919da60e53b6997689d336d`. |
| Copy model | CRM lead, file-for-file (`packages/contracts/src/lead/`, `packages/db/src/schema/crm/crm-leads.ts`, `apps/server/src/api/modules/lead/`, `apps/web/src/features/lead-module/`) |

## Design decisions (grounded, not guessed)

- **D-EMP-1 Soft references.** `department_id`, `position_id`, `branch_id`, `party_id`, `user_id` are plain `uuid` columns with no FK (lead precedent: cross-module links are soft references). `hr_department` / `hr_position` / `hr_branch` / `hr_grade` do not exist yet (issue #465). Service validates `manager_id` exists and `party_id` (when given) is an active vendor via the PartyPort. Recommended answer recorded in PR: keep soft refs until #465 lands.
- **D-EMP-2 National id (D-HR-3).** No field-encryption helper exists in the repo (code search: only platform-auth crypto, unrelated). D-HR-3 fallback applies: national id / birth date / bank data stored as text, masked and restricted, never logged. No crypto is built in this PR.
- **D-EMP-3 Sensitive fields (R3/H7).** List DTO omits sensitive fields entirely. Get returns them masked unless the actor holds `read_sensitive:employee`; masking happens in the mapper keyed on a boolean from the service. The D-HR-21 sensitive access log is built in #464 (D-HR-21 approved 2026-12-01): `read_sensitive` carries the `sensitive_read` activity-log event, one required entry per unmasked disclosure, fail-closed to a masked response (see `../../security/PROGRESS.md` D-SEC-1 to D-SEC-4).
- **D-EMP-4 Terminate.** Grantable `terminate:employee` action, event `employee.terminated`. TERMINATED is terminal; a second terminate fails with `HR_EMPLOYEE_ALREADY_TERMINATED` (409). Terminate requires a reason (422 if missing).
- **D-EMP-5 Permission vs gate order.** Follow the lead precedent: permission check first, then the module gate on writes; reads are not gated. This deviates from security SPEC R2 ("gate before permission"); the deviation is recorded in PROGRESS.md.
- **D-EMP-6 Status transitions.** No `activate` action exists in REGISTRY.md/NAV.md, so activation/suspension go through `update` with a `status` field limited to `ACTIVE` / `SUSPENDED` (never `TERMINATED` — terminate endpoint only; never back to `DRAFT`). `ALLOWED_TRANSITIONS`: DRAFT→ACTIVE, ACTIVE→SUSPENDED, SUSPENDED→ACTIVE, ACTIVE/SUSPENDED→TERMINATED (terminate endpoint). Every tracked change writes a job-history row in the same transaction (R6). Question for Bot-001 in the PR: activate/suspend via `update.status` vs a dedicated `activate` action.
- **D-EMP-7 ON_LEAVE.** `ON_LEAVE` is a valid status value but the employee service never sets it (the leave module owns it, #467). Transitions into `ON_LEAVE` are refused with 409.
- **D-EMP-8 Scope (R3).** Scope is applied in the service: `all` (HR grants), `direct reports` (manager chain via `manager_id`), `own` (actor's linked employee via `user_id`). Scope resolution is the shared hr-security resolver (#464, D-HR-22): it reads the actor's `hr_scope` grants, so `read:employee` alone resolves to `own`, `scope_direct_reports` to direct reports and `scope_all` to all; the own/direct-reports paths are covered by unit tests with fakes plus integration tests.
- **D-EMP-9 Grade.** `grade_id` is absent from SPEC §3 — omitted. Flagged in the PR.
- **D-EMP-10 Contracts barrel.** Verify whether `packages/contracts/src/index.ts` is build-generated before hand-editing it; if generated, do not hand-edit.

## Tasks

| ID | Task | Done when | Gate |
|---|---|---|---|
| E1 | Contracts: `packages/contracts/src/employee/` (constants, schemas, errors, locales en/ar, index, tests) | Schemas mirror lead shape; statuses DRAFT/ACTIVE/ON_LEAVE/SUSPENDED/TERMINATED; error codes `HR_EMPLOYEE_*`; en/ar same keys | Contracts tests pass in CI |
| E2 | Registry: `product-modules.ts` remove `employee` from `hr_core.plannedModules`; `registry.ts` add `employee` MODULES entry (`product: "hr_core"`, sidebar `/hr/employees`, `requiresModuleEnabled: true`, actions list/create/read/update/delete/read_sensitive/terminate) | Entry matches REGISTRY.md §4 + NAV.md L19 | catalog.test.ts passes |
| E3 | Role locales: `labels.resources.employee`, `labels.actions.terminate`, `labels.actions.read_sensitive` in en.json + ar.json | Same keys en/ar | locale parity test passes |
| E4 | Sidebar permission map: add `employee: "employee"` | Typecheck passes | — |
| E5 | DB: `packages/db/src/schema/hr/` (hr-employees, hr-employee-contracts, hr-employee-job-history, hr-employee-emergency-contacts, hr-employee-bank-accounts) + barrel + relations; text + CHECK from contracts consts, never pgEnum; `orgRef()`, `pk()`, `timestamps()`, `softDelete()` | Schema files follow crm-leads.ts shape | db build in CI |
| E6 | Migration `0076` (next free number; verify at merge time, renumber if another PR lands first): SQL + `0076_snapshot.json` + `_journal.json` entry, replicating `0075_document_usage_ledger` format | Journal has no gaps, `when` strictly increasing | migration-journal.test.ts passes |
| E7 | Server: `apps/server/src/api/modules/employee/` (service, repository, types, permissions, errors, error-map, mapper, rules, deps, index, testing fakes, hono-routes one file per endpoint) + mount in `routes.ts` (`app.route("/employee", …)` in codegen block) + `locales/employee/{en,ar}.json` | Every route returns `Result`; org scoping on every query; R1–R6 enforced | int tests pass in CI |
| E8 | RBAC / #464: registry grants validate; Viewer gets `read:employee` via wildcard but not `list:employee` (explicit grant per CRM precedent — decision in PR); D-HR-22 default grants recorded as the open question, not silently encoded | Permission matrix test exists | — |
| E9 | Routes + integration tests: `employee.routes.int.test.ts` covering every route + every reachable error code, tenant isolation (H14), sensitive-field matrix, scope tests, feature switch on/off, dependency enforcement | All describes green in CI | CI int tests pass |
| E10 | Web: `apps/web/src/features/employee-module/` (api, list, forms, details, terminate dialog) + TanStack routes `organization/$orgId/hr/employees/` + en/ar via `sync:i18n` | Pure views, containers build copy, only `employee-api.ts` knows `@/api` | typecheck + lint pass |
| E11 | E2E: new journey spec (en + ar RTL) with inspected screenshots | Spec exists; CI runs it | CI Web e2e passes |
| E12 | Gate wiring: `canDisable(orgId)` blockers-as-data (drafts, pending approvals, dependent modules on, orphans); writes refuse with stable module-off code while off | Covered by tests | — |
| E13 | Docs: module `PROGRESS.md` + `TEST-PLAN.md` (from `docs/templates/`), `IMPLEMENTATION-PLAN.md` (this file); update `docs/modules/hr/PROGRESS.md` (P0 done, D-HR-25 done via #504, Phase 1 in progress, evidence per tick) + CHANGELOG `[Unreleased]` line | PROGRESS updated with evidence | — |
| E14 | PR: `bot-007/hr-employee-p1` → dev, `Closes #463`, Refs #464; comment on #463 with head SHA, files, CI status; Bot-001 review + merge on 5/5 green (no self-merge) | PR open, CI 5/5 green | Merge by Bot-001 |

## Out of scope

Other modules' tables (`hr_department`, `hr_position`, `hr_branch`, `hr_grade` — #465); payroll amounts; attendance; recruitment candidates; statutory figures as active data; biometric devices; attachments (document panel hidden until that module exists); tax logic (payroll #469, blocked D-15/D-18); quota calls (HR has no documents; reserved only).

## Open questions (for the PR / #479, with recommended answers)

1. `department_id` / `position_id` / `branch_id`: plain uuids, no FK (D-EMP-1). Recommended: yes, until #465.
2. Activate/suspend via `update.status` vs a dedicated `activate` action (D-EMP-6). Recommended: `update.status` for now; add an action only if Bot-001 prefers it.
3. D-HR-22 default grants (HR Admin / HR Officer / Payroll Officer / Manager / Employee): new `SYSTEM_ROLES` entries vs custom-role defaults? Recommended: decide in #464 review; this PR only makes the grants validatable.
4. Viewer `list:employee`: add the explicit grant (CRM precedent) or leave list hidden for Viewer? Recommended: add it, matching CRM.
5. `grade_id`: confirm grade belongs on the employee row at all (D-EMP-9). Recommended: omit until org-structure design says otherwise.
6. E2E screenshots: Bot-007 has no live-browser access in this environment, so screenshots cannot be inspected here; CI runs the e2e spec. Recommended: Bot-001 / Khaled inspect on review, or accept CI as proof for this PR.
