# Lead — server TODO (LP2, issue #236)

Task overview: LP2 server for the CRM Lead resource (gate LG2).
Branch: `bot-005/crm-lead-p2` (from `bot-005/crm-lead-p1` head 6f0cb7b4,
PR #244 open, NOT merged). LP1 done: contracts, registry, migration 0051.
Companion files: `packages/contracts/src/lead/lead.todo.md` (LP1),
`packages/db/src/schema/crm/crm.todo.md` (LP1-03),
`~/workspace/books-bot-005/crm-split/lead/{SPEC,IMPLEMENTATION-PLAN,TEST-PLAN}.md`.
Do NOT merge, do NOT push to dev/main, do NOT create the PR (coordinator does that).

## Pending

- [ ] LP2-01 service: repository, mapper, rules, service, errors/error-map,
  permissions, types, deps, testing, unit tests
- [ ] LP2-02 lifecycle: qualify/disqualify/convert/reopen + audit (in service)
- [ ] LP2-03 RBAC + routes: sidebar map, SYSTEM_ROLES, server locales,
  10 route files, mount, OpenAPI + client regen
- [ ] LP2-04 integration tests: `lead.routes.int.test.ts`, run if test DB available

## In Progress

(none — LP2 complete)

## Completed

- [x] Push branch via PAT git-data API (`/tmp/push-lead-p2.py`,
  blobs→trees→commits→ref, no force) — completed: 2026-11-29 20:00.
  Remote branch `bot-005/crm-lead-p2` already existed at the base
  6f0cb7b4 (created by the coordinator); the ref was PATCHed, not
  created. Remote SHAs differ from local ones (the API normalizes
  commit bytes) but trees, messages, author and dates are identical
  (verified by fetch + `git diff --stat` = empty). Remote commits:
  LP2-01 d6272dac, LP2-02 68df7948, LP2-03 d8df77f2, LP2-04 925d2edc.
  No PR created — branch returned for the coordinator to PR.
- [x] LP2-04 integration tests (`lead.routes.int.test.ts`, `enableCrm`
  test-support helper) — written, NOT run locally (no Docker/Postgres
  in this VM; `test:int` fails at global setup with `fetch failed`) —
  completed: 2026-11-29 19:52
- [x] LP2-03 RBAC + routes (sidebar map, Viewer `list:lead`, server
  locales + intl:generate, 10 hono-routes, mount `/lead`, OpenAPI +
  Orval client) — completed: 2026-11-29 19:46
- [x] LP2-02 lifecycle (qualify/disqualify/convert/reopen + audit,
  Party port via Party service, D1 write order) — completed:
  2026-11-29 19:40

- [x] LP2-01 service core (create/get/list/listOptions/update/delete,
  repository, mapper, rules, errors/error-map, permissions, types, deps,
  testing, SPEC.md) + contracts support (`DeleteLeadResponseSchema`,
  crm→purchasing soft-dep) — completed: 2026-11-29 19:35

## Blocked

- (none)

## Decisions and Notes

- LP0 deviations (from task, MUST follow, do not redo):
  - No requireModule helper: gate is a service-level entitlement check
    following the dashboard pattern
    (`apps/server/src/api/modules/dashboard/dashboard.service.ts:150-161`,
    `getModuleStates`, `states[product] !== "enabled"` fails
    `CRM_MODULE_DISABLED` 403). **Permission checked BEFORE entitlement.**
    (Contracts lead SPEC.md §D says "the module gate runs before the
    permission check" — superseded by this LP0 decision; dashboard pattern
    is membership → permission → entitlement.)
  - Audit: SPEC LEAD-R10 says same transaction, but repo pattern is
    after-commit and the Neon HTTP driver has no real transactions (D1).
    Chosen: after-commit via the ActivityLog port (`log`, no `opts.tx`),
    same as the Party service. The port supports `opts.tx`, but with no
    real transactions it buys no atomicity.
  - Conversion requires actor to hold `create:customer` (Party create checks
    it internally, `party.service.ts:57-62`). Party errors mapped in the
    Lead service: `party_missing` → `CRM_PARTY_NOT_FOUND` 404,
    `role_missing` → `CRM_PARTY_NOT_FOUND` 404,
    `inactive` → `CRM_PARTY_ROLE_NOT_ACTIVE` 422 (SPEC §6.5: 422, not the
    Party map's 409 for `PARTY_ROLE_INACTIVE`). Party used via the Party
    service only (customerAdapter precedent in
    `apps/server/src/api/modules/sales-order/deps.ts:95-101`); never query
    Party tables.
  - Service method naming is repo convention: `create/get/list/listOptions/
    update/delete` + `qualify/disqualify/convert/reopen` — NOT
    `createLead/getLead/…` names.
  - `qualifyLead` guard widened in v1 to accept `NEW` or `CONTACTED`
    (no `markContacted` endpoint).
  - DELETE is soft-delete (first in repo): service sets `deleted_at`,
    lists exclude, get → 404, reject when Lead has Opportunities — no
    Opportunity code yet (`crm_opportunities` does not exist); the check
    is a repository stub returning 0 with a TODO. Do NOT create the
    opportunities table. Interim error for the blocked delete is
    `CRM_INVALID_TRANSITION` 409 (no dedicated code exists in
    `LeadErrorCode`); the Deal split must confirm or add one.
  - `UpdateLeadSchema` is not `.strict()` — LEAD-R7 enforced in service:
    reject any `status` field in the patch with `CRM_INVALID_TRANSITION`
    409. The route passes the raw body (`c.req.json()`) alongside the
    validated body so the service can see the stripped key.
- Entitlement gate scope (LP2 decision): writes only (`create`, `update`,
  `delete`, `qualify`, `disqualify`, `convert`, `reopen`). Reads (`list`,
  `listOptions`, `get`) are NOT gated — data stays readable while disabled
  (retention + audit visibility, LEAD-AC8); TEST-PLAN LEAD-AC6 only
  requires writes to be 403. Revisit at LP4-02 if the owner wants reads
  gated too.
- ModuleGate port: `getModuleStates(orgId)` returning
  `Partial<Record<ProductModuleKey, ModuleState>>`, wired in `deps.ts`
  via `getEntitlementSnapshot(db, orgId)` exactly like
  `dashboard.repository.ts:33-40`.
- `crm` is in no system plan's module list, so a fresh org has state
  `locked` for `crm`. Integration tests enable it per-org with a
  test-support helper that inserts an `organization_entitlement_overrides`
  row (`module.crm = true`, kind `module`) and drops the stored snapshot
  row so the next read recomputes. No endpoint can produce that state,
  so direct DB setup is allowed by the integration-test skill.
- Convert write order (D1): Party create FIRST (via Party service), then
  verify the CUSTOMER role is active via the Party port, then mark the
  Lead `CONVERTED` with `converted_party_id`. If Party create fails the
  Lead stays `QUALIFIED` (recoverable). If the Lead update fails after
  the Party was created, an orphan Party exists and a retry would create
  a second Party — no rollback is possible on the Neon HTTP driver;
  recorded as a D1 caveat, not hidden.
- Convert Party mapping (LP2 decision, SPEC §3.3 does not fix fields):
  `partyType` = `ORGANIZATION` when `companyName` is set, else `PERSON`;
  `displayName` = `companyName ?? contactName`; `legalName` = `companyName`
  (org only); emails/phones from the Lead snapshot (primary when present);
  roles `["CUSTOMER"]`; no addresses, no salutation.
- Options `name` = `companyName ?? contactName` (display name for selectors).
- List order: `createdAt` desc, `id` desc (newest first).
- `operationId`s are verb-first camelCase (`leadList`, `createLead`,
  `getLead`, `qualifyLead`, …) so Orval generates the hooks named in the
  plan (`useLeadList`, `useCreateLead`, …) — `use` + PascalCase(operationId).
- `crm` soft-depends on `purchasing` (added in LP2-01): the Lead service
  imports the Party module, whose registry products are `sales` +
  `purchasing`; `module-deps.test.ts` requires both edges declared.
  The existing `sales` soft-dep reason is unchanged.
- SYSTEM_ROLES (LP2-03): Administrator (`allow("*","*")`) already covers
  all lead actions; no Sales/Manager roles exist (Team manager is a
  member-management role, no lead grants). Viewer (`allow("*","read")`)
  covers `read:lead` but NOT `list:lead` (no list/read aliasing in
  `rbac.ts`), so Viewer gains `allow("lead", "list")`. The contracts
  SPEC §F claim "Viewer already covers lead with no role change" is
  wrong for `list` — recorded here.
- Delete response: no `DeleteLeadResponseSchema` existed in LP1 contracts,
  so one was added in LP2-01 (`{ id }`, item-module pattern).
- Owner membership: the service does NOT validate that `ownerId` is a
  member of the org (no membership port exists for Lead in v1; the DB FK
  only guarantees the user exists). OPEN — confirm with the owner whether
  v1 must reject non-member owners.
- Qualify-bar failure (LEAD-R4) has no dedicated error code, so it
  returns `CRM_INVALID_TRANSITION` 409 with an explanatory message.
- Concurrency: two parallel converts cannot be serialized on the Neon
  HTTP driver (no real transactions/locks); the sequential second-convert
  409 test is the acceptance bar. No parallel-convert integration test
  (would be flaky by construction).
- Disqualify reason over HTTP: the route schema requires a non-empty
  reason, so a missing/blank reason returns 422 VALIDATION_ERROR before
  the service ever sees it; `CRM_DISQUALIFY_REASON_REQUIRED` is
  reachable only by direct service callers and is covered by the unit
  tests, not the integration tests.
- Status-in-patch over HTTP (LEAD-R7): the update route has a
  pre-validation guard that answers 409 `CRM_INVALID_TRANSITION`
  directly when the raw patch carries a `status` key — the OpenAPI
  validator strips the unknown key before the handler runs, so without
  the guard a status-only PATCH died with 422 and never reached the
  service check. The service remains the authoritative LEAD-R7 check
  for direct callers.

## Modified Files (LP2-04)

- `apps/server/src/api/modules/lead/lead.routes.int.test.ts` (new) —
  scenario table: 401 on all 10 routes; outsider 403 on every read and
  write; writes 403 CRM_MODULE_DISABLED while crm disabled, reads 200;
  lifecycle create→get→list→options→update→delete→get 404; qualify
  (bar pass, bar fail 409, double qualify 409); disqualify + reopen
  (reason cleared, reopen-from-NEW 409); convert (from NEW 409
  CRM_CONVERSION_REQUIRES_QUALIFIED, Party CUSTOMER verified via party
  GET, second convert 409 CRM_LEAD_ALREADY_CONVERTED); 404 on all id
  routes; LEAD-R7 status-in-patch 409; create validation 422s;
  disqualify missing/blank reason 422 VALIDATION_ERROR; listing
  pagination/filters/search; options cursor pagination; tenant
  isolation. Skipped: concurrency (no parallel-convert test — Neon
  HTTP driver cannot serialize it; recorded under Decisions).
- `apps/server/src/api/test-support/factories.ts` — `enableCrm(orgId)`
  helper (override `module.crm = true` + delete stored snapshot so the
  next read recomputes).

## Modified Files (LP2-03)

- `packages/contracts/src/role/system-roles.ts` — Viewer gains
  `allow("lead", "list")` (no list/read aliasing in `rbac.ts`)
- `apps/server/src/api/modules/sidebar/sidebar.permission-map.ts` —
  `lead: "lead"` (also fixes the pre-existing LP1 typecheck error)
- `apps/server/src/api/intl/locales/lead/{en,ar}.json` (new, errors
  only) + regenerated `apps/server/src/api/intl/i18next.ts`,
  `i18next.d.ts` (`intl:generate`)
- `apps/server/src/api/modules/lead/hono-routes/` (new): `_shared.ts`,
  `module-routes.types.ts`, 10 route files, `index.ts` (options
  registered before `/{leadId}`)
- `apps/server/src/api/modules/lead/index.ts` — exports `leadRoutes`,
  `createLeadRoutes`
- `apps/server/src/api/routes.ts` — mounts `leadRoutes` at `/lead`
  (regenerated via `routes:generate`)

## Modified Files

- `packages/contracts/src/lead/schemas.ts` — `DeleteLeadResponseSchema`
  (`{ id }`, item-module pattern; LP1 had no delete response schema)
- `packages/contracts/src/modules/product-modules.ts` — crm soft-depends
  on `purchasing` (Party service import; `module-deps.test.ts` requires
  both sales + purchasing edges declared)
- `apps/server/src/api/modules/lead/lead.types.ts` (new)
- `apps/server/src/api/modules/lead/lead.rules.ts` (new)
- `apps/server/src/api/modules/lead/lead.repository.ts` (new)
- `apps/server/src/api/modules/lead/lead.mapper.ts` (new)
- `apps/server/src/api/modules/lead/lead.permissions.ts` (new)
- `apps/server/src/api/modules/lead/lead.errors.ts` (new)
- `apps/server/src/api/modules/lead/lead.error-map.ts` (new)
- `apps/server/src/api/modules/lead/lead.service.ts` (new; LP2-01 core
  methods only — lifecycle methods added in LP2-02)
- `apps/server/src/api/modules/lead/deps.ts` (new)
- `apps/server/src/api/modules/lead/testing.ts` (new)
- `apps/server/src/api/modules/lead/index.ts` (new; the `leadRoutes`
  export lands with the routes in LP2-03)
- `apps/server/src/api/modules/lead/SPEC.md` (new)
- `apps/server/src/api/modules/lead/lead.todo.md` (new, this file)
- `apps/server/src/api/modules/lead/__tests__/lead.service.spec.ts` (new;
  LP2-01 core tests only — lifecycle tests added in LP2-02)
- `apps/server/src/api/modules/lead/__tests__/lead.rules.spec.ts` (new)

## Verification

- Contracts: `tsc --noEmit` exit 0; build
  (`tsx ./scripts/generate-barrel.ts && tsc -p tsconfig.build.json`)
  exit 0, no barrel/package.json diff; `vitest run src/lead src/modules
  src/role` → 6 files, 30 tests pass; `eslint src/lead/schemas.ts
  src/modules/product-modules.ts` clean.
- Server unit (LP2-01 core): `vitest run --project unit
  src/api/modules/lead/__tests__/ src/api/modules/module-deps.test.ts`
  → 3 files, 30 tests pass (26 lead core + 4 module-deps).
- Server typecheck (low-memory `NODE_OPTIONS=--max-old-space-size=1400
  ./node_modules/.bin/tsc --noEmit`): exit 0 after LP2-03 — the
  pre-existing sidebar error is fixed by the `lead: "lead"` map entry.
- Server unit (LP2-02 full): `vitest run --project unit
  src/api/modules/lead/__tests__/` → 2 files, 62 tests pass
  (2026-11-29 19:40; re-verified 19:44 after routes landed).
- Contracts: after the Viewer `allow("lead", "list")` edit, build
  (`tsx ./scripts/generate-barrel.ts && tsc -p tsconfig.build.json`)
  exit 0, no barrel/package.json diff; `vitest run src/lead src/modules
  src/role` → 6 files, 30 tests pass (2026-11-29 17:41).
- OpenAPI: `tsx ./scripts/generate-openapi.ts` exit 0; all 10 lead
  operationIds (`leadList`, `leadOptions`, `createLead`, `getLead`,
  `updateLead`, `deleteLead`, `qualifyLead`, `disqualifyLead`,
  `convertLead`, `reopenLead`) present in `openapi/openapi.json`
  (gitignored generated artifact). Orval: `VITE_API_URL=
  http://localhost:3000 ./node_modules/.bin/orval` exit 0; all 10
  `use*Lead*` hooks generated in gitignored `apps/web/src/api/index.ts`.
- Integration (LP2-04): `lead.routes.int.test.ts` WRITTEN but NOT run —
  no Docker (`docker info` fails), no Postgres client, no `.env.test`
  in this VM. `vitest run --project integration
  src/api/modules/lead/lead.routes.int.test.ts` fails at global setup
  with `Serialized Error: fetch failed` (the harness cannot reach a
  test database). Server `tsc --noEmit` (low-memory) exit 0 with the
  int-test file and the `enableCrm` helper included, so the test file
  at least typechecks.
- Server unit (LP2-04 re-verified): `vitest run --project unit
  src/api/modules/lead/__tests__/` → 2 files, 62 tests pass.
- Server typecheck (low-memory `NODE_OPTIONS=--max-old-space-size=1400
  ./node_modules/.bin/tsc --noEmit`): exactly 1 error, and it is
  PRE-EXISTING on the LP1 base — `sidebar.permission-map.ts` is missing
  the `lead` entry, so it no longer satisfies
  `Record<SidebarOptionName, string>` (LP1 added the registry sidebar
  option). Verified by stashing LP2 work and re-running tsc on
  6f0cb7b4: same single error. LP2-01 adds zero new typecheck errors.
  Fixed in LP2-03 by adding `lead: "lead"` to the map.
- Server lint: `apps/server` has NO `eslint.config.js` on HEAD
  (pre-existing gap); `eslint .` fails there on a clean tree. Lint
  verification for LP2 is via tsc + vitest; recorded, not fixed here
  (repo-wide change, out of scope).

## Next Steps

1. Coordinator: open the PR from `bot-005/crm-lead-p2` to `dev`
   (4 LP2 commits on top of 6f0cb7b4; remote HEAD 925d2edc).
2. Run `pnpm --filter @avuny/books-server test:int lead` where a test
   DB exists — `lead.routes.int.test.ts` was written but never run.
3. LP3 web (lead UI) per issue #236; note the sidebar CRM group
   already exists in the registry from LP1.

## PR #246 CI fix (2026-11-29 20:35)

- [x] CI failure: `API integration tests` job 141440312133 — 12/15 tests in
  `lead.routes.int.test.ts` failed, all with 403 `CRM_MODULE_DISABLED`
  (`Expected success with status 201, got 403 {"code":"CRM_MODULE_DISABLED"}`).
  Log-verified from the job logs (signed-URL download, `/tmp/pr246-logs.raw`).
- [x] Root cause: `enableCrm` (test-support `factories.ts`) inserted only the
  admin override (`module.crm = true`, the entitlement) and deleted the
  snapshot. `crm` is `switchable` with `defaultOn: false`, so with no
  `organization_modules` switch row the resolver (R2) yields state `"off"`
  and the Lead gate rejects writes. Proven with the real pure resolver:
  override-only → `{entitled: true, switchedOn: false, state: "off"}`;
  override + switch → `state: "enabled"` (temp test, deleted after run).
- [x] Fix: `enableCrm` now also upserts
  `organizationModules { moduleKey: "module.crm", enabled: true }`
  (onConflictDoUpdate to `enabled: true`) before deleting the snapshot.
  One file: `apps/server/src/api/test-support/factories.ts`.
- [x] Local verification: server typecheck (`turbo typecheck
  --filter=@avuny/books-server`) 9/9 tasks pass; lead unit tests 62/62;
  entitlements unit tests 53/53. `test:int` NOT run locally — no Docker,
  no Postgres, no `.env.test` in this VM (integration attempt hangs at
  global setup waiting for the test DB). CI recheck is the coordinator's.
