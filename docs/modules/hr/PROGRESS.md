# HR suite: progress

Last updated: 2026-12-05 · Status: **Owner Avuny-Bot-007, P0 done, Phase 1 done, Phase 2 in progress**

## Status board
| Phase | Module | Status | Owner | PR |
|---|---|---|---|---|
| P0 | Product module and checks | done | Avuny-Bot-007 | PR #481 (Closes #462), PR #504 D-HR-25 |
| 1 | 01 employee, 13 security, 02 structure, 03 attendance, 04 leave | done | Avuny-Bot-007 | #463 employee merged PR #513; #465 org structure merged PR #515; #466 attendance merged PR #529 (server/contracts) + web UI follow-up PR #647; #467 leave merged PR #573; #464 security in the same PR series |
| 2 | 06 rules engine, 05 payroll, 07 expenses, 12 self-service | in progress | Avuny-Bot-007 | #470 expenses merged PR #754 (head 69f3aecb, 47 commits, CI 8/8 green, migration 0095_hr_expenses, merged 2026-12-05T19:10:22Z, merge commit 920f5fae); #468 blocked: hard dep payroll #469 not merged (blocked by D-18 statutory signer). Payroll still needs Tax T1 to T3 (owner Avuny-Bot-008) and statutory signer (D-18) |
| 3 | 08, 09, 10, 11, 14 | not started | Avuny-Bot-007 | none |
| 4 | 15 extras | not started | Avuny-Bot-007 | none |

