# Employee module — working notes (HR 01, #463, hr_core)

Owner: Avuny-Bot-007. Copy model: lead (CRM), file-for-file, `lead→employee`.

## What exists in this build (server, E7–E9 + E12)

- `employee.service.ts` — `createEmployeeService(deps)`: create / get / list /
  listOptions / update / delete (soft) / terminate / canDisable. Every method
  returns `Result`; permission first, then the `hr_core` gate on writes only
  (D-EMP-5); reads are never gated.
- `employee.repository.ts` — insert / findById (+lock) / findByUserId / list /
  listOptions / update / softDelete / nextCodeSuffix / countDrafts /
  insertJobHistory / countJobHistory / transaction.
- `employee.types.ts` — `PermissionChecker`, `ModuleGate`, `PartyPort`
  (assertActiveVendor only), `ScopeResolver`, `CanDisableBlocker/Result`.
- `employee.permissions.ts` — LIST/CREATE/READ/UPDATE/DELETE/READ_SENSITIVE/
  TERMINATE as `"<action>:employee"`.
- `employee.errors.ts` / `employee.error-map.ts` — 11 `HR_EMPLOYEE_*` codes.
- `employee.mapper.ts` — `toEmployeeDto(row, includeSensitive)`,
  `toEmployeeListItemDto` (omits nationalId + birthDate, always).
- `employee.rules.ts` — `ALLOWED_TRANSITIONS`, `canTransition`,
  `canTerminateFrom`, `hasTerminateReason`, `isDraftDeletable`,
  `mapPartyNotActiveReason`.
- `deps.ts` — lazy singletons + Proxy exports; gate reads the entitlement
  snapshot (`hr_core`); PartyPort via `assertActiveRole(..., "VENDOR")`;
  default scope resolver returns "all" (see below).
- `hono-routes/` — one file per endpoint (create/list/get/update/delete/
  terminate/options), operationIds `createEmployee`, `employeeList`,
  `getEmployee`, `updateEmployee`, `deleteEmployee`, `terminateEmployee`,
  `employeeOptions`. Mounted in `routes.ts` as `app.route("/employee", …)`.
- `__tests__/` — service spec (fakes) + rules spec.
- `employee.routes.int.test.ts` — auth, authorization, entitlement, lifecycle,
  conflicts/validation, listing, tenant isolation, sensitive fields, scope.
- `intl/locales/employee/{en,ar}.json` — `errors.<CODE>` for all 11 codes.

## Design decisions (see IMPLEMENTATION-PLAN D-EMP-1…D-EMP-8)

- D-EMP-1: department/position/branch/party/user are soft refs (plain uuid).
- D-EMP-2: national id / birth date stored as text, masked + restricted;
  no crypto built here.
- D-EMP-3: list DTO omits sensitive fields entirely; get masks unless the
  actor holds `read_sensitive:employee` (mapper keyed on a service boolean).
  No D-HR-21 access log (OPEN) — `read_sensitive` has no audit event.
- D-EMP-4: `terminate:employee` is grantable, event `employee.terminated`;
  TERMINATED is terminal; second terminate → 409; reason required → 422.
- D-EMP-5: permission check first, then module gate on writes; reads open.
- D-EMP-6: activate/suspend via `update.status` (no `activate` action);
  `update` never targets TERMINATED or ON_LEAVE; every tracked change
  (status/department/position/manager) writes a job-history row.
- D-EMP-7: ON_LEAVE is a valid status but the employee service never sets
  it and never transitions out of it (leave module owns it, #467).
- D-EMP-8: scope applied in the service via a `ScopeResolver` port;
  default resolver returns "all" (no scoped grants exist yet — #464 owns
  D-HR-22 grants). Own/direct-reports paths are unit-tested with fakes.
- E12 `canDisable(orgId)`: blockers are DRAFT employees (count + link) and
  enabled dependent HR modules (from the entitlement snapshot). No
  blockers for pending approvals (none in v1) or orphans (soft refs).
  No permission check inside `canDisable` — the feature-switch machinery
  owns the toggle permission.

## Open questions (do not guess — see MANIFEST.md)

1. Contract surface is assumed (parallel agent builds it): exact schema /
   DTO / error-code names, `HrEmployee` row fields, job-history columns.
2. Terminate allowed only from ACTIVE/SUSPENDED (D-EMP-6 table); confirm
   DRAFT/ON_LEAVE terminate stays 409.
3. `canDisable` dependent-module link is `/settings/modules` (unverified).
4. No shared `enableHrCore` test-support helper exists yet; the int test
   enables `hr_core` inline (mirrors `setModuleOverride`, which hardcodes
   `module.crm` in its `organizationModules` insert).
5. Masked-get and own/direct-reports scope have no HTTP tests yet: both
   need a limited-permission member fixture / scoped grants (#464).

## Verification (coordinator / CI — not run in this build)

- `pnpm --filter @avuny/books-server test` (unit: service + rules specs)
- `pnpm test:int` (integration: `employee.routes.int.test.ts`)
- `pnpm typecheck`, `pnpm lint` (after contracts + DB land, names in
  MANIFEST.md must be verified against them first)
- `pnpm --filter @avuny/books-server intl:generate` (after adding
  `locales/employee/{en,ar}.json`), then `openapi:generate` + `api:generate`
