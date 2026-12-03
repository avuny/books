# HR suite: progress

Last updated: 2026-12-03 · Status: **Owner Avuny-Bot-007, P0 done, Phase 1 in progress**

## Status board
| Phase | Module | Status | Owner | PR |
|---|---|---|---|---|
| P0 | Product module and checks | done | Avuny-Bot-007 | PR #481 (Closes #462), PR #504 D-HR-25 |
| 1 | 01 employee, 13 security, 02 structure, 03 attendance, 04 leave | in progress | Avuny-Bot-007 | #463 employee merged PR #513; #465 org structure merged PR #515; #466 attendance merged PR #529; #467 leave in progress (branch bot-007/hr-leave, Closes #467, migration 0084); #464 security in the same PR series |
| 2 | 06 rules engine, 05 payroll, 07 expenses, 12 self-service | not started | Avuny-Bot-007 | blocked: payroll needs Tax T1 to T3 (owner Avuny-Bot-008) and statutory signer (D-18) |
| 3 | 08, 09, 10, 11, 14 | not started | Avuny-Bot-007 | none |
| 4 | 15 extras | not started | Avuny-Bot-007 | none |

## Gates
- [x] G0 Owner assigned, D-HR-1 to D-HR-4 decided
- [ ] G1 Phase 1 done
- [ ] G2 Phase 2 done
- [ ] G3 Phase 3 done

## Verification log

Phase 0 repository checks (SPEC section 10), verified on dev head 8588458cbd350304323dfe54640ce28b22fb8417 via the GitHub REST API, 2026-12-01.

### 1. Product catalog and registry format
- `packages/contracts/src/modules/product-modules.ts`: `PRODUCT_MODULE_KEYS` line 18, `ProductModuleSpec` lines 38-60 (`dependsOn` line 41, `switchable` line 50, `defaultOn` line 52, `showLocked` line 54, `plannedModules` line 59), `crm` entry line 205 with `switchable: true` line 224, `defaultOn: false` line 225, `showLocked: true` line 226.
- `packages/contracts/src/modules/registry.ts`: `SIDEBAR_GROUPS` line 31, `crm` line 34, `MODULES` line 92, `lead` entry lines 195-215 with `product: "crm"` line 196 and `requiresModuleEnabled: true` line 202.
- `packages/contracts/src/modules/catalog.ts`: `MODULE_CATALOG` is derived from the registry by scanning each module `product` key, with a load-time acyclicity guard on hard dependencies.
- `packages/contracts/src/modules/catalog.test.ts`: a product module with no registry modules must have a non-empty `plannedModules` note, every dependency must be a real product module, and the hard graph must be acyclic. All 12 HR entries in PR 1 have `plannedModules`, so no test change is needed for this rule.
- Icon `users-round` is already used in the repo: `registry.ts` line 136 for `organization_user`, and `apps/web/src/features/organization/dashboard/org-dashboard-sidebar.tsx` (GitHub code search, 2026-12-01).

### 2. Organization feature switch
- `packages/entitlements/src/feature-switch.ts`: `FeatureFactsProvider` line 20, `setOrganizationFeature` line 32, `organizationFeatures` insert line 69 with `onConflictDoUpdate` on `(orgId, featureKey)`.
- `apps/server/src/api/modules/organization-feature/feature-facts.ts`: `FEATURE_FACTS` record, supplied by the owning module, and `featureFactsProvider`.
- No table named `organization_features` is defined in `packages/db/src/schema/organization/organizations.ts`: a text search of that file for `branch` and for `organization_features` returned no match. The table is imported by `feature-switch.ts` line 1 from `@avuny/db` and used by the insert at line 69.
- PR 1 adds product modules, not `feature.*` keys. No feature-switch change is needed in this PR.

### 3. Branch concept
- No existing organisation branch concept was found. `packages/db/src/schema/organization/organizations.ts` has no branch field (search above returned no match).
- `packages/db/src/schema/warehouse/warehouse.ts` line 81 defines the `warehouses` table: physical and virtual warehouses (storage sites), not organisation branches.
- Answer: HR-only work units, `hr_branch` as a planned resource in `hr_core`, per D-HR-4.

### 4. Party service surface
- `apps/server/src/api/modules/party/party.service.ts`: `createPartyService` line 40, `create` line 51, `get` line 291, `list` line 312, `assertActiveRole` line 369.
- `apps/server/src/api/modules/party/deps.ts`: `getPartyService` line 19. `apps/server/src/api/modules/party/party.types.ts`: `PartyService` line 11 is the return type of `createPartyService`.
- The employee link to Party is optional (D-HR-2) and is built in PR 2, not in PR 1.

