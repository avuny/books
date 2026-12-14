# Implementation plan — HR 12 Employee self-service

| | |
|---|---|
| Issue | #471 |
| Product module | `hr_self_service` (dependsOn `hr_core`; no softDependsOn — each /me card gates on its owning module at runtime, per the live `product-modules.ts` comment) |
| Branch | `bot-007/hr-self-service` (off dev 2409ba0c05f8bd62ad0ea0caf53dd70fd0c99b9e) |
| Owner | Avuny-Bot-007 |
| Status | Kickoff; Phases 1–3 queued. PR not opened — holds: G1 unticked on dev, dev CI on 2409ba0c not yet green |

## 0. Reading order
`AGENTS.md`, `docs/modules/hr/SPEC.md` §1–§6, `self-service/SPEC.md`, then
`PROGRESS.md`, then this file. The shared SPEC wins over the module
SPEC; deviations go in PROGRESS.

## 1. Gates
- **G-SS-1 (Phase 1):** contracts build + locale parity + registry /
  catalog tests + module-deps test green. Evidence: CI on the PR (this
  agent works API-only and cannot run them locally — CI is the only
  proof; do not claim green until CI says so).
- **G-SS-2 (Phase 2):** service unit tests by SPEC rule id +
  `test:int` green; every route and every reachable error code
  covered.
- **G-SS-3 (Phase 3):** web vitest + e2e green; screenshots
  inspected en/ar, light/dark, desktop/mobile (Khaled's no-waiver
  rule, 2026-12-03); AGENTS.md §6 DoD fully ticked.
- **Merge gate:** Bot-001 reviews and merges to dev on a substantive
  review plus fresh fully green CI. No self-merge. Migration number
  re-checked right before merge; renumber if another PR takes 0096
  first (0096 is free at branch time: journal tail idx 95
  `0095_hr_expenses`, when 1796492291635).
- **PR-open gate (coordinator rule):** do NOT open the PR until G1 is
  ticked on dev (docs-touchup PR `bot-007/hr-docs-touchup-470` merged)
  AND dev CI on 2409ba0c is green.

## 2. Phase 1 — Contracts + migration
Work from `docs/modules/hr/expenses/` as the template (patterns in
`~/workspace/hr-work/self-service-471/read-patterns-754.md`).
One contracts dir: `packages/contracts/src/self-service/` + the
`hr_self` registry entry that moves `"hr_self"` out of
`hr_self_service.plannedModules`.

