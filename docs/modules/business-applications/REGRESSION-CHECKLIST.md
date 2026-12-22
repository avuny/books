# Regression Checklist — Business Applications P9 (#625)

Criterion-by-criterion evidence map for #625, "[Business Applications] P9 —
Regression, migration cleanup and release". This file is slice 1 of #625:
regression-checklist prep only. It claims no criterion closed. A criterion
closes only when the slice that owns it has merged to `dev` and its evidence
has been re-verified on the merged tree (a run, a capture, or a quoted
response at the exact head — never a code read alone).

Opened as a draft under the v0.11.0 candidate freeze on `dev`
(`eb7d6361733078b3ef773720b3ee00ad7ee6fa95` at branch time); restacked onto
`dev` `e8d8c614f512bb7fc29ec154c09138dea3b06c63` on 2026-12-21 after the
freeze lifted for the Ready queue, with every cited path, script, and draft
head below re-verified at that base. It undrafts only when named for a Ready
slot on the coordinator board; no `dev` → `main`, tag, or deploy from this
lane.

First criterion this slice closes on merge: **criterion 9** (POS explicitly
deferred), via the deferral record in §9 below. Criterion 1's evidence map is
started here and is not claimed.

## Slice plan

| Slice | Criteria | Scope |
| ----- | -------- | ----- |
| 1 (merged, PR #1941) | 9 first; 1 map started | This checklist; POS deferral record (§9) |
| 2 (merged, PR #1968) | 2, 3 | Catalog/seed/entitlement scope: no config bypass of entitlement/resource/readiness; seed never overwrites drafts/published |
| 3 (this PR) | 4, 5 | Organization assignments isolated/versioned/reversible; global system roles global, role migration safe |
| 4 | 6, 7 | No fixed App Mode list as competing truth; canonical routes, old data, pending offline writes preserved |
| 5 | 1, 8 | V1 Definition of Done evidence sweep; full CI run listed with exact commands (§8); release/rollback notes |

## 1. Every V1 Definition of Done in Business Applications SPEC has evidence.

Evidence on `dev` today: the V1 list is SPEC.md §15 (15 items). Partial
evidence is recorded in PROGRESS.md (verification log and delivery issue map)
and TEST-PLAN.md (P2/P3/P7 evidence notes). #622 (web shell) and #623
(mobile) are closed; #624 (POS) is open at 3/7 and is not part of this lane.
No single document yet maps each SPEC §15 item to its evidence.

Still owed: the item-by-item map itself, with each item pointing at a merged
PR, a named test that exists on `dev`, or an explicit deferral. Owned by
slice 5, after slices 2–4 land their evidence. Not claimed by this slice.

## 2. No application configuration bypasses entitlement, resource permission or module readiness.

Evidence on `dev` today: TEST-PLAN.md §1/§6 record the required proof
(inclusion does not grant entitlement; mode access never grants business
permission; fallback cannot escalate). Test files present on `dev` include
`apps/server/src/api/modules/workspace/workspace.gate.spec.ts`,
`workspace.non-grant.spec.ts`, `workspace.assemble.spec.ts`,
`workspace.routes.int.test.ts`, and
`packages/contracts/src/navigation/resolver.test.ts`. PROGRESS.md records the
#622 slice-4 never-POS fallback and server-side re-filtering as merged.

Slice 2 (merged, PR #1968) adds the P9 negative matrix and closes the gaps the
2026-12-20 audit found on this path:

- Global destinations no longer hard-code `entitled: true`:
  `assembleGlobalDestinations` takes the entitlement snapshot's module
  states, core globals stay entitled, and `global.tax` (owned by the `tax`
  product) is offered only when tax is enabled, mirroring the legacy
  navigation resolver. Unit proof in `workspace.assemble.spec.ts`
  ("a non-core global is entitled only when its product module is
  enabled"); route proof in `workspace.routes.int.test.ts` ("the tax
  global follows tax entitlement, core globals do not").
- The publish validator refuses a module or widget assignment whose
  catalog entry is ready on neither platform (TEST-PLAN §3); web-only and
  mobile-only entries still publish. Proof in
  `packages/contracts/src/platform-admin/business-applications.test.ts`
  ("readiness at publish").
- The assigned-application read verifies its pin like the workspace
  repository: active application, published pinned version, retired mode
  identities excluded. Proof in `assigned-application.int.test.ts`.
- Negative-matrix route cases in `workspace.routes.int.test.ts`:
  entitled + permitted but not included in the assigned published version
  stays absent; a composed destination and widget unready on mobile are
  absent at `platform=mobile` and present on web.

Named bounds, not hidden: the legacy navigation endpoint still offers
entitled + permitted destinations outside the assigned composition
(inclusion fallback) — that removal is slice 4 / #735, and criterion 2
closes on the workspace path with this bound named (coordinator default,
2026-12-20). The module gate's deliberate fail-open when the entitlement
read itself throws, and the deliberately ungated `sync` route group,
stand as recorded in the audit. Criteria tick only after this slice
merges and the evidence is re-verified on the merged tree.

## 3. No seed overwrites Business Application drafts or published configurations.

Evidence on `dev` today: BA-D11 (PROGRESS.md decision log) settles the rule.
Seed/snapshot tests present on `dev` include
`apps/server/src/api/modules/business-applications/app-catalog.seed.int.test.ts`,
`general-business.seed.int.test.ts`, and
`apps/platform-server/src/api/modules/platform-business-application/organization-backfill.service.int.test.ts`
(never-overwrite and rollback-keeps-modified-rows cases, per TEST-PLAN.md
§4). PROGRESS.md's P1 acceptance (2026-12-08) records six of seven P1
criteria evidenced, with seed-safety against admin-owned composition the
then-unproven seventh.

Slice 2 (merged, PR #1968) adds the whole-chain proof:
`seed-chain.int.test.ts` runs the four BA seeds in `seed.ts` order
(catalog snapshot with a changed catalog, so the writing path runs;
General Business composition; app types; preview assignment) against an
admin-edited published version with an open draft beside it and an
organization assignment, twice, asserting every admin-owned row
byte-identical after each run, plus the assignment seed's
different-version-pinned `skipped` case. The catalog-only leg already
existed on `dev` (`app-catalog.seed.int.test.ts`, "never updates or
deletes admin-owned application data across changed-catalog runs");
PROGRESS's P1 criterion-6 "unproven" text predates it and is corrected
there. Named bound: the preview-org assignment seed re-creates a primary
assignment an admin removed for that one preview organization —
accepted preview-only (coordinator default, 2026-12-20); production has
no preview organization. Criterion ticks only after merge +
re-verification on the merged tree.

## 4. Organization assignments are isolated, versioned and reversible.

Evidence on `dev` today: PROGRESS.md records P3 (#734) slices merged in
#812, #816, #826, #834, #838, plus the General Business backfill proof and
the guarded backfill CLI (#1867, entry point only, no production run).
Test files present on `dev` include
`organization-assignment.schema.int.test.ts`,
`organization-assignment.service.int.test.ts`,
`organization-assignment.isolation.int.test.ts`,
`organization-rollout.service.int.test.ts`, and
`version-revert.int.test.ts` (all under
`apps/platform-server/src/api/modules/platform-business-application/`), with
coverage notes in TEST-PLAN.md §3–§4.

Slice 3 (this PR) adds the retired-previous-pin walk to
`organization-rollout.service.int.test.ts`: pin v1, roll out v2, retire v1,
rollback refused (`VERSION_NOT_PUBLISHED`), and — the named reversibility
boundary — version-revert of the retired v1 is also refused
(`REVERT_SOURCE_NOT_PUBLISHED`), so a retired previous pin has no one-step
recovery; recovery is publishing a new version carrying the wanted
composition and re-pinning to it, after which rollback swaps again, with
assignment and audit rows asserted at each step. Only one previous pin is
retained by design; deeper history lives in audit before/after.

Named bounds: the production backfill/rollout run (BA-OPEN-4) is not claimed
by this slice and remains an owner-approved step; criterion 4 is evidenced
by mechanism plus integration runs (slice-3 proposed default, coordinator
ruling pending). P9 re-verification is the CI integration run at this PR's
exact head, quoted in the PR body; the criterion ticks only after merge and
re-verification on the merged tree.

## 5. Global system roles remain global; role migration is reviewed and safe.

Evidence on `dev` today: BA-D10 (PROGRESS.md decision log) settles the rule.
Test files present on `dev` include
`packages/contracts/src/role/system-roles.test.ts`,
`packages/contracts/src/role/mode-access.test.ts`,
`apps/server/src/api/modules/role/role.mode-access.spec.ts`,
`role.mode-access.backfill.int.test.ts`, `role.rbac.spec.ts`, and
`apps/platform-server/src/api/modules/platform-role/platform-role.seed.int.test.ts`.
TEST-PLAN.md §5 lists the required dynamic-RBAC proof.

Slice 3 (this PR) closes the two evidence gaps and the one code gap the
2026-12-21 audit found:

- New `role.system-roles-global.int.test.ts` runs the seed sync and the
  mode-access backfill against a real database: a planted tenant-specific
  mode statement and extra business statement on a global role are removed
  by `syncSystemRoles`, every `org_id IS NULL` role then exactly matches its
  `SYSTEM_ROLES` definition, a custom role's historical mode statement
  survives both migrations, a stale registry-removed statement is deleted
  from a custom role (pinned as intended), the backfill grants the assigned
  mode exactly once and adds nothing on a second run, and a cap-breaching
  role blocks every backfill write until removed.
- The mode-access backfill is now organization-catalog-aware: the loader
  joins each custom role's assigned catalog and the planner grants only
  reachable modes inside it, naming skipped unassigned modes in the plan
  notes; an empty or unknown catalog grants nothing. Unit proof in
  `role.mode-access.spec.ts`; loader proof in
  `role.mode-access.backfill.int.test.ts` (assigned `inventory` granted,
  unassigned `sales` left ungranted across both applies).

Named bounds: no production mode-access preflight/apply run is claimed —
criterion 5 is evidenced by the reviewed mechanism (read-only preflight,
explicit `--apply`) plus integration runs (slice-3 proposed default,
coordinator ruling pending). Migration-path cache invalidation stays
TTL-bounded (60 s; the wired cache is a no-op) as recorded in
`role.mode-access.seed.ts`. The criterion ticks only after merge and
re-verification on the merged tree.

## 6. No fixed App Mode list remains as a competing source of truth.

Evidence on `dev` today: PROGRESS.md records that the web shell consumes the
server workspace response (#622 slices 1–4 merged) and that literal
`APP_MODES` deletion was left to #735 because the registry is still the
catalog/seed/role source. `APP_MODES` references still exist on `dev`
(verified by search at branch time), including in
`packages/contracts/src/modes/registry.ts`, `modes/derive.ts`,
`navigation/resolver.ts`, `app-catalog/catalog.ts`, and server/mobile
consumers.

Still owed: consumer-by-consumer migration proof and removal (or a recorded
ruling that a remaining reference is derivation input, not competing truth),
with compatibility adapter tests passing first, per #625 scope item 7.
Owned by slice 4.

## 7. Canonical routes, old data and pending offline writes are preserved.

Evidence on `dev` today: PROGRESS.md records the canonical workspace route
`/organization/$orgId/workspace?mode=` unchanged through #622, and #623
closed with unit-level offline-continuity proof (TEST-PLAN.md §7: mode-switch
preservation boundary, navigation-cache envelope, `drainOutbox` client
outcomes). Test files present on `dev` include
`apps/mobile/src/features/workspace-module/lib/navigation-cache.test.ts` and
`navigation-cache-persistence.test.ts`.

Still owed: device-level offline proof (queued write surviving a mode switch
on device, server replay leg) and en/ar captures, which TEST-PLAN.md §7
records as still owed and blocked on #439/#788; plus a P9 old-data/route
regression pass. Owned by slice 4; the device leg stays bounded by #439.

## 8. All applicable tests/checks pass in CI and are listed with exact commands.

Exact commands (script names verified against the root and workspace
`package.json` files on `dev` at branch time; nothing here is invented):

```bash
pnpm typecheck        # turbo typecheck, whole monorepo
pnpm lint             # turbo lint
pnpm build            # turbo build
pnpm check:error-maps
pnpm check:test-assertions
pnpm --filter @avuny/contracts test
pnpm --filter @avuny/books-server test        # unit, no database
pnpm test:int         # test DB up, then @avuny/books-server test:int
pnpm --filter @avuny/platform-server test
pnpm --filter @avuny/platform-server test:int
pnpm --filter @avuny/books-web test
pnpm test:e2e         # test DB up, then @avuny/books-web e2e (Playwright)
pnpm --filter @avuny/books-mobile test
pnpm --filter @avuny/books-mobile typecheck
```

CI of record is `.github/workflows/tests.yml` (unit tests, migrations-match
schema, API integration tests in 4 shards, platform API integration tests,
web e2e in 10 shards), plus `merge-gate.yml` and `captures.yml`.

Still owed: the full run itself, on the merged tree,
with results quoted per command. This slice runs no test suite; it only
lists the commands. Owned by slice 5.

## 9. POS is explicitly deferred if its independent prerequisites are not ready.

**POS is deferred from V1 unless its prerequisites land and the owner rules
otherwise.** This section is the deferral record; criterion 9 is the first
criterion slice 1 closes on merge.

State on `dev` today: POS is `beta` in the mode registry
(`packages/contracts/src/modes/registry.ts`) and is not admitted to the
General Business surface (`packages/contracts/src/app-catalog/catalog.ts`:
POS is `beta`, beta/planned modes join when ready). #624 (POS specialized
mode) is open at 3/7 under avuny-agent-009; its remaining criteria are
blocked on the terminal workflow (register/shift/till/branch/cashier/
split-tender/drawer-close/refund lifecycle) and on Branches/Treasury gates,
per PROGRESS.md's P8 rows. POS is not exposed as an available mode, and no
offline POS capability is advertised (TEST-PLAN.md §8).

Evidence drafts (open, unmerged; cited as evidence, not as merged truth):

- Draft PR #1892, head `11dd9fbfa374b06538e7a4b634380825b910b427`
  (`bot-019/624-pos-catalog-truth`): pins POS catalog/readiness truth in
  `packages/contracts/src/app-catalog/app-catalog.test.ts` and
  `packages/contracts/src/modes/modes.test.ts` — POS stays beta/not admitted
  and cannot be advertised as ready.
- Draft PR #1897, head `e4663b29ff1c7cfce3da347827336dc071486a69`
  (`bot-019/624-pos-graduation-revert`): adds
  `docs/modules/business-applications/POS-GRADUATION.md` (the graduation
  checklist POS must pass before admission; that file is not on `dev` yet)
  and extends `version-revert.int.test.ts` with the mode-config revert
  proof, so a POS mode configuration can be reverted without losing
  published history.

Graduation gate: POS is admitted only when the POS-GRADUATION checklist
(#1897) is satisfied — terminal workflow and register/branch/shift/tender
gates proven, catalog entry active and platform-ready, and the pins in
#1892 updated in the same change that flips readiness. Until then the
deferral stands and POS evidence is not required for the V1 release
(#625 dependencies: P8/POS evidence is required only if POS is included).

The final POS-in-V1 call is Khaled's, reached through avuny on the board;
this checklist records the deferral default and does not decide it.

## Status

Slice 1 merged (PR #1941, merge `2c37cec5`); criterion 9 ticked, 1/9.
Slice 2 (criteria 2–3) is this PR, draft until a Ready slot is named;
criteria 2–3 tick only on merge + re-verification. Drafts #1892/#1897
stay drafts until their own turn.