### 5. Accounting service surface
- `apps/server/src/api/modules/accounting/accounting.service.ts`: `postBusinessEvent` line 846, idempotent on (event type, sourceId) in the comment lines 841-843, duplicate posts fail with `JOURNAL_ENTRY_DUPLICATE_SOURCE` and create nothing, posting goes through `writeEntry`.
- `apps/server/src/api/modules/accounting/deps.ts`: `getAccountingService` line 17.
- `docs/modules/hr/ACCOUNTING.md` section 1: a business operation names a mapping key, never an account, and posts through `postBusinessEvent`. Section 7: the accounting PR (new mapping keys, default accounts, templates) is not started and needs accountant approval under D-HR-11. No accounting code is touched in PR 1, and HR never posts its own journals.

### 6. Attachments module status
- `docs/modules/attachments/SPEC.md` section 1: status draft, no code. No upload or attachment feature exists and the server has no multipart upload route. The only stored bytes are generated export chunks (`export_files`, bytea), which are temporary and removed by retention.
- HR must not store bytes until the attachments module exists.

### 7. Roles: how built-in role grants are seeded for a new resource
- `packages/contracts/src/role/system-roles.ts`: `SYSTEM_ROLES` are Administrator, Team manager and Viewer only. No HR roles exist yet.
- `apps/server/src/api/modules/role/role.seed.ts`: `syncSystemRoles` line 33, with `SYSTEM_ROLES` as the default line 35. The comment lines 29-30 say adding a module or action needs nothing here: the columns are plain text and wildcard statements already cover it.
- Adding a module or action needs a registry entry only; sync makes system roles exactly match `SYSTEM_ROLES`.
- `seed-change.ts` could not be verified: `packages/contracts/src/role/seed-change.ts` returned 404, and it is not in the `apps/server/src/api/modules/role` directory listing. The operative file is `role.seed.ts` above. No role seed change is needed in PR 1.
- No new resource or action exists in PR 1, so no role locale labels are added. `packages/contracts/src/role/locales/en.json` has the `lead` and `assembly_order` pattern for when a new resource lands.

### 8. Activity log action registration
- `apps/server/src/api/modules/activity-log/activity-log.port.ts`: `ActivityLog` with `log(entry, opts?: ActivityLogOptions)`, where `opts.tx` makes the write atomic with the business change.
- `packages/contracts/src/activity-log/constants.ts`: `ActivityLogAction` is derived from the registry `MODULES` events, as `<module>.<event>`. The header comment says rows keep their action string forever, so never remove or rename an event that has shipped.
- No new activity-log event is added in PR 1, because no new registry module or action is added.

### Registry, sidebar and test notes for PR 1
- No sidebar permission map line is added. `apps/server/src/api/modules/sidebar/sidebar.permission-map.ts` maps one line per sidebar resource (`lead`, `opportunity`, `crm_activity` are present). PR 1 adds no `MODULES` entry and no sidebar item, so no new sidebar resource exists to map. `packages/contracts/src/sidebar/constants.ts` reads `SIDEBAR_GROUPS` and the modules, so the new `hr` group appears with no options until a later PR adds one.
- No `catalog.test.ts` or `module-deps.test.ts` change is needed. `apps/server/src/api/modules/module-deps.test.ts` classifies every server module dir through `INFRA_DIRS` and `DIR_PRODUCT_OVERRIDES`; PR 1 adds no new server directory, so no override is needed. All soft edges in PR 1 name real product modules and carry a reason, as that test requires.
- Two soft edges in `REGISTRY.md` section 2 are descriptive, not single module keys, so no soft edge is encoded for them in PR 1: `hr_self_service` on "each owning HR module" and `hr_reports` on "every module a report reads". They are recorded as comments in `product-modules.ts` and gate on their owning modules when those cards and reports land.

## Decision log
See [`DECISIONS.md`](DECISIONS.md). D-HR-1 to D-HR-27 are APPROVED 2026-12-01.