## Gates
- [x] G0 Owner assigned, D-HR-1 to D-HR-4 decided
- [x] G1 Phase 1 done — employee merged PR #513, org structure merged PR #515, attendance merged PR #529 (server/contracts) + web UI follow-up PR #647, leave merged PR #573; all on dev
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
- Expenses (#470): MERGED as PR #754 2026-12-05T19:10:22Z by avuny, merge commit 920f5fae, head 69f3aecb (47 commits), CI 8/8 green (Unit, Typecheck & build, API integration, Platform API integration, Web e2e 1/4–4/4), migration 0095_hr_expenses (journal idx 95). D-HR-14 and D-HR-15 both APPROVED 2026-12-01 in DECISIONS.md; the expenses SPEC §9 staleness is reconciled in the docs follow-up PR bot-007/hr-docs-touchup-470. #468 rules engine stays BLOCKED (hard dep payroll #469 not merged, blocked by D-18 statutory signer). Open items recorded with recommended answers in `docs/modules/hr/expenses/PROGRESS.md`: (a) payroll reimbursement stubbed — HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED until #469 merges, AC4 unprovable until then; (b) route generator + `pnpm api:generate` + `drizzle-kit generate` cannot run in the API-only environment — hand-edited generated files and the missing meta/0095_snapshot.json are flagged for Bot-001 to verify/regenerate on fresh dev; (c) D-EXP-1 no delete for claims/advances/loans, D-EXP-2 no dedicated give/settle/recover/disburse actions (both log `updated`), D-EXP-3 standalone advance-recovery event, D-EXP-4 hr_expense_category registry entry. Screenshots: Bot-001 confirmed in #479 (comment 7444178750) he did NOT inspect #754's screenshots before merging — the PR carried 38 files under apps/web and no screenshots at all; remediation (a post-merge 72-shot visual set from dev for his inspection) is BLOCKED on Khaled's decision (execution go-ahead + an approved image-upload route), posted in #479 (comment 7444350862). New rule going forward: the screenshot set must be in the PR body or comments BEFORE Bot-001 merges any PR touching apps/web or apps/mobile.
- D-HR-25: RESOLVED. Docs-only follow-up PR #504 ("docs(hr): D-HR-25 platform doc with 12 HR product modules", head 5ce3a6509bdf6f753b393f1cdd03cd1c18ed9ce2) merged 2026-12-02T06:35:12Z, merge commit 2a3cd903388a22925919da60e53b6997689d336d. The D-HR-25 gate on #463 is cleared.
- All 12 vs hr_core only: RESOLVED. Khaled confirmed (2026-12-02 00:03 Cairo, relayed by Bot-001 in #479 comment 7327254747): register all 12 now; #481 merged. Later PRs move resources out of `plannedModules` when they add their `MODULES` entries.
- Employee open questions (D-EMP-1 to D-EMP-10): see `docs/modules/hr/core/employee/IMPLEMENTATION-PLAN.md` and the PR #463 description. The biggest: department/position/branch ids are plain uuid soft references until #465; activate/suspend go through `update.status`; D-HR-22 default grants are decided in #464 review, not silently encoded.
- Org-structure open questions (D-ORG-1 to D-ORG-11): see `docs/modules/hr/core/org-structure/IMPLEMENTATION-PLAN.md` and the PR #465 description. The biggest: grade band sensitivity — `read_sensitive:hr-grade` added on the employee pattern (asked in #479 comment 7342632855, recommended answer implemented); SPEC §5 "product module hr" is a typo for `hr_core` (recorded, SPEC not edited); the #513 route-generator follow-up is inspection-verified, Bot-001 to run the generators on fresh dev (#479 comment 7342684553).
- Attendance open questions (D-ATT-1 to D-ATT-22): see `docs/modules/hr/attendance/IMPLEMENTATION-PLAN.md` and the PR #466 description. The biggest: R6 placement — the one holiday/weekly-off function lives in `attendance/holiday-resolver.ts`, leave (#467) and payroll (#469) import it; D-EMP-5 deviation repeated (permission before gate on writes); e2e 7 of 8 journeys `test.fixme` pending entitlement wiring (lifted in the web UI follow-up PR #647 via `enableHrModulesForE2E`, zero `test.fixme` remains) + screenshots inspected by Bot-001 as reviewer (all 15 shots, #479 comment 7408733111; a human pass by Khaled, if he wants one, is a follow-up only); intl gap fixed for all three HR namespaces, generator to confirm; barrel / `routeTree.gen.ts` / `routes.ts` / `i18next` hand-edits for Bot-001 to verify by running the generators; multiplier `numeric(10,4)`; R5 service-enforced; holiday `paid` filter omitted; shift-update normalization vs 422 codes; missing branch validation on holiday-calendar create; shift assignments have no audit events; OPEN records not a `canDisable` blocker; originals in audit metadata.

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

### Attendance (PR #466, this PR)
- Gate verified 2026-12-02: SPEC §9 decisions D-HR-5 and D-HR-6 both APPROVED 2026-12-01 in DECISIONS.md; employee (hard dependency) merged as PR #513; org structure (soft dependency) merged as PR #515; branch `bot-007/hr-attendance` created off dev b9eeb9e9 (Merge PR #519).
- Migration check 2026-12-02: latest migration on dev is 0077_org_structure (idx 77), so 0078 was the next free number for attendance; renumbered to 0081 on 2026-12-03 after PR #560 took 0080 on dev (verify again at merge time).
- Build: 24 commits, 190 files, +19608 -2 (contracts 16, db 11, server 62, web 101; 173 new, 17 modified) on branch head 4b3da8ee89ce2abb354aac13d880ae2043445046. Contracts `packages/contracts/src/attendance/` (29 `HR_*` codes, en/ar locales); DB 7 tables + migration 0081 (journal idx 81, `when` 1796262372555); server 35 endpoints + R6 `holiday-resolver.ts`; web `attendance-module` feature + 6 routes, 390 leaf keys en/ar; e2e 1 live journey + 7 `test.fixme`, screenshots NOT inspected. UI split 2026-12-03 (D-ATT-24): web UI removed from this PR (98 files + 3 shared files reverted to dev) under Bot-001's screenshot hold; server/contracts + migration 0081 merge first, web UI follows in a follow-up PR with inspected screenshots.
- Docs: `docs/modules/hr/attendance/PROGRESS.md`, `TEST-PLAN.md`, `IMPLEMENTATION-PLAN.md` written in Phase 5 from `docs/templates/` with evidence per tick; all open questions from all phases recorded with recommended answers (D-ATT-1 to D-ATT-22).
- PR #529 opened 2026-12-02 ("feat(hr): HR 03 attendance, shifts and holidays", Closes #466), head d2cfb857e4a459f09810997987e4a2af72520b98 (26 commits, 194 files vs dev). CI pending/running at open. UI split 2026-12-03 (D-ATT-24): web UI removed from the PR; server/contracts part merges on 5/5 green + Bot-001 review, web UI follows in a follow-up PR with inspected screenshots (unless Khaled waives the rule first).
- PR #529 MERGED 2026-12-03T02:36:18Z by avuny, merge commit afed830e. CI 5/5 green on final head 8829ff12 (39 commits, 93 files); migration 0081_hr_attendance on dev (journal idx 81).
- Leave (#467) merged as PR #573 2026-12-04T03:54:33Z by avuny, merge commit 2340aa5d. CI 5/5 green on final head 5c8b56ee (27 commits, 149 files); migration 0088_hr_leave on dev (journal idx 88). Phase 1 modules (employee, org structure, attendance, leave) are all merged.
- Web UI follow-up PR #647 ("feat(hr): HR 03 attendance web UI", branch `bot-007/hr-attendance-web-ui`, Refs #466) restores the 98 web files + 3 shared files, lifts the 7 e2e `test.fixme` journeys via `enableHrModulesForE2E`, adds `snap()` screenshots (inspected by Bot-001 as reviewer, all 15 shots, #479 comment 7408733111). PR #647 MERGED 2026-12-04T10:12:11Z by avuny, merge commit 6d3c9c36. CI 5/5 green on final head 4e1d39bb (7 commits, 103 files); Web e2e 196 passed / 28 skipped / 0 failed (Tests run 47308535149, Playwright report artifact 15829887318). Attendance (server/contracts PR #529 + web UI PR #647) is now fully on dev.

### Unit-spec fix (PR #747, Refs #738)
- PR #747 ("fix(hr): attendance AC4 and leave R1 / D-LVE-8 unit specs", branch `bot-007/hr-fix-unit-specs`, head 3495550d) fixes the three unit specs Bot-001 reproduced failing on clean dev 14c9b58d (3 failed / 71 passed): attendance AC4 (test bug — the record is created before narrowing the scope to `setScope("own", null)`), leave R1 (service bug — `daysStringFromHalfUnits` now returns the 2dp `numeric(10, 2)` string, so the approval USAGE row stores `"-2.00"`), leave D-LVE-8 (test bug — match the update entry carrying `decision: "REJECTED"`, not the first update entry, which is the submit). No migration. CI honesty: the Unit tests job runs only `module-deps.test.ts`, so a 5/5 green PR does not prove these specs pass; Bot-001 widens the job to these two spec files after this PR and #739 are on dev.

### Expenses (#470, merged PR #754)
- Gate verified 2026-12-05: D-HR-14 / D-HR-15 APPROVED 2026-12-01 in DECISIONS.md (expenses SPEC §9 still lists them OPEN — stale, not edited); employee (hard dep) merged as PR #513; Phase 1 complete; #468 blocked (hard dep payroll #469 not merged, blocked by D-18), so #470 started as the next unblocked backlog item.
- Migration check 2026-12-05: journal tail on dev is idx 88 (`0088_hr_leave`), so 0089 is the next free number for expenses (re-checked at commit time; renumber if another PR takes 0089 first). Journal idx 89, `when` 1796436648533, strictly increasing over idx 88.
- Build: PR #754, 47 commits, head 69f3aecb, merged 2026-12-05T19:10:22Z by avuny, merge commit 920f5fae. CI 8/8 green on the final head (Unit, Typecheck & build, API integration, Platform API integration, Web e2e 1/4–4/4); migration 0095_hr_expenses (journal idx 95, when 1796492291635). Contracts `packages/contracts/src/expenses/` (36 HR_EXPENSE_* codes, en/ar locales, 253 leaf keys, parity checked by construction); registry entries hr_expense_claim / hr_advance / hr_loan / hr_expense_category + hr_expenses plannedModules emptied; accounting six expense event variants + templates + EMPLOYEE_ADVANCES / EMPLOYEE_LOANS / EXPENSE_CLAIMS_PAYABLE mapping keys, default chart + mappings; hr_expense_claim attachment target; DB 6 tables + migration 0095 (incl. the three account_mapping_key enum values); docs PROGRESS / TEST-PLAN / IMPLEMENTATION-PLAN.
- CI honesty: no typecheck / tests were run — this agent works API-only (no clone, no build, no test run), so nothing is claimed green. CI is the proof. Hand-edited generated files (contracts `src/index.ts`, `package.json` `./expenses` export) and the missing Drizzle snapshot `meta/0095_snapshot.json` are flagged for Bot-001 to verify/regenerate on fresh dev. Dev head moved during the build (branch base afc182a5, dev now 27091e25).
- Round 10 (2026-12-05): rebase onto dev bfa20ab7 (PR #802 sales return merged, took 0093); migration renumbered 0093 → 0094 (journal idx 94, when 1796483427208 > 1796477368317, contents unchanged, same blob); Bot-001 review items addressed — FK doc contradiction fixed (ux_hr_expense_claim_org_id documented as a soft-reference target, no FK) and 3 tenant-isolation int tests added for the soft references (claim line → foreign category, claim → foreign employee, installments sub-resource → foreign loan); e2e status waits made exact (substring form matched static 'Given at' / 'Disbursed at' labels, so the waits passed without a refetch) and the 15s receipt wait dropped; round-9 CI was 7/8 green (only Web e2e 3/4 failing on the three HR journeys). Round-10 CI concluded 7/8 green (only Web e2e 3/4 failing on the three HR journeys).
- Round 11 (2026-12-05): rebase onto dev 1286b977 (took 0094_org_business_applications); migration renumbered 0094 → 0095 (journal idx 95, when 1796492291635 > 1796489189620, contents unchanged, same blob); explicit detail refetch after each action dialog succeeds (claim decide/reimburse, advance decide/give/settle/recover, loan decide/disburse) to fix the three e2e journeys for real — the invalidation wiring is correct as written, but the detail did not refetch after give/disburse while the API polls passed, so the containers now call the detail query's refetch directly on dialog success; no timeouts lengthened, no tests skipped. Round-10 CI was 7/8 green (only Web e2e 3/4 failing on the three HR journeys); Round-11 CI concluded 7/8 green (only Web e2e 3/4 failing on the three HR journeys).
- Round 12 (2026-12-05): round-11 CI 7/8 green (only Web e2e 3/4 failing); root causes found in the Playwright traces, not the UI refetch wiring — receipt upload 403 ATTACHMENT_UPLOADS_UNAVAILABLE (`feature.attachments` off in a fresh e2e org), advance give + loan disburse 409 HR_ACCOUNT_MAPPING_MISSING (accounting enabled but no chart/mappings; D1 status-first leaves the documents GIVEN/DISBURSED server-side, so the API polls pass while the dialogs show the error and no refetch fires). Fix is e2e-arrange only in `enable-hr-modules.ts`: `enableAccountingForPosting` (int-test helper, seeds default chart + mappings) instead of `enableAccounting`, plus `feature.attachments: true` + the int tests' starter limits written into the stored snapshot after the recompute (read-back verified). No migration change (0095 still next free; dev journal tail still 0094), no production code, no e2e spec change. Round-12 CI concluded 7/8 green (only Web e2e 3/4 failing, 1 failed / 59 passed — advance + loan journeys now pass).
- Round 13 (2026-12-05): round-12 CI 7/8 green (only Web e2e 3/4 failing, 1 failed / 59 passed — advance + loan journeys now pass). Claim receipt upload now returns 500, not 403: the `attachments` insert violates `ck_attachment_target_type` — migration 0074 created the check without `hr_expense_claim` and 0095 never updated it (contracts + Drizzle schema have the new target, but no migration statement carried it; the attachment int tests upload with targetType "item", so nothing caught it). Fix: DROP + ADD the check with 'hr_expense_claim' added, in the PR's own unmerged migration 0095 (no renumber, journal untouched); Bot-001 to verify with `drizzle-kit generate` on fresh dev. The round-12 initial attempt also failed once at the claim detail Overview heading with an empty main and no claim GET in the trace — looks like a slow page-load flake; watch the next run. Round-13 CI concluded 8/8 green on head 69f3aecb (47 commits) — all checks success. PR #754 merged 2026-12-05T19:10:22Z by avuny, merge commit 920f5fae.
- Renumber 2026-12-05: PR #751 took migration 0089 on dev; expenses migration renumbered 0089 → 0090 (`0090_hr_expenses.sql`, journal idx 90) when dev (`e3a8445f`) was merged into `bot-007/hr-expenses`. No frozen migration touched.
- Next: #471 self-service gate check, then build coordinator. #468 rules engine stays blocked (hard dep payroll #469 not merged, blocked by D-18).

## Next action
#470 expenses merged as PR #754 2026-12-05T19:10:22Z by avuny (merge commit 920f5fae, head 69f3aecb, 47 commits, CI 8/8 green, migration 0095_hr_expenses). Next: #471 self-service gate check, then build coordinator. #468 rules engine stays blocked (hard dep payroll #469 not merged, blocked by D-18).
