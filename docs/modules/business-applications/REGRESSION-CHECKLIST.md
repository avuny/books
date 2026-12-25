# Regression Checklist — Business Applications P9 (#625)

Criterion-by-criterion evidence map for #625, "[Business Applications] P9 —
Regression, migration cleanup and release". This file began as slice 1 of #625 (regression-checklist prep) and is
updated slice by slice; slice 5 adds the §8 exact-commands table and the
§1 evidence map. It claims no criterion closed ahead of merge. A criterion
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
| 3 (merged, PR #1977 + cure #1994) | 4, 5 | Organization assignments isolated/versioned/reversible; global system roles global, role migration safe |
| 4 (merged, PR #2008) | 6, 7 | No fixed App Mode list as competing truth; canonical routes, old data, pending offline writes preserved |
| 5 (this PR) | 8, then 1 | Exact CI commands (§8) first; 15-row SPEC §15 evidence map (§1) second; release/rollback notes |

## 1. Every V1 Definition of Done in Business Applications SPEC has evidence.

Slice 5 (this PR, criterion 1, after criterion 8 in §8): the item-by-item
map below, one row per SPEC.md §15 item. Evidence standard (coordinator
defaults, board #1997 comments 7944179024 / 7944449824): a run, capture, or
quoted response at a named head — never a code read alone. Named tests below
run in the CI jobs listed in §8; the base for this slice is `dev`
`0464a5fecdbdd105b9a6a679e5e6db7f882da50a`, whose check-runs were read live
on 2026-12-22 (Unit tests, Migrations match the schema, Platform API
integration, API integration 2–4/4 success at read time; API integration 1/4
still in progress; the `Web e2e tests (${{ matrix.shard }}/10)` template row
skipped — a skipped template is not a pass). Criterion 1 ticks only after
this slice merges and the merged-tree `dev` run is re-verified green, and
only if every row is evidenced or explicitly deferred by ruling. Gaps are
named in the Status column, not papered over; this slice does not expand to
fix them.

| # | SPEC §15 item | Evidence (merged PR + named test/run, capture, or deferral) | Status |
| - | ------------- | ------------------------------------------------------------ | ------ |
| 1 | General Business represented using real seeded application modules | `general-business.seed.int.test.ts` + `organization-backfill.general-business.int.test.ts` (composition published through the ordinary path, modules asserted key for key; TEST-PLAN §4) in Platform/API integration CI; catalog derivation `app-catalog.test.ts` in Unit tests | Evidenced |
| 2 | Gym/Dental representable as app configuration; unimplemented modules unavailable | `workspace.routes.int.test.ts` "General Business + Gym: both configurations, unioned modes, no duplicated routes (#736)" and "a gym-only organization never receives Dental-only modes or modules" (test-only fixtures, BA-D8; unimplemented `gym.*` never surface) in API integration CI | Evidenced (fixture-only by BA-D8; no seeded Gym/Dental app claimed) |
| 3 | One module can appear in multiple modes without duplicated implementation | `workspace.assemble.spec.ts` "resolves the same module composed into two modes of one version in both modes (#2018)": `inventory.items` composed into inventory + sales modes of version `v1`, chained through `assembleAssignedApplications` → `resolveModeWorkspace`, resolves exactly once per mode at `/inventory/items` in both, default and explicit-sales selection alike (Unit tests); plus the multi-app union with no duplicated routes (#736 route test, row 2) | Evidenced by the named test in this PR; ticks on merge + merged-tree re-verification |
| 4 | An org can have multiple apps, one primary | `organization-assignment.schema.int.test.ts` (one-primary index), `organization-assignment.service.int.test.ts` (primary move, isolation) in Platform API integration CI; §4 of this checklist (slice 3, PR #1977 head `8e3f2a00c6ce`, cure PR #1994) | Evidenced |
| 5 | Published versions immutable; orgs pin versions | `platform-business-application.service.int.test.ts` (immutability, snapshot pin), `assigned-application.int.test.ts` pin verification (slice 2, PR #1968 head `235b3ed832c6`) | Evidenced |
| 6 | Seed updates code-owned catalog but never app configuration | `seed-chain.int.test.ts` whole-chain byte-identical proof + `app-catalog.seed.int.test.ts` (slice 2, PR #1968); §3 above | Evidenced |
| 7 | Retired catalog keys remain historical, cannot be newly published | `business-applications.test.ts` "a carried-forward module/widget retired in its snapshot row cannot publish" (Unit tests); `workspace.routes.int.test.ts` "never offers a retired mode, even to a member granted its key"; retired-previous-pin walk in `organization-rollout.service.int.test.ts` (slice 3, PR #1977) | Evidenced |
| 8 | App inclusion grants neither entitlement nor permission | §2 negative matrix (slice 2, PR #1968): `workspace.routes.int.test.ts` entitled+permitted-but-not-included absent, tax-global entitlement; `workspace.non-grant.spec.ts`, `workspace.gate.spec.ts` (Unit tests) | Evidenced, with the labelled legacy-navigation inclusion fallback bound named in §2 |
| 9 | Dynamic mode validation checks target org assignment | `role.service.spec.ts` org-catalog grant validation; `role.mode-access.backfill.int.test.ts` assigned/unassigned grant proof (slice 3, PR #1977); role-editor/save path fails closed on catalog-read failure (slice 4, PR #2008 head `f712a57ca65f`, merge `a6c22cb21299`) | Evidenced |
| 10 | Global system roles remain global | `role.system-roles-global.int.test.ts` end-to-end invariant (slice 3, PR #1977); §5 above | Evidenced (no production mode-access run claimed) |
| 11 | Every destination/widget endpoint independently enforces requirements | Entitlement enforcement is prefix middleware: `MODULE_ROUTE_GROUPS` (`apps/server/src/api/module-gate.ts`, 47 prefixes) gated, completeness-pinned by `module-gate.test.ts` "gates every mounted route group unless it is listed as ungated" — this PR fixes its hyphen-mount regex hole (`/organization-invitations`, `/organization-users`, `/self-service` were silently skipped, 67 of 70 mounts captured; stale `workspace` ungated entry dropped, workspace mounts at `/organizations`) so every mounted tenant-API prefix is classified: 47 gated by prefix middleware; dashboard/CRM (lead/opportunity/activity) and self-service self-gate in services (self-service writes gated, reads deliberately ungated per H11); core/infra always-on (auth, billing, organizations, organization-invitations, organization-users, roles, users, sidebar, …); sync deliberately ungated, auth+membership only. Widget listing/dashboard reads pinned by `workspace.routes.int.test.ts` widget cases + `dashboard.isolation.int.test.ts` (API integration CI) | Evidenced at prefix level with named bounds: accounting journal GETs exempt (#1151, permission still checked); shared any-of groups (`SHARED_ROUTE_GROUPS`: attachment, dataExchange, party, paymentAccount, paymentTerm — entity suite checked in service where owed); gate fails open on entitlement-read error (route auth/permission still answer); `API_MODULE_GATE=off` deployments gate nothing (test/e2e servers); no destination→endpoint mapping exists in the catalog, so coverage is proven per prefix, not per destination; resource-permission checks are pinned per module, not enumerated per endpoint; platform-server API out of scope |
| 12 | Web/mobile readiness independent | Publish validator refuses ready-on-neither-platform, web-only/mobile-only publish (slice 2, PR #1968); `workspace.routes.int.test.ts` mobile-unready absent/present-on-web; resolver both-directions readiness test (#623 criterion 2, `resolver.test.ts`) | Evidenced |
| 13 | Stale preferences safely fall back without data loss or permission broadening | Web `mode-preference.test.ts` + `mode-preference.e2e.ts` (canonical restore, stale fallback; e2e in Web e2e CI on ready heads), never-POS fallback (§2/§7); mobile `mode-preference.test.ts` (never persist POS, stale cleared) in Unit tests | Evidenced at unit/e2e level; device leg under item 14 boundary |
| 14 | Canonical routes/history/offline state survive migration | §7 unit boundary proof (slice 4, PR #2008): canonical `/organization/$orgId/workspace?mode=` route tests, `offline-continuity.test.ts`, navigation-cache and `packages/sync` `mutations.test.ts` drain outcomes | Evidenced at unit boundary; device-level offline proof explicitly deferred/blocked on #439/#788 (§7), not claimed |
| 15 | RBAC, entitlement, tenant isolation, dashboard, RTL, accessibility and rollback tests pass | RBAC/entitlement/isolation/dashboard: rows 8–11 above plus `organization-assignment.isolation.int.test.ts`. Rollback: `version-revert.int.test.ts` and rollout rollback cases (§4). RTL: en/ar captures on the #622 merged heads, locale-labelled resolver test, and the ar leg below (dir=rtl asserted). Accessibility: `mode-switcher.e2e.ts` "keyboard-only mode switcher journey and axe, en/ar (#2018)" — Tab to the trigger (bounded), accessible name, Enter/Space opens the menu, arrow keys move between menuitems with focus asserted, Enter selects the second mode (`?mode=`, exactly one `aria-current="page"`), Escape closes and focus returns to the trigger, named navigation landmark, axe wcag2a/aa violations == [] on the mode workspace page and with the switcher menu open, en and ar (Web e2e CI on ready heads) | Evidenced within the stated bound: automated evidence = keyboard operability, focus order/return, roles/names/states, axe wcag2a/aa. NOT verified = real screen-reader announcement (NVDA/VoiceOver/TalkBack), browse-mode reading, live-region speech; a manual screen-reader pass remains owed before the release gate. RTL evidence remains capture-level plus the ar e2e leg; criterion 1 ticks only after merge + merged-tree re-verification |

POS-dependent evidence is **deferred** under the criterion-9 record (§9):
#624 is open under avuny-agent-009, POS is not shipped as a V1 surface, and
the final POS-in-V1 call remains Khaled's. Nothing in this map claims POS.

Named gaps (reported to the coordinator for deduped filing; not fixed in
this docs slice): item 3's same-module-two-modes composed test, item 11's
exhaustive endpoint enumeration bound, and item 15's accessibility run
evidence (plus the RTL capture-vs-automated ruling).

Continuation (#2018, draft PR off `dev` `86c0d0c0`): rows 3, 11 and 15
above now cite the named tests that close those three gaps within their
stated bounds — item 3's composed two-mode unit test, item 11's
prefix-classification completeness test with the hyphen-mount hole fixed
and the bound written out, and item 15's en/ar keyboard + axe e2e. The
bounds that remain, named not papered over: item 11 coverage is per
prefix, not per destination/endpoint (no destination→endpoint mapping
exists in the catalog; platform-server API out of scope), and item 15's
automated evidence does not verify real screen-reader announcement
(NVDA/VoiceOver/TalkBack), browse-mode reading, or live-region speech —
a manual screen-reader pass remains owed before the release gate.
Criterion 1 still ticks only after this continuation merges and the
merged-tree `dev` run is re-verified green.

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
(inclusion fallback) — criterion 2 closes on the workspace path with this
bound named (coordinator default, 2026-12-20). Slice 4 records this as the
labelled navigation fallback under the guard allowlist (coordinator ruling
2026-12-22, board #1997 comment 7936657755: keep navigation/layout/seed
fallbacks documented); removing the legacy endpoint is a separate lane, not
silently folded into criterion 6. The module gate's deliberate fail-open when the entitlement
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

Coordinator rulings (2026-12-22, board #1997 comment 7936657755, on the
slice-4 proposal #625 comment 7926205170): criterion 6 means **no competing
truth** — derivation/seed input and labelled fallbacks under a guard
allowlist; literal deletion of `APP_MODES` is not required. The role-editor
registry fallback is removed fail-closed; navigation/layout/seed fallbacks
stay documented; mobile primaries and legacy-sidebar removal are named
separate-lane exceptions; the `defaultAppMode` enum stays as a recorded
fixed-list remainder.

Slice 4 (this PR) lands that shape:

- **Role editor + save path fail closed.** `role.service.ts` no longer
  serves this build's registry when an organization's catalog read fails:
  `getModeCatalog` answers `modeSource: "fallback"` with no modes offered
  (the web editor already renders that payload as a fallback notice over an
  empty list, stored statements untouched), and `knownModeIdsFor` returns
  the empty set, so a save adding/changing a mode grant is refused
  `ROLE_INVALID_PERMISSION`/`unknown_mode` instead of being judged against
  the fixed list. Unchanged stored statements are still not re-judged
  (#1402), so an outage strips no existing grant. No contract change:
  `ROLE_MODE_CATALOG_SOURCES` already carries `"fallback"`. Unit proof:
  `role.service.spec.ts` — "fails closed when the catalog read fails: no
  registry grant is accepted (#625 slice 4)" and "fails closed marked as a
  fallback when the catalog read fails: no modes offered (#625 slice 4)";
  the empty-catalog-is-a-real-answer cases beside them are unchanged.
- **No silent registry default in the navigation resolver.**
  `resolveNavigation` (`packages/contracts/src/navigation/resolver.ts`)
  now requires its `modes`/`globals` arguments; its only production caller
  already passed the organization's modes explicitly, so no call site can
  resolve against the fixed list by omission.
- **Guard.** `scripts/check-mode-registry-consumers.mjs`
  (`pnpm check:mode-registry-consumers`, wired in `tests.yml`) scans
  production source under `apps/` + `packages/` for `APP_MODES` /
  `MODE_IDS` / `REGISTERED_MODE_IDS` and fails on any consumer not in its
  classified allowlist, and on any allowlist entry whose consumer is gone.
  Its unit tests (`scripts/check-mode-registry-consumers.test.mjs`) pin the
  matcher, the unlisted failure, the stale-entry failure, and that the role
  service never re-enters the list.

Classified inventory (the guard allowlist is the machine-readable copy;
15 production consumers at slice-4 branch time, zero in `apps/web`):

| Classification | Consumers |
| -------------- | --------- |
| Definition | `modes/registry.ts` (`APP_MODES`), `modes/constants.ts` (`MODE_IDS`, `REGISTERED_MODE_IDS`) |
| Derivation | `modes/derive.ts` helpers, `app-catalog/catalog.ts` catalog derivation, `role.mode-access.ts` backfill planner/report (grants intersect assigned modes) |
| Seed | `platform-admin/general-business.ts`, `role/system-roles.ts`, `role.seed.ts` |
| Labelled fallback | `navigation.service.ts` legacy endpoint empty-catalog registry list, `workspace.assemble.ts` layout fallback (catalog data wins) |
| Named exception | Mobile primaries: `mobile-shell-state.ts`, `mobile-destinations.ts` (contract change is a separate lane); legacy sidebar (`mode-sidebar-state.ts`, not an `APP_MODES` consumer) removal is a separate lane |
| Recorded remainder | `defaultAppMode` enum (`entitlement/new-org-defaults.ts`) and its platform-web picker |

Criterion 6 ticks only after this slice merges and the evidence above is
re-verified on the merged tree.

## 7. Canonical routes, old data and pending offline writes are preserved.

Coordinator ruling (2026-12-22, board #1997 comment 7936657755): criterion
7 closes on **unit boundary proof plus the named #439/#788 device
boundary** — the device leg is named, not hidden, and is not claimed here.

Unit boundary proof on `dev` today, by name:

- **Canonical routes / old data (web):** canonical workspace route
  `/organization/$orgId/workspace?mode=` unchanged through #622;
  `mode-preference.test.ts` (deep link > saved, explicit POS link, stored
  POS ignored, stale-clear rules), `use-requested-mode.test.tsx`,
  `mode-route.test.ts` (deep-link mode ownership),
  `mode-sidebar-state.test.ts` (legacy fallback). The e2e leg
  (`apps/web/e2e/specs/mode-preference.e2e.ts`: canonical URL restore,
  stale fallback) is CI evidence, quoted in slice 5's full run (§8).
- **Pending offline writes (mobile/sync):** #623 closed with unit-level
  offline-continuity proof (TEST-PLAN.md §7).
  `offline-continuity.test.ts` (workspace-module never touches local-data
  machinery; A→B→POS→A sentinel changes only the preference key),
  `navigation-cache.test.ts` + `navigation-cache-persistence.test.ts`
  (envelope/classify/evict; a mode switch never clears cache/outbox;
  reconnect clears nothing), `packages/sync` `mutations.test.ts`
  (`drainOutbox` applied/duplicate/conflict/failed/transient-keeps-pending/
  72h expiry), `connectivity.test.ts`, `non-grant.test.ts`. Continuity and
  drain are proven separately; no single composed
  survives-switch-then-drains case exists, and none is claimed.

Named device boundary: device-level offline proof (a queued write
surviving a mode switch on device, the server replay leg) and en/ar device
captures remain owed and blocked on #439/#788, as TEST-PLAN.md §7 records.
Criterion 7 ticks on the unit proof above with that boundary named, only
after this slice merges and the evidence is re-verified on the merged tree.

## 8. All applicable tests/checks pass in CI and are listed with exact commands.

Slice 5 (this PR, criterion 8 first). CI of record is
`.github/workflows/tests.yml` full tier (Unit tests, Migrations match the
schema, API integration 1–4/4, Platform API integration, Web e2e 1–10/10)
plus `merge-gate.yml`; `captures.yml` applies only to UI-touching slices —
this slice is docs/evidence only, so en/ar captures are N/A and stated as
such, not claimed. Typecheck & build runs from `deploy.yml`'s verify job
(`pnpm turbo run build`, then `pnpm turbo run typecheck`); there is no
typecheck job in `tests.yml`. Every command below was verified against
`tests.yml`, `merge-gate.yml`, `deploy.yml`, and the root/workspace
`package.json` scripts on `dev` `0464a5fe` on 2026-12-22 — quoted from those
files, not from memory. Pass standard: latest-per-name settled at the exact
head, 0 failures; skipped templates and pre-record gate rows are named as
such, never counted as passes. Criterion 8 ticks only after merge +
merged-tree `dev` run re-verified green, never on PR-head green alone.

| CI job | Exact command CI runs | Local equivalent |
| ------ | --------------------- | ---------------- |
| Unit tests (guards, pre-install) | `node ./scripts/gate-required-checks.mjs --check` | same |
| Unit tests (guards) | `node ./scripts/ci-tier.mjs --check` | same |
| Unit tests (guards) | `node ./scripts/check-test-assertions.mjs` | same (`pnpm check:test-assertions`) |
| Unit tests (guards) | `node ./scripts/check-mode-registry-consumers.mjs` | same (`pnpm check:mode-registry-consumers`) |
| Unit tests (guards) | `node ./packages/db/scripts/check-i18n-columns.mjs` | same |
| Unit tests (lint, report-only #1462) | `node ./scripts/lint-report.mjs --json-out "$RUNNER_TEMP/lint-report.json"` with `continue-on-error: true` — **never fails the job** | `node ./scripts/lint-report.mjs` |
| Unit tests (lint budgets #1841) | `node ./scripts/lint-report.mjs --check-budgets --from "$RUNNER_TEMP/lint-report.json"` — fails only on a package over budget / unbudgeted / unrunnable | same, after a report run |
| Unit tests | `pnpm check:error-maps` (`node ./scripts/check-error-maps.mjs`) | same |
| Unit tests | `pnpm --filter @avuny/contracts test` | same |
| Unit tests | `pnpm --filter @avuny/sync test` | same |
| Unit tests | `pnpm --filter @avuny/books-server test` | same (unit, no database) |
| Unit tests | `pnpm --filter @avuny/platform-web test` | same |
| Unit tests | `pnpm --filter @avuny/books-web test` (after `pnpm --filter @avuny/books-server build`, `node ./scripts/check-build-outputs.mjs --package @avuny/books-server`, `pnpm --filter @avuny/books-web api:generate`; `VITE_API_URL=http://localhost:3000`) | same sequence |
| Unit tests (mobile) | `pnpm --filter "@avuny/books-mobile^..." build` then `pnpm --filter @avuny/books-mobile test` (`EXPO_PUBLIC_API_URL=http://localhost:3000`) | same |
| Unit tests | `pnpm --filter @avuny/utils --filter @avuny/hono --filter @avuny/logger --filter @avuny/entitlements --filter @workspace/ui --filter @avuny/landing --filter @avuny/platform-server test` | same |
| Unit tests (generated files current) | route/barrel/intl generators, then fail if `git status` changed | `(cd apps/web && node ./scripts/generate-routes.mjs)`, `pnpm --filter @avuny/contracts barrel:generate`, `pnpm --filter @avuny/books-server intl:generate`, check `git status` |
| Unit tests (CI-script tests) | `node --test .github/scripts/merge-gate.test.mjs .github/scripts/web-unit-ci.test.mjs .github/scripts/ci-watchdog.test.mjs .github/scripts/playwright-runner.test.mjs .github/scripts/capture-api-clients.test.mjs .github/scripts/capture-after-only.test.mjs .github/scripts/capture-merge.test.mjs scripts/check-build-outputs.test.mjs scripts/gate-required-checks.test.mjs scripts/check-worker-bindings.test.mjs scripts/lint-budgets.test.mjs scripts/deploy-startup-report.test.mjs scripts/check-migration-ledger.test.mjs scripts/deploy-rollout-result.test.mjs scripts/check-mode-registry-consumers.test.mjs` | same |
| Migrations match the schema | `pnpm --filter @avuny/db db:audit-schema` (plus `--from <main journal tail>` and `--seed-touched` variants) and `node --test packages/db/scripts/audit-schema-drift.test.mjs` | `pnpm --filter @avuny/db db:audit-schema` |
| API integration tests (1–4/4) | test DB up (`docker compose -f apps/server/docker-compose.test.yml up -d --wait`), `pnpm --filter "@avuny/books-server^..." build`, `pnpm --filter @avuny/books-server openapi:generate`, `node scripts/int-shard-plan.mjs --check`, then per shard `pnpm --filter @avuny/books-server exec vitest run --project integration $files` (exclusive files run alone first) | `pnpm test:int` (DB up, then `@avuny/books-server test:int`, whole project unsharded) |
| Platform API integration tests | test DB up, `pnpm --filter "@avuny/platform-server^..." build`, `pnpm --filter @avuny/platform-server test:int:raw` | `pnpm --filter @avuny/platform-server test:int` (brings its own DB up) |
| Web e2e tests (1–10/10) | test DB up, `pnpm turbo build --filter=@avuny/books-server...`, `pnpm --filter @avuny/books-web api:generate`, Playwright chromium install, `node scripts/e2e-shard-plan.mjs --check`, then per shard `pnpm --filter @avuny/books-web exec playwright test $files --project=chromium --reporter=html,json` (plus the `chromium-org-defaults` pass) | `pnpm test:e2e` (DB up, then `@avuny/books-web e2e`, unsharded) |
| Typecheck & build (`deploy.yml` verify) | `pnpm turbo run build` then `pnpm turbo run typecheck` (separate invocations, #163) | `pnpm build`, `pnpm typecheck` |
| Merge gate (`merge-gate.yml`) | Gate evaluation job over the PR's required checks (no test command of its own; its rules are unit-tested by `merge-gate.test.mjs` above) | none — CI only |

Truths stated plainly, not overstated:

- **Lint is report-only plus budgets.** Plain `pnpm lint` (`turbo lint`)
  exists as a root script but is **not** a CI gate; CI runs
  `lint-report.mjs` with `continue-on-error` and fails only the budget
  ratchet. This table does not claim `pnpm lint` as a gate.
- **No dedicated locale-parity script runs in CI.** There is no
  locale-parity command in `tests.yml`; the i18n-adjacent checks CI actually
  runs are `check-i18n-columns.mjs` (per-language column freeze) and
  `pnpm check:error-maps`. (`apps/web` declares `sync:i18n:check`, but no
  workflow invokes it.) A new parity script would be code beyond this docs
  slice — separate issue if wanted (default 4, board #1997).
- **Mobile is unit tests + typecheck only.** CI runs
  `pnpm --filter @avuny/books-mobile test` (vitest + module-roots check) and
  mobile typecheck rides the turbo typecheck task. No dev-build/emulator
  run is claimed for criterion 8 (default 5, board #1997).
- Draft PRs run the expensive set without the browser shards (unit,
  typecheck, schema, platform integration, full integration matrix); only a
  documentation diff and a test-only diff skip it. Undrafting re-runs
  the head with the browser shards, so the merged head carries the full
  matrix. A skipped e2e template row on a draft/dev push is not e2e evidence.

Local guard runs quoted at this slice's base (`dev` `0464a5fe`,
2026-12-22, all exit 0): `gate-required-checks.mjs --check` → "gate
required checks match the workflows (19 checks)"; `ci-tier.mjs --check` →
"ci tier: 18 scenarios and the workflow wiring hold";
`check-test-assertions.mjs` → "no `.fails(` in 5984 source files";
`check-mode-registry-consumers.mjs` → "15 production consumer(s), all
classified in the allowlist"; `check-i18n-columns.mjs` → "61 per-language
columns, all allowlisted"; `check-error-maps.mjs` → "11 compared … all
complete". The full-suite evidence is the CI run at the exact PR head and,
after merge, on the merged tree — quoted in the PR body, not claimed here
in advance.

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

Slice 1 merged (PR #1941, merge `2c37cec5`); criterion 9 ticked.
Slice 2 merged (PR #1968); criteria 2–3 ticked on re-verification.
Slice 3 merged (PR #1977, cure PR #1994); criteria 4–5 ticked on
re-verification (5/9 checked; remaining 1, 6, 7, 8).
Slice 4 merged (PR #2008, head `f712a57ca65f`, merge `a6c22cb21299`);
criteria 6–7 ticked on re-verification (7/9 checked; remaining 1 and 8).
Slice 5 (criteria 8, then 1) is this PR, draft until a Ready slot is named;
criteria 8 and 1 tick only on merge + merged-tree re-verification, with the
§1 gaps ruled on. Drafts #1892/#1897 stay drafts until their own turn.
