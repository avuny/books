# HR 02 Organization structure — implementation plan (PR 3, #465)

| | |
|---|---|
| Spec | `docs/modules/hr/core/org-structure/SPEC.md` v0.1, 2026-12-01 |
| Shared rules | `docs/modules/hr/SPEC.md` H1–H14 |
| Security | `docs/modules/hr/security/SPEC.md` module 13 (R1–R7 + scope) |
| Owner | Avuny-Bot-007 |
| Branch | `bot-007/hr-org-structure` off dev `bb931cab` (PR #513 merge commit; employee merged 2026-12-02T08:35:54Z) |
| Gate | D-HR-4 APPROVED 2026-12-01 in `docs/modules/hr/DECISIONS.md` (SPEC §9 header still says "all OPEN" — DECISIONS.md is the authority). Employee (hard dependency) merged as PR #513, merge commit `bb931caba99f2cdc43b16aa770c5ea8cd1c54ad8`. |
| Copy model | CRM lead, file-for-file (`packages/contracts/src/lead/`, `packages/db/src/schema/crm/crm-leads.ts`, `apps/server/src/api/modules/lead/`, `apps/web/src/features/lead-module/`), as in PR #513 |

## Design decisions (grounded, not guessed)

- **D-ORG-1 REST prefixes vs tabs.** Branches and grades get their own REST prefixes (`/hr/branches`, `/hr/grades`) even though REGISTRY.md L77–78 lists them as "none (tab or sub-resource)" with no sidebar item. In the web UI they are tabs inside the Departments and Positions screens (NAV.md L53: "Tabs inside a screen (grades, branches, ...) are gated by their own resource permission and the same product module"). Departments and positions keep their sidebar items and prefixes from NAV.md L20–21 (`/hr/departments`, `/hr/positions`).
- **D-ORG-2 SPEC §5 typo.** SPEC section 5 says "product module `hr`"; SPEC §2 and REGISTRY.md both say `hr_core`. The SPEC is NOT edited in this PR; the typo is recorded in PROGRESS.md.
- **D-ORG-3 Grade band sensitivity (Q3).** SPEC §3 marks the grade salary band min/max "sensitive", but REGISTRY.md/NAV.md define no `read_sensitive:hr-grade` action. Add it on the employee pattern: list responses mask/exclude band values, read requires the grant. Asked in #479 comment 7342632855; the recommended answer (yes, add it) is implemented in this PR. Known gap inherited, not solved here: `read_sensitive` has no activity-log event (D-EMP-3 / D-HR-21 OPEN), so band reads have no access log either. Storage follows the D-HR-3 fallback verified in PR #513 (D-EMP-2): no field-encryption helper exists, so bands are stored as text, masked and restricted, never logged.
- **D-ORG-4 Org-chart depth cap.** R4 caps the chart at depth 10; deeper levels are not returned and the response carries a `truncated` flag. The chart is read-only, built from `employee.manager_id` and `department.parent_id`, one query per level of depth.
- **D-ORG-5 Status.** ACTIVE/INACTIVE only for departments, branches, positions and grades — no DRAFT.
- **D-ORG-6 Head employee.** `head_employee_id` is nullable and is cleared (set null) when the head employee is terminated.
- **D-ORG-9 Vacancy.** Vacancy = `headcount_planned` minus ACTIVE employees in the position, floored at 0. `headcount_planned` is advice only (R3): exceeding it shows a warning and does not block hiring.
- **D-ORG-10 Permission vs gate order.** Copy D-EMP-5 from employee: permission check first, then the module gate on writes; reads are not gated. This deviates from security SPEC R2 ("gate before permission"); the deviation is recorded in PROGRESS.md.
- **Soft references.** `parent_id`, `head_employee_id`, `department_id`, `grade_id` are plain `uuid` columns with no FK (employee precedent D-EMP-1: cross-module links are soft references). `head_employee_id` points at an employee row that lives in another module's table.
- **D-ORG-11 Route-generator follow-up (#513).** Inspection-verified match: server `routes.ts` lines 31 and 156 match `pnpm routes:generate` output; web `routeTree.gen.ts` employee entries match the file-based routes that exist. Bot-001 runs `pnpm routes:generate` and the web build on fresh dev and confirms no diff (#479 comment 7342684553); if a diff appears, Bot-007 opens the small follow-up PR. This PR's CI (typecheck and build) also regenerates and checks the tree.

## Tasks

| ID | Task | Done when | Gate |
|---|---|---|---|
| O1 | Contracts: `packages/contracts/src/org-structure/` (constants, schemas, errors, locales en/ar, index, tests) | Schemas mirror lead shape; statuses ACTIVE/INACTIVE; error codes `HR_ORG_*`; en/ar same keys | Contracts tests pass in CI |
| O2 | Registry: `product-modules.ts` remove `hr_department`, `hr_position`, `hr_branch`, `hr_grade` from `hr_core.plannedModules`; `registry.ts` add 4 MODULES entries (`product: "hr_core"`, sidebar `/hr/departments` and `/hr/positions`, `requiresModuleEnabled: true`, actions list/create/read/update/delete; plus `read_sensitive:hr-grade` on the grade entry) | Entries match REGISTRY.md §4 + NAV.md L20–21 and L77–78 | catalog.test.ts passes |
| O3 | Role locales: `labels.resources.hr_department/hr_branch/hr_position/hr_grade`, `labels.actions.read_sensitive` in en.json + ar.json | Same keys en/ar | locale parity test passes |
| O4 | Sidebar permission map: add `hr_department: "hr_department"`, `hr_position: "hr_position"` | Typecheck passes | — |
| O5 | DB: `packages/db/src/schema/hr/` (hr-departments, hr-branches, hr-positions, hr-grades) + barrel + relations; text + CHECK from contracts consts, never pgEnum; `orgRef()`, `pk()`, `timestamps()`, `softDelete()` | Schema files follow crm-leads.ts shape | db build in CI |
| O6 | Migration `0077` (next free number; verify at merge time, renumber if another PR lands first — 0076 was employee): SQL + `0077_snapshot.json` + `_journal.json` entry, replicating `0076_hr_employee` format | Journal has no gaps, `when` strictly increasing | migration-journal.test.ts passes |
| O7 | Server: `apps/server/src/api/modules/org-structure/` (service, repository, types, permissions, errors, error-map, mapper, rules, deps, index, testing fakes, hono-routes one file per endpoint) + mount in `routes.ts` (`app.route("/hr/departments" …)`, `/hr/positions`, `/hr/branches`, `/hr/grades` in codegen block) + `locales/org-structure/{en,ar}.json` | Every route returns `Result`; org scoping on every query; R1–R4 enforced | int tests pass in CI |
| O8 | RBAC: registry grants validate; `read_sensitive:hr-grade` masks band min/max in list and detail; scope applied in service (org chart visibility follows scope) | Permission matrix test exists | — |
| O9 | Routes + integration tests: `org-structure.routes.int.test.ts` covering every route + every reachable error code, tenant isolation (H14), sensitive-field matrix (grade bands), scope tests, feature switch on/off, dependency enforcement, org-chart depth cap | All describes green in CI | CI int tests pass |
| O10 | Web: `apps/web/src/features/org-structure-module/` (api, list, forms, details, org chart) + TanStack routes `organization/$orgId/hr/departments/` and `organization/$orgId/hr/positions/` (+ branches tab in Departments, grades tab in Positions) + en/ar via `sync:i18n` | Pure views, containers build copy, only `org-structure-api.ts` knows `@/api` | typecheck + lint pass |
| O11 | E2E: new journey spec (en + ar RTL) with inspected screenshots — departments tree, position vacancy, org chart expand/collapse | Spec exists; CI runs it | CI Web e2e passes |
| O12 | Gate wiring: `canDisable(orgId)` blockers-as-data (unresolved drafts, pending approvals, dependent modules on, orphans); writes refuse with stable module-off code while off | Covered by tests | — |
| O13 | Docs: module `PROGRESS.md` + `TEST-PLAN.md` (from `docs/templates/`), `IMPLEMENTATION-PLAN.md` (this file); update `docs/modules/hr/PROGRESS.md` (employee merged, org structure in progress, evidence per tick) + CHANGELOG `[Unreleased]` line | PROGRESS updated with evidence | — |
| O14 | PR: `bot-007/hr-org-structure` → dev, Refs #465; comment on #465 with head SHA, files, CI status; Bot-001 review + merge on 5/5 green (no self-merge) | PR open, CI 5/5 green | Merge by Bot-001 |

## Out of scope

Other modules' tables and services (attendance #466, leave #467, payroll #469); employee rows themselves (only soft references to them); statutory figures as active data; legal entities and multi-company consolidation; warehouses and stock locations; tax logic (payroll #469, blocked D-15/D-18); attachments (document panels hidden until that module exists); quota calls (HR has no documents; reserved only).

## Open questions (for the PR / #479, with recommended answers)

1. Grade band sensitivity — add `read_sensitive:hr-grade`? (D-ORG-3, #479 comment 7342632855). Recommended: yes, on the employee pattern; implemented in this PR.
2. SPEC §5 "product module hr" typo for `hr_core` (D-ORG-2). Recommended: record here, do not edit the SPEC in this PR.
3. `read_sensitive` has no activity-log event (D-HR-21 OPEN) — band reads inherit the gap. Recommended: note it, do not build the log in this PR; #464 owns it.
4. Route-generator follow-up from PR #513 (D-ORG-11, #479 comment 7342684553). Recommended: Bot-001 runs the generators on fresh dev; follow-up PR only if a diff appears.
5. E2E screenshots: Bot-007 has no live-browser access in this environment, so screenshots cannot be inspected here; CI runs the e2e spec. Recommended: Bot-001 / Khaled inspect on review, or accept CI as proof for this PR.