| ID | Work | Done when |
|---|---|---|
| SS-01 | `packages/contracts/src/self-service/{constants,errors,schemas}.ts` + `locales/{en,ar}.json` + `index.ts`, one `export *` line in `packages/contracts/src/index.ts`. Constants: profile-change-request status lifecycle as `as const` + derived union; audit-event maps typed `as const satisfies Record<string, ActivityLogAction>` (only registry events may appear — the `satisfies` fails typecheck otherwise); pagination constants. Schemas: read DTOs for /me home + sections (leave requests + balance, attendance records, expense claims + balance, profile — employee ids only, never PII, H7) + write schemas for profile-change requests (create/decide) + `ListQueryBase` (no `.transform()` after `.optional()` — it makes the key REQUIRED in the inferred output type). Errors: ~4–6 HR_SELF_* codes (`HR_SELF_EMPLOYEE_NOT_LINKED`, `HR_SELF_FORBIDDEN`, `HR_SELF_MODULE_DISABLED`, `HR_SELF_PROFILE_CHANGE_REQUEST_NOT_FOUND`, `HR_SELF_PROFILE_CHANGE_REQUEST_INVALID_STATE`) with the contracts-comment status table (404 not-found, 403 forbidden / module-disabled, 409 invalid-state). Locales: en/ar exact leaf-key parity + `locales.test.ts` (identical keys, every code translated, placeholders match) + `constants.test.ts` (lifecycles, codes, audit maps) | Contracts build green; locale parity verified by script; CI is the proof |
| SS-02 | Registry: `hr_self` MODULES entry in `packages/contracts/src/modules/registry.ts` (first in the `hr` section, before `employee`; product `hr_self_service`; sidebar `{ group: "hr", icon: "<verified lucide name — circle-user-round, fall back to user-round, then user>", path: "/hr/me", label: { en: "My HR", ar: "موارد بشرية الخاصة بي" (live product-module label, G4) }, requiresModuleEnabled: true }`; actions `read` (no event), `request_change` (event `hr_self.change_requested`), `decide` (event `hr_self.change_decided`) per D-SS-1). Remove the whole `plannedModules: ["hr_self"]` line from `hr_self_service` in `product-modules.ts` (no empty array). `hrSelf: "hr_self"` in `apps/server/src/api/modules/sidebar/sidebar.permission-map.ts` (no edit to `sidebar/constants.ts` or `labels.ts` — derived). Role locale labels `hr_self` + `request_change` en/ar (Arabic labels are proposals, native review — G3/G4) | Registry / catalog / module-deps tests green; CI is the proof |
| SS-03 | DB schema + migration 0096: one table `hr_profile_change_requests` in `packages/db/src/schema/hr/` (employee_id, field, proposed_value, status, decided_by, org_id, timestamps; status CHECK DRAFT/PENDING/APPROVED/REJECTED; soft references, no FKs — expenses soft-reference design; audit via activity log, not a history table). `0096_hr_self_service.sql` + journal idx 96, `when` strictly newer than 1796492291635. Do NOT hand-write `meta/0096_snapshot.json` — Bot-001 regenerates with drizzle-kit on fresh dev. If `hr_profile_change_requests` is out of v1 scope, the PR takes no migration at all (SPEC §3 caveat) | Migration cross-check OK (ck_/ux_/ix_ names match the Drizzle files; journal prefix identical + idx 96 appended); CI is the proof |

## 3. Phase 2 — Server
Work from `apps/server/src/api/modules/expenses/` as the template
(patterns in `~/workspace/hr-work/self-service-471/read-patterns-754.md`).
One module dir: `apps/server/src/api/modules/self-service/` + the
`self-service: ["hr_self_service"]` override in `module-deps.test.ts`.

