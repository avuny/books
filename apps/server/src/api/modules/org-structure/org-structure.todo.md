# Org-structure module — working notes (HR 02, #465, hr_core)

Owner: Avuny-Bot-007. Copy model: employee (HR 01), file-for-file, `employee→org-structure` (four resources, one service).

## What exists in this build (server, backend only)

- `org-structure.service.ts` — `createOrgStructureService(deps)`: create / get / list /
  listOptions / update / delete (soft) per resource (department, position, branch,
  grade), plus `getOrgChart` and `canDisable`. Every method returns `Result`;
  permission first, then the `hr_core` gate on writes only (D-EMP-5); reads are
  never gated.
- `org-structure.repository.ts` — per-resource insert / findById (+lock) /
  findByCode / list / listOptions / update / softDelete, R2 reference counts,
  vacancy grouped count, org-chart level queries (roots, children, employees
  by department, unassigned, heads, positions by id), transaction.
- `org-structure.types.ts` — `PermissionChecker`, `ModuleGate`, `ScopeResolver`
  (org chart only), `CanDisableBlocker/Result`.
- `org-structure.permissions.ts` — LIST/CREATE/READ/UPDATE/DELETE per resource
  as `"<action>:hr_<resource>"`, plus `read_sensitive:hr_grade`.
- `org-structure.errors.ts` / `org-structure.error-map.ts` — 21 `HR_*` codes.
- `org-structure.mapper.ts` — per-resource DTO mappers; grade band nulled
  without `read_sensitive:hr_grade`, omitted from list items entirely.
- `org-structure.rules.ts` — `wouldCreateDepartmentCycle`, `vacancyForPosition`,
  `isDepartmentDeletable`, `isPositionDeletable`, `isGradeDeletable`,
  `isValidSalaryBand`.
- `deps.ts` — lazy singletons + Proxy exports; gate reads the entitlement
  snapshot (`hr_core`); default scope resolver returns "all" (see below).
- `hono-routes/` — one file per endpoint (25 total), operationIds
  `createDepartment`, `listDepartments`, `departmentOptions`, `getDepartment`,
  `updateDepartment`, `deleteDepartment` (same shape for position/branch/grade),
  `getOrgChart`. Mounted in `routes.ts` as `app.route("/orgStructure", …)`.
- `__tests__/` — service spec (fakes) + rules spec.
- `org-structure.routes.int.test.ts` — auth, authorization, entitlement,
  lifecycle, conflicts/validation, listing, tenant isolation, sensitive fields,
  org chart, scope.
- `packages/contracts/src/org-structure/` — constants, schemas, errors,
  locales en/ar (+ tests), barrel.
- `packages/db/src/schema/hr/hr-{departments,positions,branches,grades}.ts` +
  migration 0077 + snapshot + journal entry.
- `apps/server/src/api/intl/locales/org-structure/{en,ar}.json` — `errors.<CODE>`
  for all 21 codes (run `pnpm intl:generate` — `i18next.ts` is generated).

## Design decisions (see PROGRESS.md D-ORG-1…D-ORG-14)

- D-ORG-1: codes are client-supplied, unique per org; duplicates refuse with
  HR_<RESOURCE>_CODE_CONFLICT, 409 (new code class — employee's was dropped
  because its code is server-generated).
- D-ORG-2: branch/grade carry a single `name` (no nameAr) per the brief's table
  list; flagged as an open question for the PR.
- D-ORG-3: grade band min/max are nullable bigint minor units; CHECK min <= max.
- D-ORG-4: grade rank is an integer >= 1.
- D-ORG-5: headcount_planned is nullable; vacancyCount is null without a plan.
- D-ORG-6: org chart = department tree; employees per department arranged by
  manager_id; cross-department managers attach as roots of their own
  department; unassigned employees get their own roots.
- D-ORG-7: branch delete is NOT blocked by employee references (SPEC §4 R2
  lists department, position and grade only); open question recommends blocking.
- D-ORG-8: department delete is also blocked by child departments.
- D-ORG-9: when a department head employee is terminated, head_employee_id is
  cleared — NOT implemented here (employee service untouched); follow-up for
  the terminate path.
- D-ORG-10: grade band is sensitive (H7) behind `read_sensitive:hr_grade`
  (registry entry, mapper null, list omits); Bot-001 was asked in #479
  (comment 7342632855); a "no" is a one-line removal. No D-HR-21 access log
  (D-EMP-3/D-HR-21 OPEN).
- D-ORG-11: create always starts ACTIVE (service-set); INACTIVE via update.
- D-ORG-12: `canDisable` returns no blockers for this module (no DRAFT status,
  no approvals, soft refs can't orphan). The hr_core canDisable surface stays
  the employee service's.
- D-ORG-13: sidebar permission map has hrDepartment + hrPosition only —
  branches/grades have no sidebar entry, so their names are not
  SidebarOptionName (the type forbids them).
- D-ORG-14: module-deps.test.ts needs the `"org-structure": ["hr_core"]`
  DIR_PRODUCT_OVERRIDES entry (dir name maps to no registry key).
- D-EMP-5: permission check first, then module gate on writes; reads open.
- Scope (D-EMP-8) applies ONLY to the org chart's employee nodes (AC4); CRUD
  on the four resources is not scope-narrowed. Own/direct-reports paths are
  unit-tested with fakes.
- No HR_ORG_CHART_* error code: the chart has no domain failure — depth past
  the cap is a `truncated` flag, not an error.
- The 0077 snapshot was built by extending the 0076 snapshot in the exact
  drizzle-kit format (see build-snapshot.py in the backend work dir). The
  coordinator must verify it with `drizzle-kit generate` / `check`: if the
  tool disagrees, its output wins.

## Open questions (do not guess — see MANIFEST.md)

1. Branch/grade `nameAr`: single `name` per the brief — should they carry an
   Arabic name like departments/positions?
2. Branch delete: should employees referencing a branch block its deletion
   (same as department/position/grade)? Recommended: yes.
3. Position `departmentId` / `gradeId`: optional here — should a position
   require a department?
4. `read_sensitive:hr_grade`: Bot-001's answer in #479 (comment 7342632855)
   is pending; a "no" removes the registry action + permission + mapper flag.
5. D-ORG-9 follow-up: clearing `head_employee_id` on employee termination
   needs an employee-service change in a later PR.
6. No shared `enableHrCore` test-support helper exists yet; the int test
   enables `hr_core` inline (mirrors `setModuleOverride`, which hardcodes
   `module.crm` in its `organizationModules` insert).
7. Masked-get and own/direct-reports scope have no HTTP tests yet: both need
   a limited-permission member fixture / scoped grants (#464).

## Verification (coordinator / CI — not run in this build)

- `pnpm --filter @avuny/books-server test` (unit: service + rules specs)
- `pnpm --filter @avuny/contracts test` (schemas + constants + locales specs)
- `pnpm test:int` (integration: `org-structure.routes.int.test.ts`)
- `pnpm typecheck`, `pnpm lint` (after contracts + DB land, names in
  MANIFEST.md must be verified against them first)
- `pnpm --filter @avuny/books-server intl:generate` (after adding
  `locales/org-structure/{en,ar}.json`), then `openapi:generate` +
  `api:generate`, plus `routes:generate` (verify the /orgStructure mount
  survives it) and `drizzle-kit generate` / `check` for migration 0077
