
# PROGRESS — Business Applications and Edition-Driven Workspaces

| | |
|---|---|
| Spec | SPEC.md v1.0 · 2026-12-05 |
| Plan | IMPLEMENTATION-PLAN.md |
| Tests | TEST-PLAN.md |
| Last updated | 2026-12-05 |
| Current phase | P1 — code-owned catalog and seed snapshots |
| Implementation done | 0 / 9 phases |
| Gates passed | 1 / 10 (P0 audit) |

## Status and resume protocol

The documentation baseline (PR #737) and the P0 repository audit (PR #748, `AUDIT-P0.md`) are merged. The audit is complete and accepted as the planning evidence base (#618 acceptance comment, 2026-12-05 10:19 EET). No application code, schema, seed, organization assignment, role migration or platform UI has been implemented by this initiative yet.

Resume:
1. Read root AGENTS.md, docs/WORK-TRACKING.md, .agents/rules/70-bot-coordination.md and relevant package/app AGENTS.md.
2. Read SPEC sections 0–3, current implementation phase and this file.
3. Inspect latest dev, assigned issue, linked PRs and merged code.
4. Continue at Next action. Do not infer completion from an open PR.
5. Tick tasks only after acceptance criteria and test evidence exist. Update PROGRESS and TEST-PLAN in the implementation PR.

Legend: [ ] todo · [~] in progress · [x] done · [blocked] blocked · [-] not applicable with reason.

## Next action

> **P1 (#732), remaining: seed snapshot.** The catalogs are populated from the mode registry (PR open, see verification log): 40 `general.*` application modules and 14 `dashboard.*` widgets, derived from `APP_MODES` (ga modes' `ready.web` destinations + global destinations, BA-D7) and `DASHBOARD_WIDGETS`; navigation fields are derived, only keys/descriptions are authored. Next slice: seed-owned snapshot schema + deterministic sync (`syncCatalog` semantics, AUDIT-P0 §2.1), idempotency/upgrade/retirement tests, and the proof that a seed never touches admin-owned composition.

## Delivery issue map

| Phase | Issue | Outcome | Status |
|---|---:|---|---|
| P0 | #618 | Current catalog/mode/RBAC/assignment audit | [x] PR #748, accepted 2026-12-05 |
| P1 | #732 | Code-owned module/widget catalog and seed snapshots | [ ] |
| P2 | #733 | Platform Business Application editor and versions | [ ] Slices merged (#783, #784, #794, #787); two acceptance gaps open, see Verification log |
| P3 | #734 | Organization assignments and version pins | [ ] All five slices merged (#812, #816, #826, #834, #838); not Done until accepted. See the acceptance tracker below |
| P4 | #735 | Dynamic App Mode RBAC and role editor | [ ] |
| P5 | #736 | Authoritative navigation and per-mode dashboard API | [ ] |
| P6 | #622 | Edition-driven web shell/dashboard | [ ] |
| P7 | #623 | Edition-driven mobile and offline continuity | [ ] |
| P8 | #624 | POS specialized mode, independently gated | [ ] |
| P9 | #625 | Regression, migration cleanup and release | [ ] |

## Status board

| Phase | Tasks | Gate | Status |
|---|---:|---|---|
| P0 Audit | 8 | Existing code/data and migration verified | [x] AUDIT-P0.md |
| P1 Catalog | 7 | Code-owned snapshot reproducible and seed-safe | [ ] |
| P2 Platform admin | 8 | Valid draft publishes immutably | [ ] Code and tests merged; not Done until the two gaps below are decided |
| P3 Org assignment | 7 | Multiple pinned apps and primary fallback work | [ ] |
| P4 RBAC | 8 | Dynamic grants org-scoped and non-escalating | [ ] |
| P5 API | 9 | Secure union and widget layout work | [ ] |
| P6 Web | 5 | Shell consumes API; canonical routes preserved | [ ] |
| P7 Mobile | 5 | Real screens, RTL and offline continuity pass | [ ] |
| P8 POS | 5 | Transaction and register/branch gates pass | [ ] |
| P9 Release | 5 | V1 acceptance criteria evidenced | [ ] |

## Historical foundation to reuse

- [x] Static mode/destination contracts and validation merged in PR #639. Reuse destination evidence; fixed APP_MODES is not the final runtime mode source.
- [x] Virtual access:mode permission and system-role groundwork merged in PR #645.
- [x] Role service scoped/wildcard/escalation tests merged in PR #646.
- [x] Pure Mode Access role-editor helpers merged in PR #648.
- [ ] Role editor/server validation must become organization-aware in #735.
- [ ] Navigation must load effective assigned apps/modes in #736.

## P0 — Repository audit

All evidence is in [AUDIT-P0.md](./AUDIT-P0.md) (PR #748; section references below).

- [x] P0-01 Read root/package/app guidance and related SaaS, Multi-Industry, App Modes and Dashboard specs.
- [x] P0-02 Audit merged static App Modes/RBAC PRs; identify reusable code vs fixed-mode assumptions. (§1 keep/change/remove)
- [x] P0-03 Audit MODULES, PRODUCT_MODULES, APP_MODES, SIDEBAR_TREE, widget catalog, routes and service enforcement. (§2, corrected post-#723 gate table)
- [x] P0-04 Audit platform admin registry, permissions, audit and DB patterns. (§6)
- [x] P0-05 Audit org provisioning, existing org population and industry presets. (§4, §5)
- [x] P0-06 Audit role storage, global system roles, custom roles, cache and statement cap. (§7)
- [x] P0-07 Produce data model, API boundaries, seed, migration/backfill and rollback evidence. (§8, §9)
- [x] P0-08 Complete owner decision review. Owner answered all eight questions on 2026-12-05; see the decision log below.

## Decision and deviation log

| ID | Decision / assumption | Status | Owner response |
|---|---|---|---|
| BA-D1 | Existing organizations backfilled to General Business: idempotent, reversible, dry-run report, rollback, never overwrite existing configuration | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D2 | Multiple Business Applications per organization with exactly one primary, enforced at database/service level | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D3 | SaaS platform admin configures modes in V1; catalog definitions code-owned, admin compositions persisted separately | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D4 | App inclusion grants no entitlement, subscription feature or permission | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D5 | `access:mode` is navigation-only; destinations filtered by permissions and entitlements, every API enforces its own authorization | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D6 | Published identities and versions are never hard-deleted and IDs never reused; retire/archive, remove capability in a new version | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D7 | General Business includes only modules whose routes and functionality are implemented and ready | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D8 | Gym/Dental and other industries deferred until their domain functionality exists | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D9 | Resource, product and application modules are distinct registries | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D10 | Global system roles stay global; no tenant-specific mode statements; unrelated permission edits preserve historical statements; invalid mode IDs rejected | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |
| BA-D11 | Reseeding the code catalog never overwrites admin configurations, assignments or published versions | Settled | Owner decision 2026-12-05 (#737 comment 7434701932) |

Open implementation items are tracked in [DECISIONS-OPEN.md](./DECISIONS-OPEN.md). IDs match [the ADR](../../decisions/ADR-2026-12-05-business-applications.md).

## Deviations

None. Implementation deviations require a dated entry before or in the same change as code.

## Verification log

| Date | Scope | Evidence | Result |
|---|---|---|---|
| 2026-12-05 | Repository architecture | Inspected MODULES, PRODUCT_MODULES, APP_MODES, RBAC helpers, dashboard service, SaaS catalog sync, platform registry/admin and multi-industry spec | Findings included in proposed SPEC; no code/tests/migrations run |
| 2026-12-05 | Issue tracking | Re-scoped #618, #622–#626; created #732–#736; closed static #619 completed and #620/#621 superseded | See tracker #626 |
| 2026-12-05 | P0 repository audit | PR #748 merged `docs/modules/business-applications/AUDIT-P0.md` (head 6509f9b7, evidence base `dev` at 14c9b58d5); audit only, no code/schema/seed changes | Complete; accepted as the planning evidence base (#618 comment, 2026-12-05 10:19 EET) |
| 2026-12-05 | Documentation baseline | PR #737 merged; SPEC cites the audit, ADR-2026-12-05 records BA-D1..BA-D11, DECISIONS-OPEN tracks BA-OPEN-1..4 | Baseline on dev |
| 2026-12-05 | P1 catalog population (#732, slice 1) | `APP_MODULE_CATALOG` (40 entries) and `APP_WIDGET_CATALOG` (14) derived in `packages/contracts/src/app-catalog/catalog.ts`; 27 contract tests pass (930 in the package); no seed/schema changes yet | Awaits PR merge; seed snapshot slice remains |
| 2026-12-05 | P1 review fixes (#732, slice 2) | Bot-001's two findings fixed: `snapshot_id` declared `uuid` (matches the referenced id and every other FK), and a reverted catalog hash reinstates its immutable generation (moves the current pointer) instead of colliding on the unique version, with a regression test; 4/4 integration tests pass on the real migrated schema; migration renumbered 0091 after #783 took 0090 | Awaits Bot-001 re-review |
| 2026-12-05 | P1 seed snapshot (#732, slice 2) | Snapshot schema (immutable generations, current pointer, retired carry-forward) + `syncAppCatalogSnapshots` in seed.ts; 3/3 integration tests pass on the real migrated schema; migration 0091 hand-written because drizzle meta is broken on dev (see #479; 0090 is the editor schema from #783) | Awaits PR merge |
| 2026-12-05 | P2 editor and versions (#733) | #783 schema (migration 0090, c76e0bb4); #784 platform API, state machine and validators (9ebb24f8); #794 publish validates against the current catalog snapshot and pins `catalog_snapshot_id` (migration 0092, b2de4e24); #787 mode/section/widget editors with 20 inspected captures in `apps/platform-web/docs/p8-review/` (41646652). CI fully green on each merged head. Service integration tests: publish v1 then v2, failed publish keeps the draft and its report, re-publish refused, retire refused on non-published, pin and audit carry the snapshot id, 409 `CATALOG_SNAPSHOT_MISSING`. Contracts tests: duplicates, orphans, allow-list, widgets, fallback, retired-in-row module and widget, passed catalog is the source | Merged. **Open acceptance gaps (not waived):** (1) seeded General Business / Gym / Dental sample definitions: none exist; Gym and Dental are deferred by BA-D8 until domain functionality exists, General Business is the real one; (2) rollback to a previous published version: only retire is built, no revert flow |
| 2026-12-06 | P3 org assignments (#734) | #812 schema, migration 0094 (20ddbad0): partial unique index for one active primary, composite FK so a pin is a version of the same application, removed rows cannot stay primary. #816 service and platform API (2409ba0c): assign, re-pin, remove, set primary under an organization row lock, published-pin check inside the lock, audit in the same transaction. #826 rollout preview, explicit pin migration (dry-run, per-organization transactions, soft-deleted organizations excluded) and rollback to the previous pin (f3dcb23d). #834 General Business backfill as service code: dry-run, idempotent, never overwrites, rollback of untouched rows (fe78bc1a). #838 fallback resolver `resolveBaMode` and this record (aef86199). CI green on each merged head. DB integration tests: `organization-assignment.schema.int.test.ts`, `organization-assignment.service.int.test.ts`, `organization-rollout.service.int.test.ts`, `organization-backfill.service.int.test.ts` | Not Done. No production backfill or rollout has run (BA-OPEN-4). Open: General Business does not exist as data yet and the backfill assumes key `general-business`; assignment routes use `update:platform-business-application`; no `assign:` key exists in the registry (an earlier status comment saying one was added was wrong). Bot-002 recommends keeping `update:` until a non-owner role needs the split (#734 comment 7447606501); recording that decision is Bot-001's. Bot-002 owns the permission registry and RBAC, Bot-004 owns the code-owned application-module catalog (`.agents/rules/70-bot-coordination.md`). Rollout migrates one organization per transaction, sequentially, max 500 per call: it holds each organization lock only briefly, but a request covering hundreds of organizations is long |

## Acceptance tracker: #733 and #734 (2026-12-06)

Recommendations here are not approvals. Nothing below is ticked Done in the issues.

### #733 (P2)

| # | Criterion | State | Evidence |
|---|---|---|---|
| 1 | General Business, Gym, Dental as data-backed definitions | **Open** | None exist. Gym and Dental are deferred by BA-D8. Owner wording decision needed |
| 2 | Ordered sections and module assignments | Evidenced | #784 service, contracts validator tests, #787 editors |
| 3 | Widget assignments are data, identity code-owned | Evidenced | Catalog allow-list and widget validator tests |
| 4 | Drafts never affect pinned organizations | Evidenced at data level | Published rows immutable (#784); pins reference published versions only (#816). Not exercised through a tenant API (that is #736) |
| 5 | Published versions immutable and auditable | Evidenced | #784 conditional publish, audit rows |
| 6 | Invalid or retired references block publish | Evidenced | #784, #794 validator and snapshot tests |
| 7 | Explicit platform permissions on routes | Evidenced | Route-access fixtures |
| 8 | Audit before/after | Evidenced | Service int tests |
| 9 | Tests cover isolation, validation, draft/publish and rollback | **Partial** | Rollback to a previous published version is not built (gap 2). Organization pin rollback exists (#826) and is a different thing |
| 10 | No tenant behavior change until P3/P5 | Not test-proven | No tenant route was touched by the merged PRs |

### #734 (P3)

| # | Criterion | State | Evidence |
|---|---|---|---|
| 1 | General Business and Gym together | **Partial** | Several applications per organization proven with test applications (`organization-assignment.service.int.test.ts`). Real General Business and Gym definitions do not exist |
| 2 | Exactly one primary | Evidenced | Partial unique index (`organization-assignment.schema.int.test.ts`), service lock, four concurrent changes leave one primary |
| 3 | Pins a published version; drafts never visible to tenants | **Partial** | Pin rule evidenced (draft and cross-application refused). Tenant visibility needs the tenant API (#736) |
| 4 | Removal or upgrade keeps business data and entitlements | **Partial** | Code touches only assignment rows. No test asserts business rows and entitlements are unchanged. Gap |
| 5 | Deterministic fallback | **Partial** | `resolveBaMode` and 8 unit tests (#838). Not wired to any API (#736) |
| 6 | Existing organizations get a reviewed General Business mapping, reversible | **Open** | Backfill code with dry-run, idempotency and rollback tests (#834). No General Business data, no run, BA-OPEN-4 needs the owner's go |
| 7 | Reads and writes scoped by organization, tenant sessions rejected | **Partial** | Organization isolation tests; generated 401/403 route-access checks. No explicit tenant-session denial test. Gap |
| 8 | Inclusion, entitlement and RBAC separate | **Partial** | No code path reads or writes entitlements or RBAC. No test asserts it. Gap |

### Owner decisions still needed

1. #733 gap 1: amend the General Business / Gym / Dental wording (recommended: General Business as data with #734; Gym and Dental stay deferred per BA-D8).
2. #733 gap 2: rollback to a previous published version as a separate follow-up issue (recommended: new draft cloned from the older version, published as the next number).
3. General Business application key `general-business`, created and published in the platform editor before any backfill.
4. Production backfill or rollout: no approval given, none run, no entry point exists.

### Handoff criterion for #735 (Bot-002)

Bot-002 starts #735 when Khaled or Bot-001 records acceptance of #733 and #734, including decisions 1 to 3 above. The data #735 reads is already on `dev`: an organization's available modes are the modes of the pinned published versions of its active assignments (`organization_business_applications` joined to `business_application_version_modes` and `business_application_modes`; mode keys are stable per application and retired keys are never reused). Assignment is platform-only. `resolveBaMode` takes per-mode authorized destination counts from the caller and never grants access. There is no tenant API yet (#736), so #735 must not assume one.


## Blockers

- Gym/Dental modules are unavailable until their domain implementations and tests exist.
- The existing-organization General Business backfill needs explicit owner approval before any production run (BA-OPEN-4 in DECISIONS-OPEN.md).
