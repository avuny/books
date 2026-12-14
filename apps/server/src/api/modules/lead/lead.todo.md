# Lead — server TODO (LP2 + LP4/LP5, issue #236)

Task overview: LP2 server for the CRM Lead resource (gate LG2), then
LP4 reporting/disable (gate LG4) and LP5 hardening/acceptance (gate
LG5). Branch: `bot-005/crm-lead-p4-p5` (from `bot-005/crm-lead-p3` head
bf56bd6f, PR #249 open, NOT merged; P1 #244, P2 #246 also open).
LP1 done: contracts, registry, migration 0051. LP2 done: service,
lifecycle, routes, integration tests (written, not run — no test DB).
LP3 done on the p3 branch: web lead-module.
Companion files: `packages/contracts/src/lead/lead.todo.md` (LP1+LP4-01),
`packages/db/src/schema/crm/crm.todo.md` (LP1-03),
`apps/web/src/features/lead-module/lead.todo.md` (LP3+LP5),
`~/workspace/books-bot-005/crm-split/lead/{SPEC,IMPLEMENTATION-PLAN,TEST-PLAN}.md`.
Do NOT merge, do NOT push to dev/main, do NOT create the PR (coordinator does that).
Do NOT edit `docs/modules/crm/lead/TEST-PLAN.md` or `PROGRESS.md` here —
they live only on the PR #231 branch, not on dev.

## Acceptance — LEAD-AC1–AC8 map (LP5-02)

"Verified" = a named test passes in this VM. Integration rows are
WRITTEN but NOT run (no Docker/Postgres/`.env.test` in this VM —
`test:int` cannot start); they are marked as such, not as passing.
E2E rows are `test.fixme` (LP3 blocker: no plan entitles `module.crm`,
no Playwright browsers in this VM).

| AC | Status | Evidence (named test) |
|---|---|---|
| LEAD-AC1 create, no Party | Verified (unit); int written, not run | unit `lead.service.spec.ts > creates a lead as NEW without creating a Party (LEAD-R2)` — Party port never called. Int `lead.routes.int.test.ts > creates, reads, lists, options, updates, deletes, then 404s` covers the create path but does NOT assert zero new Parties — gap, see Blocked. |
| LEAD-AC2 qualify bar | Verified (unit); int written, not run | unit `qualifies a NEW lead with a contact channel (LEAD-R4)` + `refuses to qualify…` (bar fail). Int `refuses to qualify a lead with no contact channel (LEAD-R4)`. |
| LEAD-AC3 disqualify reason | Verified (unit); int written, not run | unit `disqualifies with a reason and stores it (LEAD-R6)` + reason-required reject. Int `disqualifies with a reason and reopens back to NEW` + `rejects a missing disqualify reason with 422`. |
| LEAD-AC4 convert exactly once | Verified (unit); int + e2e written, not run | unit `converts a QUALIFIED lead: one Party, role verified, lead CONVERTED (LEAD-R5)`, `rejects a second convert and creates no second Party`. Int `converts a qualified lead into a CUSTOMER party, exactly once`. E2E `crm-lead.e2e.ts > convert flow` is `test.fixme`. |
| LEAD-AC5 tenant isolation | Verified (unit); int written, not run | unit `returns 404 for another organization's lead (LEAD-R1)` + list scoping. Int `keeps Org A's lead out of Org B's list, options and get` + outsider 403 on every route. |
| LEAD-AC6 disable, retain, re-enable | Verified (unit); int written, not run | unit `retains data while disabled and restores writes on re-enable (LEAD-AC6)` (LP4-02) + `rejects %s writes while crm is disabled` for all 7 write methods. Int `retains data while disabled and restores writes on re-enable (LEAD-AC6)` + `blocks writes while crm is disabled but leaves reads open`. |
| LEAD-AC7 Sales disabled | Verified (unit); int written, not run; e2e fixme; web view branch untested | unit `runs create → qualify → convert with Sales disabled and creates no Sales document (LEAD-AC7)` (LP4-02). Int `runs create → qualify → convert with Sales disabled and creates no Sales document (LEAD-AC7)` (asserts 0 sales orders + 0 sales invoices). E2E `convert flow with Sales disabled` is `test.fixme`. Web: the Sales-disabled notice branch in `convert-lead-dialog-view.tsx` has no rendered-component test (no @testing-library — LP3 blocker); the preview builder is covered by `lead-preview.test.ts`. |
| LEAD-AC8 audit every transition | Verified (unit); int NOT verified (no read endpoint) | unit `audits every transition end to end with actor, org and from/to (LEAD-AC8)` (LP4-02: create/qualify/convert/disqualify/reopen, one entry each, metadata ids/field names only) + `writes audit metadata with ids and field names only, no personal data (LEAD-R10)`. Int: NOT verified — no activity-log read endpoint exists, so no int test can observe audit entries (same gap as the web timeline, LP3 todo). Do not claim int coverage. |

## Pending

- [ ] LP5-02 int/e2e rows above (need a test DB + Playwright + a plan
  that entitles `module.crm`) — not doable in this VM, see Blocked
- [ ] LEAD-AC1 int assertion: zero new Parties on create (see Blocked)

## In Progress

(none — LP4+LP5 complete except the Blocked items)

## Completed

- [x] LP4-01 reporting (SPEC §10): contracts
  `LeadConversionReportQuery/ReportSchema`, repository
  `countConversionOutcomes` (grouped by source, inclusive whole-day
  window on `created_at`), service `conversionReport` (`list:lead`,
  no module gate — a read), route `GET
  /organizations/{orgId}/crm/leads/reports/conversion-rate`
  (`leadConversionRate`, registered before `/{leadId}`), unit tests
  proving the rate matches live counts (5 tests) — completed:
  2026-11-29 18:38, commit ec408583
- [x] LP4-02 disable/suspend + Sales-disabled (SPEC §3.4, LEAD-AC6/AC7)
  + audit end to end (LEAD-AC8): unit round-trip, Sales-disabled full
  flow, audit sequence tests; int tests written (report 401/403,
  disable/re-enable, Sales-disabled with 0 sales orders/invoices,
  report counts vs live list) — completed: 2026-11-29 18:42, commit
  c0eece77
- [x] LP5-01 full verify — completed: 2026-11-29 18:48 (see
  Verification; test:int and e2e NOT run — no test DB / Playwright)
- [x] LP5-02 acceptance map — completed: 2026-11-29 18:50 (table
  above; TEST-PLAN.md NOT edited — it lives only on PR #231)
- [x] LP5-03 registry/docs/release notes — completed: 2026-11-29
  18:50 (`docs/features/REGISTRY.md` crm/lead row, CHANGELOG
  Unreleased entry finalised, SPEC.md endpoint rows, todos updated)
- [x] Push branch `bot-005/crm-lead-p4-p5` via PAT git-data API
  (`/tmp/push-lead-p4-p5.py`, recreated — the LP2/LP3 drivers were
  lost when /tmp was cleaned; blobs→trees→commits→ref, no force) —
  completed: 2026-11-29 18:56. Remote branch already existed at the
  base bf56bd6f (created by the coordinator); the ref was PATCHed, not
  created. Remote SHAs differ from local ones (the API normalizes
  commit bytes) but trees, messages, author and dates are identical
  (verified by fetch + `git diff --stat` = empty). Remote commits:
  LP4-01 2c9e5a83, LP4-02 978ba3fd, LP5 4919fde5. No PR created —
  branch returned for the coordinator to PR.
- [x] LP2 push (branch `bot-005/crm-lead-p2`) via PAT git-data API
  (`/tmp/push-lead-p2.py`, blobs→trees→commits→ref, no force) —
  completed: 2026-11-29 20:00. Remote branch already existed at the
  base 6f0cb7b4 (created by the coordinator); the ref was PATCHed, not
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

- [ ] LEAD-AC1 int assertion (zero new Parties on create): no int test
  asserts the Party count around a Lead create — the lifecycle test
  covers create but never counts Parties. Needs a small int addition
  (count parties before/after create) on a machine with a test DB.
- [ ] LEAD-AC8 int assertion: no activity-log read endpoint exists, so
  no int test can observe audit entries. Needs either a read endpoint
  (activity split) or a direct-DB read in the int test (against the
  int-test skill's arrange-through-API rule — owner call).
- [ ] test:int + e2e cannot run in this VM: no Docker, no Postgres
  client, no `.env.test`, no Playwright browsers. LP4-01/LP4-02 int
  tests and the 4 e2e `test.fixme` (LP3 blocker: no plan entitles
  `module.crm`) are unwritten-in-effect until a machine with a test DB
  runs them.
- [ ] Owner membership: the service does NOT validate that `ownerId` is
  a member of the org (no membership port exists for Lead in v1; the DB FK
  only guarantees the user exists). OPEN — confirm with the owner whether
  v1 must reject non-member owners. (Carried from LP2.)

## Decisions and Notes

- LP4/LP5 decisions (2026-11-29):
  - LP4-01 reporting follows the AR-aging report pattern (service query
    + GET route, permission checked in the service): service method
    `conversionReport` + route `GET
    /organizations/{orgId}/crm/leads/reports/conversion-rate`
    (operationId `leadConversionRate`). No new reporting framework, no
    reporting table — the rate is derived live from `crm_leads`.
  - Report period is an inclusive whole-day window on `created_at`
    (P&L/dashboard convention); `from`/`to` are YYYY-MM-DD, `from <=
    to` enforced by the Zod schema (422 otherwise). Rate is `null`
    when nothing reached a terminal outcome; leads with no source group
    under a `null` source row (no invented `UNSPECIFIED` enum value);
    soft-deleted and other-org rows are excluded.
  - LP4-02 read behaviour while disabled is UNCHANGED by design: reads
    (list/get/options/report) stay open while `crm` is disabled (LP2
    decision — retention + audit visibility; TEST-PLAN LEAD-AC6 only
    requires writes to be 403). No new gate invented. The dashboard
    pattern gates its widget reads because the widget IS the module's
    content; Lead reads are the retained data itself.
  - Sales-disabled (LEAD-AC7) is proven structurally as well as by
    test: the Lead service has no Sales port in its deps, so no Lead
    flow can consult or create Sales state. The int test additionally
    asserts 0 sales orders + 0 sales invoices after the full flow.
  - LP4-02 test-support: `setModuleOverride` upserts the
    `(orgId, key)` override (enableCrm previously used
    `onConflictDoNothing`, which would have silently kept the old
    value on a disable-after-enable); `enableCrm` now uses the same
    helper, behaviour for fresh orgs unchanged.
  - LP5-01 lint: `apps/server` has NO eslint config (eslint 9 exits
    "couldn't find an eslint.config file"), so server lint is tsc +
    vitest, per the task. Contracts eslint (`src/lead/`) clean; web
    eslint clean.
  - LP5-01 full server unit: 12 failures in 5 files (auth crypto, otp
    crypto, forgot-password, geo routes, health) — all pre-existing
    and environmental: `loadConfig` fails on missing env vars in this
    VM (DATABASE_URL, secrets, EMAIL_FROM undefined); health returns
    500 for the same reason. None touches Lead code; the same 12 fail
    with Lead work stashed. Lead files: 70/70 pass.
  - LP3 quick win NOT done: `dir="ltr"` on the lead-form email/phone
    inputs. `InputField` has no `dir` prop (it does not forward one to
    `Input`), and the task forbids refactoring it. The details view
    already renders email/phone as `<bdi dir="ltr">` (Party pattern),
    so display is covered; only the form inputs lack it. Adding a
    `dir` prop to shared `InputField` is a UI-kit change for another
    owner — recorded here, not done.
  - Do NOT lift the 4 e2e `test.fixme` (not done — e2e cannot run here).
  - `sync:i18n:check` NOT run in write mode (LP3: would rename `crm`
    → `lead`). Locale parity re-checked read-only: OK (122 keys).
  - OpenAPI/Orval NOT regenerated: no new web hook is consumed yet
    (the report has no web view in this slice); `openapi.json` and
    `apps/web/src/api/` are gitignored generated artifacts. The route
    is in the OpenAPI document when generated (`leadConversionRate`).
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

## Modified Files (LP4-01, commit ec408583)

- `packages/contracts/src/lead/schemas.ts` — `LeadConversionReportQuerySchema`
  (`from`/`to` YYYY-MM-DD, `from <= to`, optional `source`),
  `LeadConversionRateRowSchema`, `LeadConversionReportSchema` (rate
  `number 0..1 | null`); `schemas.test.ts` — query validation + report
  shape tests (2 tests).
- `apps/server/src/api/modules/lead/lead.repository.ts` —
  `countConversionOutcomes` (Drizzle `groupBy(source, status)`,
  terminal statuses only, alive rows only).
- `apps/server/src/api/modules/lead/testing.ts` — fake
  `countConversionOutcomes` mirroring the real query.
- `apps/server/src/api/modules/lead/lead.service.ts` —
  `conversionReport` (permission `list:lead` first, no module gate,
  rate math + per-source rows, null-source row).
- `apps/server/src/api/modules/lead/hono-routes/lead-conversion-report.route.ts`
  (new) + `hono-routes/index.ts` (registered before `/{leadId}`).
- `apps/server/src/api/modules/lead/__tests__/lead.service.spec.ts` —
  5 report tests (rate math, null rate, period/source filters,
  null-source row, permission denial).
- `packages/contracts/src/lead/SPEC.md` (§D row) and
  `apps/server/src/api/modules/lead/SPEC.md` (§B row, §C method) —
  report endpoint documented.

## Modified Files (LP4-02, commit c0eece77)

- `apps/server/src/api/modules/lead/__tests__/lead.service.spec.ts` —
  3 tests: disable/re-enable round-trip (LEAD-AC6), Sales-disabled
  full flow (LEAD-AC7), audit end to end (LEAD-AC8).
- `apps/server/src/api/modules/lead/lead.routes.int.test.ts` — report
  401/outsider-403 + counts-vs-live-list + period/source/422 tests;
  disable/re-enable round-trip; Sales-disabled full flow (0 sales
  orders + 0 sales invoices). Written, NOT run (no test DB).
- `apps/server/src/api/test-support/factories.ts` — `setModuleOverride`
  (upsert), `disableCrm`, `disableSales`; `enableCrm` refactored onto
  the helper (same behaviour for fresh orgs).
- `apps/server/src/api/modules/lead/testing.ts` — type fix for the fake
  `countConversionOutcomes` source cast.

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

## Verification (LP4+LP5, 2026-11-29)

- Contracts: `tsc --noEmit` exit 0; build (`tsx
  ./scripts/generate-barrel.ts && tsc -p tsconfig.build.json`) exit 0,
  no barrel/package.json diff; `vitest run` (full package) → 61 files,
  467 tests pass; `eslint src/lead/` clean.
- Server typecheck (low-memory
  `NODE_OPTIONS=--max-old-space-size=1400 ./node_modules/.bin/tsc
  --noEmit`): exit 0 with the report route, the new int tests and the
  factories helpers included.
- Server unit (lead): `vitest run --project unit
  src/api/modules/lead/__tests__/` → 2 files, 70 tests pass (62 LP2
  + 5 report LP4-01 + 3 LP4-02 disable/Sales/audit).
- Server unit (full package): 102 files, 1185 pass, 12 fail — all 12
  pre-existing and environmental (auth crypto, otp crypto,
  forgot-password, geo routes, health: `loadConfig` fails on missing
  env vars in this VM; same 12 fail with Lead work stashed).
- Web: `tsc -b --noEmit` exit 0; `eslint src/features/lead-module/
  src/i18n/` clean; `vitest run` → 63 files, 275 tests pass;
  `vite build` exit 0 (routeTree unchanged — no new web routes).
- Locale parity (read-only): `check-locale-parity.mjs
  packages/contracts/src/lead/locales` → OK (122 keys).
- Integration (LP4-01/LP4-02): WRITTEN but NOT run — no Docker
  (`docker: command not found`), no Postgres client, no `.env.test`
  in this VM (same as LP2-04). The int-test file typechecks (server
  `tsc --noEmit` exit 0 covers it).
- E2E: NOT run — no Playwright browsers (`~/.cache/ms-playwright`
  absent); the 4 e2e `test.fixme` stay in place.

## Next Steps

1. Push `bot-005/crm-lead-p4-p5` via the PAT git-data API (adapt
   `/tmp/push-lead-p3.py`); verify remote SHAs/trees after push.
2. Return branch/commits to the coordinator for the PR (refs #236;
   PRs #244/#246/#249 open, unmerged). Do NOT create the PR, do NOT
   merge.
3. Where a test DB exists, run `pnpm --filter @avuny/books-server
   test:int` for `lead.routes.int.test.ts` (LP4-01 report + LP4-02
   disable/re-enable + Sales-disabled) and add the LEAD-AC1 zero-Party
   int assertion (see Blocked).
4. E2E needs a plan that entitles `module.crm` + Playwright browsers
   before the 4 `test.fixme` can be lifted (LP3 blocker, unchanged).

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