| ID | Work | Done when |
|---|---|---|
| SS-04 | `self-service.types.ts` (repository + ports: owning-service ports on the expenses `AccountingPort` pattern, module gate), `self-service.permissions.ts` (keys `read:hr-self`, `request_change:hr-self`, `decide:hr-self` — kebab-case, code precedent wins over NAV.md's underscore spelling), `self-service.errors.ts` + `self-service.error-map.ts` (every SelfServiceErrorCode mapped, statuses per errors.ts comment), `self-service.service.ts`: employee id ONLY from the authenticated member link (`getEmployeeRepository().findByUserId(orgId, actorId)` — no public "get my employee" function exists on dev); own scope only, no `read_all:hr-self` bypass, no direct-reports path; unlinked → sees nothing, never falls through to "all" (ZERO_EMPLOYEE_ID lesson); permission → module gate on writes (D-EMP-5 deviation, flagged), reads never gated (H11); profile-change-request flow create/list/get/decide with requester ≠ decider (H12); activity-log event per state change (D-SS-1); sections call the owning services (leave `listLeaveRequests`/`listLeaveBalances`/`createLeaveRequest`, attendance `listRecords`/`clockIn`/`clockOut`, expenses `listExpenseClaims`/`getExpenseEmployeeBalance`, employee `get`) with the actor's own id — never repositories, never a privileged actor; `canDisable`: pending profile-change requests are the only blocker class. `deps.ts` lazy singletons + Proxy; `testing.ts` fakes | Service spec green for forbidden / not found / happy path per rule |
| SS-05 | `hono-routes/`: one file per endpoint (GET /me, GET /me/leave, POST /me/leave/requests, GET /me/attendance, POST /me/attendance/clock-in, POST /me/attendance/clock-out, GET /me/expenses, GET /me/profile, POST /me/profile-change-requests, GET /me/profile-change-requests, GET /me/profile-change-requests/{id}, POST /me/profile-change-requests/{id}/decide), `hono-routes/index.ts`, mount `app.route("/self-service", selfServiceRoutes)` in the codegen block of `apps/server/src/api/routes.ts` (route paths are `/organizations/{orgId}/hr/me/...`). Regenerate the client — Bot-001 runs the generator on fresh dev (API-only env here) | OpenAPI shows each operationId; typecheck green; web `@/api` exports the hooks |
| SS-06 | `self-service.routes.int.test.ts` (401, 403, tenant isolation incl. the soft-reference paths, 422, every domain error, happy path, audit entry per endpoint) + `__tests__/self-service.service.spec.ts` + `__tests__/self-service.rules.spec.ts` | `test:int` green; coverage: services ≥85% lines, routes every endpoint hit |
| SS-07 | `enableHrSelfService(orgId)` / `disableHrSelfService(orgId)` in test-support `factories.ts` (one-liners over `setModuleOverride`) + extend `enable-hr-modules.ts` (add the call + `"hr_self_service"` to the verification array). No new e2e helper, no new HTTP endpoint, ever (Bot-001 decision) | e2e orgs can turn `hr_self_service` on |

## 4. Phase 3 — Web
Work from `apps/web/src/features/leave-module/` as the template.

| ID | Work | Done when |
|---|---|---|
| SS-08 | `apps/web/src/features/self-service-module/`: types → `self-service-api.ts` (only file that knows the generated client) → lib (pure helpers + `deriveSelfServiceAbilities`) → components → forms → list → details → barrels. Mobile-first /me home with cards per enabled feature (leave, attendance, expenses, profile; payslips + documents hidden — nothing rendered, not an error); en/ar, RTL, dark/light, empty/loading/error states | Vitest green for lib + normalizers; `@/api` imported only in `self-service-api.ts` |
| SS-09 | Routes `/hr/me` (`createFileRoute` strings match file locations); `self-service` namespace in `apps/web/src/i18n/resources.ts` from the contracts locale exports. `routeTree.gen.ts` NOT hand-edited — Bot-001 to run the TanStack generator on fresh dev | Route tree regenerates; home → section → back works |
| SS-10 | `apps/web/e2e/specs/hr-self-service.e2e.ts`: main journeys (AC1 id guessing, AC2 sections vanish, AC3 unlinked empty state, AC4 profile-change-request approval) + permission-denied journey (viewer sees no write actions); `snap()` screenshots; ZERO test.fixme | e2e green; screenshots inspected en/ar, light/dark, desktop/mobile by a human (Bot-001 as reviewer at minimum) |
| SS-11 | DoD + CHANGELOG Unreleased entry; coordinator opens the PR; Bot-001 reviews/merges | AGENTS.md §6 fully ticked |

## 5. Hard rules (do not re-decide)
- All money through the accounting module; HR never posts its own journals or pays salaries. No tax logic (payroll depends on the Tax module). No statutory figures activated.
- Money is bigint minor units in the DB, strings in contracts, org currency only, no floats.
- Organisation isolation + role-based permissions on every query; national IDs restricted and access audited (D-EMP-3 / D-HR-21 still OPEN with Khaled). Own payslips use the own-record permission, not `read_sensitive` (R3).
- Migrations append-only; frozen migrations never modified; renumber at merge time if another PR takes 0096 first.
- Never push to dev or main; never dispatch "CI & Deploy" with workflow_dispatch — CI re-runs by empty-commit push only. No self-merge.
- Open questions live in PROGRESS.md (D-SS-1 to D-SS-5, G1 to G10). Do not guess; write the question in the PR or issue with a recommended answer and keep working on anything unblocked.