## Open questions
- D-HR-25: RESOLVED. Docs-only follow-up PR #504 ("docs(hr): D-HR-25 platform doc with 12 HR product modules", head 5ce3a6509bdf6f753b393f1cdd03cd1c18ed9ce2) merged 2026-12-02T06:35:12Z, merge commit 2a3cd903388a22925919da60e53b6997689d336d. The D-HR-25 gate on #463 is cleared.
- All 12 vs hr_core only: RESOLVED. Khaled confirmed (2026-12-02 00:03 Cairo, relayed by Bot-001 in #479 comment 7327254747): register all 12 now; #481 merged. Later PRs move resources out of `plannedModules` when they add their `MODULES` entries.
- Employee open questions (D-EMP-1 to D-EMP-10): see `docs/modules/hr/core/employee/IMPLEMENTATION-PLAN.md` and the PR #463 description. The biggest: department/position/branch ids are plain uuid soft references until #465; activate/suspend go through `update.status`; D-HR-22 default grants are decided in #464 review, not silently encoded.
- Org-structure open questions (D-ORG-1 to D-ORG-11): see `docs/modules/hr/core/org-structure/IMPLEMENTATION-PLAN.md` and the PR #465 description. The biggest: grade band sensitivity — `read_sensitive:hr-grade` added on the employee pattern (asked in #479 comment 7342632855, recommended answer implemented); SPEC §5 "product module hr" is a typo for `hr_core` (recorded, SPEC not edited); the #513 route-generator follow-up is inspection-verified, Bot-001 to run the generators on fresh dev (#479 comment 7342684553).
- Attendance open questions (D-ATT-1 to D-ATT-22): see `docs/modules/hr/attendance/IMPLEMENTATION-PLAN.md` and the PR #466 description. The biggest: R6 placement — the one holiday/weekly-off function lives in `attendance/holiday-resolver.ts`, leave (#467) and payroll (#469) import it; D-EMP-5 deviation repeated (permission before gate on writes); e2e 7 of 8 journeys `test.fixme` pending entitlement wiring + screenshots NOT inspected; intl gap fixed for all three HR namespaces, generator to confirm; barrel / `routeTree.gen.ts` / `routes.ts` / `i18next` hand-edits for Bot-001 to verify by running the generators; multiplier `numeric(10,4)`; R5 service-enforced; holiday `paid` filter omitted; shift-update normalization vs 422 codes; missing branch validation on holiday-calendar create; shift assignments have no audit events; OPEN records not a `canDisable` blocker; originals in audit metadata. PR #529 merged 2026-12-03T02:36:18Z (server/contracts + migration 0081 only); the web UI follows in a follow-up PR with inspected screenshots.
- Leave open questions (D-LVE-1 to D-LVE-13): see `docs/modules/hr/leave/IMPLEMENTATION-PLAN.md` and the PR #467 description. The biggest: `delete:hr_leave_request` — SPEC §5 lists it, REGISTRY.md §4 + NAV.md §2 omit it; recommended answer NO delete, CANCELLED only; half-day counting resolved as integer half-units (D-LVE-5, reconciliation 2026-12-03); accrual idempotency (unique key + re-run guard, recommended) — but the accrual job creates NO rows in v1, no rate exists in the surface (D-LVE-11, open for Bot-001/Khaled); R5 excused leave via attendance reading approved leave (no attendance rows written, recommended); REJECTED logs `hr_leave_request.updated` (D-LVE-8); no "my employee" endpoint, balances need a concrete employee id (D-LVE-12); D-EMP-5 deviation repeated; statutory types seeded DRAFT only (D-HR-8); screenshots must be inspected from the start — Khaled decision 2026-12-03 06:19 Cairo, no waiver.

## DoD exception
- Phase 0 and registry PRs are docs plus contracts registry only, not a full module, per `KICKOFF.md` section 5 and issue #462. The full definition of done applies from employee PR 2 onward.

## Verification log (Phase 1)

### D-HR-25 follow-up (PR #504)
- PR #504 merged 2026-12-02T06:35:12Z by avuny, merge commit 2a3cd903388a22925919da60e53b6997689d336d. `docs/modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md`: single `hr` catalog row replaced by the 12 HR product modules from PR #481; accounting row, §5.2, §6.2, §10.5 and §12.2 updated. CI 5/5 green on head 5ce3a6509bdf6f753b393f1cdd03cd1c18ed9ce2. D-HR-25 gate on #463 cleared.

### Employee (PR #513)
- PR #513 merged 2026-12-02T08:35:54Z by avuny, merge commit bb931caba99f2cdc43b16aa770c5ea8cd1c54ad8. HR 01 employee master (#463, Refs #464): contracts, `hr_employees` plus contract/history/contact/bank tables (migration 0076), and the `employee` registry resource (product module `hr_core`). CI 5/5 green on final head 25a2e65919994600755c0f8902964a2675dd0c17. Employee master is now on dev; next is #465 org structure.

### Org structure (PR #515, merged)
- Gate verified 2026-12-02: SPEC §9 decision D-HR-4 APPROVED 2026-12-01 in DECISIONS.md; employee (hard dependency) merged as PR #513; branch `bot-007/hr-org-structure` created off dev bb931cab (the #513 merge commit).
- Migration check 2026-12-02: latest migration on dev is 0076_hr_employee.sql, so 0077 is the next free number for org structure (verify again at merge time).
- #479 questions on record: comment 7342632855 (grade band sensitivity, recommended answer implemented as D-ORG-3) and comment 7342684553 (route-generator follow-up, inspection-verified match, Bot-001 to run generators on fresh dev).
- TODO: PR #465 CI 5/5 green, Bot-001 review and merge — PR #515 merged 2026-12-02T12:36:03Z by avuny, merge commit 729310418c4708539ce97f8060c11b2f0bb28508. Org structure is now on dev; next is #466 attendance.

### Attendance (PR #529, merged)
- Gate verified 2026-12-02: SPEC §9 decisions D-HR-5 and D-HR-6 both APPROVED 2026-12-01 in DECISIONS.md; employee (hard dependency) merged as PR #513; org structure (soft dependency) merged as PR #515; branch `bot-007/hr-attendance` created off dev b9eeb9e9 (Merge PR #519).
- Migration check 2026-12-02: latest migration on dev is 0077_org_structure (idx 77), so 0078 was the next free number for attendance; renumbered to 0081 on 2026-12-03 after PR #560 took 0080 on dev (verify again at merge time).
- Build: 24 commits, 190 files, +19608 -2 (contracts 16, db 11, server 62, web 101; 173 new, 17 modified) on branch head 4b3da8ee89ce2abb354aac13d880ae2043445046. Contracts `packages/contracts/src/attendance/` (29 `HR_*` codes, en/ar locales); DB 7 tables + migration 0081 (journal idx 81, `when` 1796262372555); server 35 endpoints + R6 `holiday-resolver.ts`; web `attendance-module` feature + 6 routes, 390 leaf keys en/ar; e2e 1 live journey + 7 `test.fixme`, screenshots NOT inspected. UI split 2026-12-03 (D-ATT-24): web UI removed from this PR (98 files + 3 shared files reverted to dev) under Bot-001's screenshot hold; server/contracts + migration 0081 merge first, web UI follows in a follow-up PR with inspected screenshots.
- Docs: `docs/modules/hr/attendance/PROGRESS.md`, `TEST-PLAN.md`, `IMPLEMENTATION-PLAN.md` written in Phase 5 from `docs/templates/` with evidence per tick; all open questions from all phases recorded with recommended answers (D-ATT-1 to D-ATT-22).
- PR #529 opened 2026-12-02 ("feat(hr): HR 03 attendance, shifts and holidays", Closes #466), head d2cfb857e4a459f09810997987e4a2af72520b98 (26 commits, 194 files vs dev). CI pending/running at open. PR #529 merged 2026-12-03T02:36:18Z by avuny, merge commit afed830e5376b1e64af2e914a66cbeb2218b492f, head 8829ff12a39516c83116458af2a066861c1fc208 (39 commits, 93 files), CI 5/5 green. Server/contracts + migration 0081 only; web UI follows in a follow-up PR with inspected screenshots (manifest `~/workspace/hr-work/split-529/web-ui-manifest.json`).

### Leave (PR #467, in progress)
- Gate verified 2026-12-03: SPEC §9 decisions D-HR-7, D-HR-8 and D-HR-26 all APPROVED 2026-12-01 in DECISIONS.md; employee (hard dependency) merged as PR #513; attendance (hard dependency, R6 holiday resolver) merged as PR #529; branch `bot-007/hr-leave` off dev f33158b8 (branch base per kickoff handoff — not verified via the API by the docs agent; coordinator confirms at branch time).
- Migration check 2026-12-03: latest migration on dev is 0081_hr_attendance (idx 81, PR #529), so 0082 was the next free number for leave at branch time. Renumbered 0082 → 0083 on 2026-12-03 after PR #592 (tax T5) took 0082 on dev, then 0083 → 0084 after PR #597 took 0083 on dev (D-9 merge-order rule); latest on dev is now 0083_tax_sales_adoption (verify again at merge time).
- Docs: `docs/modules/hr/leave/PROGRESS.md`, `TEST-PLAN.md`, `IMPLEMENTATION-PLAN.md` written 2026-12-03 from `docs/templates/` with evidence per tick; all open questions recorded with recommended answers (D-LVE-1 to D-LVE-9); reconciled 2026-12-03 into one surface (24 error codes, 22 routes, integer half-units, D-LVE-8 reject event, D-LVE-11/D-LVE-12/D-LVE-13 added, old D-LVE-8 renumbered D-LVE-10).
- TODO: PR #467 CI 5/5 green, Bot-001 review and merge — PR number, head SHA, merge commit here when they exist. Nothing is ticked without that evidence. Screenshots must be inspected before merge (Khaled decision 2026-12-03 06:19 Cairo, no waiver).

## Next action
#467 leave — build in progress on branch `bot-007/hr-leave` (Closes #467, migration 0084): contracts, DB migration, service, routes, RBAC, web en/ar with inspected screenshots from the start, e2e, per `docs/modules/hr/kickoff/04-leave.md`, importing the R6 holiday resolver from attendance. Five-agent drafts reconciled 2026-12-03 into one surface (contracts as source of truth; 22 routes, 24 error codes, integer half-units). PR opens when the build is done; merge on CI 5/5 green + Bot-001 review, promptly. After leave merges, Phase 1 completes (G1) and the next module is #469 payroll (Phase 2, blocked on Tax T1–T3 and D-18).
