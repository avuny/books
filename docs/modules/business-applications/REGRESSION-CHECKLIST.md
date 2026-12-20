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
| 1 (this PR) | 9 first; 1 map started | This checklist; POS deferral record (§9) |
| 2 | 2, 3 | Catalog/seed/entitlement scope: no config bypass of entitlement/resource/readiness; seed never overwrites drafts/published |
| 3 | 4, 5 | Organization assignments isolated/versioned/reversible; global system roles global, role migration safe |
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

Still owed: a P9 regression run over the merged tree proving the negative
cases end to end (configured-but-not-entitled, entitled-but-not-included,
unready module composed into a published version), quoted from CI at the
exact head. Owned by slice 2.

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

Still owed: the explicit seed-after-draft/publish regression proof at P9
scope (seed run leaves draft and published rows byte-identical), quoted from
a run on the merged tree. Owned by slice 2.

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

Still owed: P9 re-verification on the merged tree, and the production
backfill/rollout decision (BA-OPEN-4), which remains an owner-approved step
and is not taken by this lane. Owned by slice 3.

## 5. Global system roles remain global; role migration is reviewed and safe.

Evidence on `dev` today: BA-D10 (PROGRESS.md decision log) settles the rule.
Test files present on `dev` include
`packages/contracts/src/role/system-roles.test.ts`,
`packages/contracts/src/role/mode-access.test.ts`,
`apps/server/src/api/modules/role/role.mode-access.spec.ts`,
`role.mode-access.backfill.int.test.ts`, `role.rbac.spec.ts`, and
`apps/platform-server/src/api/modules/platform-role/platform-role.seed.int.test.ts`.
TEST-PLAN.md §5 lists the required dynamic-RBAC proof.

Still owed: P9 evidence that no tenant-specific mode rows exist on global
roles after migration, and that old grant migration is idempotent and
statement-cap safe, quoted from a run. Owned by slice 3.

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

Slice 1 prep only. 0/9 criteria claimed. Next: slice 2 (criteria 2–3) once
the Ready-slot order allows; drafts #1892/#1897 stay drafts until their own
turn.
