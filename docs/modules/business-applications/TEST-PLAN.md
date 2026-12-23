
# Test Plan — Business Applications and Edition-Driven Workspaces

Standard: docs/TESTING-PLAN.md section 4 and docs/TESTING.md. Acceptance criteria map to SPEC sections 15–17. Plan only; no implementation tests have run.

## 1. Acceptance criteria to test coverage

| Requirement | Layer | Required proof | Phase |
|---|---|---|---|
| Resource/product/application modules are distinct | Contracts unit | Catalog entries reference valid resource keys; product requirements derive from MODULES/PRODUCT_MODULES | P1 |
| Catalog seed is a code-owned snapshot | DB integration | New/changed/retired entries, hash idempotency, historical snapshots | P1 |
| Seed does not overwrite admin config | DB integration | Seed after draft/publish leaves Business Application records unchanged | P1 |
| Published versions are immutable | Platform service/integration | Draft mutable; published immutable; clone creates new draft | P2 |
| Only seeded modules/widgets can be assigned | Contract/service/UI | Unknown, retired and unready keys rejected; arbitrary routes/handlers/permissions impossible | P2 |
| Product suites and sidebar sections stay independent | Contract/resolver/API | Mixed-suite section works; suite ownership is derived from resource modules and does not change when a module or section is moved/renamed | P2/P5 |
| Platform mutations authorized/audited | Platform integration | 401/403, anti-escalation, before/after audit, transaction rollback | P2 |
| Multiple org apps and one primary | DB/service integration | Constraints, assignment lifecycle and cross-org isolation | P3 |
| Existing orgs mapped safely | Backfill tests | Dry-run counts, idempotent apply, rollback, data/role preservation | P3 |
| Inclusion does not grant entitlement | Resolver/integration | Included but not entitled is unavailable; entitled but not included is not navigable | P3/P5 |
| Mode IDs are org-aware | Server integration | Assigned ID accepted; unassigned/other-org/retired rejected for new grant | P4 |
| Global system roles stay global | DB/service integration | No tenant-specific mode rows added to roles where org_id is null | P4 |
| Mode access never grants business permission | RBAC/API | Mode-only grant cannot read/create resource or call business API | P4/P5 |
| Multiple apps produce deterministic union | Resolver unit/integration | Shared modules deduplicated; stable mode ordering | P5 |
| Fallback cannot escalate | Resolver/e2e | Stale/unauthorized preference resolves only to mode with authorized destinations | P5–P7 |
| Per-mode widget layout is secure | Dashboard integration | Assigned widget appears only when authorized; guessed endpoint still denies | P5 |
| Tenant data isolated | API integration | Org A assignments/modes/widgets never appear in org B | P3–P5 |
| Web consumes effective server response | Web unit/e2e | Mode switch, sections, dashboards, canonical links, history/refresh | P6 |
| Mobile preserves offline state | Mobile/dev build | Switching preserves SQLite, PowerSync and outbox; reconnect revalidates | P7 |
| POS remains independently authorized | POS integration/e2e | Cart safety and register/branch/shift/tender gates independent of mode | P8 |
| Rollback restores legacy navigation | Regression/e2e | Legacy adapter restores UI without losing app versions, roles or outbox | P9 |

## 2. Catalog and seed tests (P1)

- Stable namespaced IDs, en/ar parity, unique keys/destination IDs.
- Valid resource/product ownership, page permission keys, feature requirements and locale labels.
- Platform readiness cannot be true without a real route/screen/handler and tests.
- Every widget maps to a real handler and explicit permissions.
- First seed creates snapshot; same hash is idempotent; changed code creates new snapshot; retired keys remain historical.
- Seed never updates/deletes Business Application drafts, versions or assignments.

**Seed evidence:** `app-catalog.seed.int.test.ts` ("never updates or deletes
admin-owned application data across changed-catalog runs", two writing-path
runs, nine admin tables byte-identical); `general-business.seed.int.test.ts`
(admin-edited composition skipped, label kept); `app-types.seed.int.test.ts`
(admin rename kept, null-only classification); #625 slice 2 adds
`seed-chain.int.test.ts` — the whole BA seed chain in `seed.ts` order against
an admin-edited published version + open draft + assignment, byte-identical
across two runs, plus the assignment seed's different-version-pinned skip.

## 3. Platform configuration tests (P2)

- Create, clone, edit draft, validate, publish, archive/retire and rollback.
- Published version update/delete fails.
- Version cannot publish without valid fallback.
- Sections/modules/widgets reference the version's catalog snapshot and allow-list.
- One module may be assigned to several modes; invalid duplicates/order fail.
- A section may contain seeded application modules owned by different product suites (for example Sales Invoices and Vendor Bills).
- One suite may be distributed across several sections (for example Inventory under Catalog, Warehousing and Stock Control).
- Moving/renaming a section or reassigning a module does not change the application-module key, resource references, derived products, permission keys or canonical route.
- Retired, unready or unsupported entries fail publishing. (#625 slice 2:
  the validator now refuses module/widget assignments ready on neither
  platform; web-only/mobile-only still publish — "readiness at publish" in
  `business-applications.test.ts`.)
- Platform permissions, anti-escalation and audit cover each mutation.
- Invalid child rows roll back the publish transaction.

**P2 evidence (#733, merged):** published immutability, publish numbering, failed-publish report, conditional publish/retire, snapshot pin and `CATALOG_SNAPSHOT_MISSING` are covered by `platform-business-application.service.int.test.ts`; validator and retired-row cases by `packages/contracts/src/platform-admin/business-applications.test.ts`; 401/403 for all 21 routes by the route-access suite. **Rollback (#733 slice 1, PR #1245, `69b48590`):** `version-revert.int.test.ts` covers the SPEC 6.3 transition end to end: the revert of a published version produces a **draft** carrying that version's composition with no version number, the published history is asserted unchanged (still v1 and v2, same row ids), one `ba_version_reverted` audit row names the source version id and number, and the ordinary publish path then yields max+1 with the restored composition. Two refusal cases: a source that is not published (`REVERT_SOURCE_NOT_PUBLISHED`) and an open draft (`DRAFT_EXISTS`). The editor half (#733 slice 2, PR #1253, `9ba9a568`) puts the action on a published version with the reason the route requires; `revert.test.ts` pins the helper that decides when it is offered, and the Business Application editor screen is captured at desktop, desktop-narrow and mobile in `ui-captures-back-office`. **General Business definition:** delivered as product data by #1184 / PR #1229 (`a6fda0a`), derived from the code catalog and seeded idempotently; Gym and Dental remain deferred by BA-D8.

## 4. Organization assignment and migration tests (P3)

- An org can have General Business + Gym; exactly one primary.
- Assignment requires a published version; drafts never appear to tenants.
- All queries org-scoped; tenant sessions cannot call platform routes.
- Dry-run backfill stable and read-only.
- Apply idempotent and preserves subscriptions, entitlements, users, custom roles, statements and business records.
- Rollback re-pins previous versions and does not delete business/module data.
- Rollout preview identifies affected orgs and stale references.

**P3 evidence (#734):** one-primary index, same-application pin FK and removed-not-primary check: `organization-assignment.schema.int.test.ts`. Published-pin rule, first-primary, primary move under concurrent writers, remove rules, audit, organization isolation: `organization-assignment.service.int.test.ts`. Preview, dry-run, partial migrate, rollback, soft-deleted organizations: `organization-rollout.service.int.test.ts`. Dry-run, idempotent apply, never overwrite, rollback keeps modified rows: `organization-backfill.service.int.test.ts`. Fallback order: `business-application-fallback.test.ts`. **Backfill against a real General Business version composed in the editor:** `organization-backfill.general-business.int.test.ts` composes `deriveGeneralBusinessComposition()` (shared from `@avuny/contracts/platform-admin`, so the test cannot pass against a composition the seed would never write) through the platform service, publishes version 1 through the ordinary publish path, and then asserts the published modules key for key, the dry run writing nothing, the apply pinning that version as each organization's primary with `source` `backfill` and one `ba_assignment_backfilled` audit row per organization, a second run changing nothing, the fallback resolving the primary's default mode for a stored preference that no longer exists, and rollback removing only untouched backfill rows. **Not covered yet:** any production run (BA-OPEN-4) and the tenant API (#736). Assignment changes leaving the organization, entitlements, modules, features and usage counters unchanged, and 401 for tenant-style credentials on all five assignment routes: `organization-assignment.isolation.int.test.ts` (PR #852). **#625 slice 3:** `organization-rollout.service.int.test.ts` walks the retired-previous-pin boundary end to end — rollback and version-revert both refuse a retired previous pin, re-pinning to a newly published version recovers, and rollback swaps again, with audit rows asserted. No production backfill/rollout run is claimed (BA-OPEN-4).

## 5. Dynamic RBAC tests (P4)

- Concrete access:mode accepted only if active in an assigned published app for target org.
- Mode assigned to another org rejected.
- Unassigned/retired IDs cannot be newly granted; historic statements remain recognizable.
- Owner, Administrator, Viewer, Team manager and custom roles covered.
- Viewer navigation policy never adds write or sensitive reads.
- Deny wins across roles; wildcard/scoped semantics remain unchanged.
- Mode permission alone does not grant resource permission.
- Role assignment escalation remains blocked.
- Cache invalidation after role, app assignment and retirement verified.
- Migration dry-run/apply idempotent and statement-cap safe.

**P4/P9 evidence (#735, #1192, #1402; #625 slice 3):** org-catalog grant validation and historical-statement round-trip: `role.service.spec.ts`. Backfill plan (deny, wildcard, POS/planned never inferred, cap boundary, append-only): `role.mode-access.spec.ts`, which since #625 slice 3 also pins organization-catalog intersection — an unassigned reachable mode is left ungranted and named in the plan notes, an empty or unknown catalog grants nothing, a historical grant is left exactly as it was. Loader + apply against a real assigned catalog: `role.mode-access.backfill.int.test.ts`. Global invariant end to end: `role.system-roles-global.int.test.ts` plants tenant-specific and extra statements on a global role, runs `syncSystemRoles` and the backfill twice, and asserts every `org_id IS NULL` role exactly matches `SYSTEM_ROLES`, custom historical mode statements survive, stale registry-removed statements are deleted, and a cap-breaching role blocks all backfill writes. Named bound: migration-path cache invalidation is TTL-bounded (60 s, no-op cache wired); no production mode-access run is claimed.

## 6. Navigation and dashboard API tests (P5)

- One app, multiple apps, missing assignment and retired version.
- Duplicate app-module assignments resolve deterministically.
- Mode requires app inclusion, readiness, entitlement, access:mode and a resource-authorized destination.
- Client-supplied app/version/mode cannot expand server-resolved set.
- Disabled/locked product state filters only dependent destinations, even when another module in the same section belongs to an enabled suite.
- A mixed-suite section returns only the entries whose own derived suite requirements, readiness and member permissions pass; section membership never grants access.
- Reassigning an item entry from Inventory to a section named Products or Finance still requires Inventory.
- Global Settings/Overview remain separately permission-gated. (#625
  slice 2: non-core globals are also entitlement-gated — `global.tax`
  follows the tax product state, core globals do not; negative-matrix
  route cases in `workspace.routes.int.test.ts` cover
  entitled-but-not-included and composed-but-mobile-unready, and
  `assigned-application.int.test.ts` covers the assigned read's
  published/active pin verification.)
- Stale/denied selected-mode fallback cannot broaden access.
- Dashboard layout only includes assigned/authorized widgets; direct widget calls re-check.
- Personalized responses private/no-store; invalidation covers catalog, app version, org assignment, mode, role and entitlement.

## 7. Web and mobile tests (P6/P7)

Web:
- Multiple applications/modes in switcher.
- Section/module ordering matches published version.
- Dashboard changes with mode.
- One-mode users are not forced through redundant selector.
- Deep links, history, refresh and org switch restore valid context.
- Assignment/role/entitlement changes refresh navigation.
- English/Arabic, RTL, light/dark, keyboard, screen reader and responsive screenshots.

Mobile:
- Up to five real primary destinations; More and tablet rail.
- Only mobile-ready entries appear.
- Mode changes preserve SQLite, PowerSync, route state and outbox.
- Offline cached navigation is presentation-only; reconnect revalidates membership/mode/permission/entitlement.
- Rejected outbox operations remain visible, never silently discarded.
- Arabic RTL/accessibility/supported device sizes pass.

**P7 slice-2 evidence (#623, unit level):** preservation boundary + sentinel
switch sequence, navigation-cache envelope/classify/eviction, offline
derivation override (dual gate + locked signposts apply to cache), connectivity
reducer/monitor debounce, and `drainOutbox` client outcomes are unit-proven in
`apps/mobile/src/features/workspace-module/**` tests and
`packages/sync/src/__tests__/mutations.test.ts`. Still owed: device-level
offline proof (airplane-mode switch, queued write surviving on device),
en/ar phone+tablet captures (#788 session hook, tablet profile), a ruled
cache storage adapter, sync startup/drain-trigger wiring, and visible
destinations (#439). Nothing above claims those.

## 8. POS tests (P8)

- POS assignable only when catalog entry active and platform-ready.
- Sale requires Sales entitlement, resource permission and register/branch/shift scope.
- Mode access does not grant create/order/payment/register access.
- Non-empty cart requires explicit preserve/park/cancel.
- Existing payment, retry, receipt, sync and compensation paths are reused.
- No offline capability advertised before transaction path passes offline tests.
- Rollback/revert (criterion 7 shell leg, #624): `version-revert.int.test.ts` POS-shaped case — revert away from a published pos-layout mode (no catalog assignments pre-graduation; actual POS-assignment revert only provable after graduation, see [POS-GRADUATION.md](./POS-GRADUATION.md)) restores the full pre-POS composition as the next published number, intermediate version untouched. Durable-transaction leg is POS-half evidence, not covered by this test.

## 9. Migration and release tests (P9)

Criterion-by-criterion evidence map: [REGRESSION-CHECKLIST.md](./REGRESSION-CHECKLIST.md) (#625 slice 1; §8 exact CI commands and §1 15-row SPEC §15 map added by slice 5).

- Current and prior catalog snapshot resolution.
- Old static mode grants/preferences map or fall back safely.
- Legacy sidebar adapter matches canonical routes until consumers migrate.
- Reverting shell restores legacy navigation without losing app config, roles or outbox.
- Migration/seed commands have dry-run output and never target production from CI.
- Full CI of record is the `tests.yml` full tier plus `merge-gate.yml`, with
  typecheck/build from `deploy.yml` verify — exact commands in
  REGRESSION-CHECKLIST §8. Stated plainly there: lint is report-only plus
  budgets (plain `pnpm lint` is not a CI gate), no dedicated locale-parity
  script runs in CI (i18n-columns + error-map checks are what run), and
  mobile evidence is unit tests + typecheck only (no dev-build/emulator
  claim).

Rollback notes (docs only): rollback restores legacy navigation while
preserving assignments, versions, mode identities, roles, preferences and
outbox (SPEC §13); the version-pin/revert proof is
`version-revert.int.test.ts` plus the rollout rollback cases
(REGRESSION-CHECKLIST §4/§1 item 15). No dev→main, tag, deploy, or
production write from the P9 lane.

## 10. Completion

Every applicable SPEC acceptance criterion has a named automated test or an
explicitly named gap/deferral in REGRESSION-CHECKLIST §1 — as of slice 5 the
named gaps are item 3's same-module-two-modes composed test, item 11's
exhaustive endpoint-enumeration bound, and item 15's accessibility run
evidence (RTL is capture-level). Exact commands/results are recorded in
REGRESSION-CHECKLIST §8 and PROGRESS. Manual visual checks have screenshots
and reviewer sign-off. Deferred tests have a reason, owner and linked issue
(POS: #624, agent-009, REGRESSION-CHECKLIST §9; device offline: #439/#788).
