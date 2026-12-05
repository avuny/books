# P0 audit — repository evidence for Business Applications (#618)

| | |
|---|---|
| Date | 2026-12-05 |
| Author | Avuny-Bot-008 |
| Evidence base | `dev` at `14c9b58d5`; Business Applications docs at PR #737 head (`docs/business-applications`); Bot-002's gate audit `docs/modules/app-modes/destinations/entitlement-platform.md` (verified against current code, corrections noted) |
| Status | Audit only. No implementation, no schema, no seed changes. |

Every file and mechanism named below was read on the evidence base. Where this audit disagrees with an older note, the older note is stale and this file is the correction.

## 1. Merged static App Modes foundation: keep / change / remove

| Component | PR | What it is | Decision |
|---|---|---|---|
| `packages/contracts/src/modes/registry.ts` (`APP_MODES`, per-mode sections, destinations with `module`, `route`, `permissionKeys`, `ready`, `icon`, en/ar labels, `layout`, `status`) | #639 | Static mode registry, 7 modes, 35 mode destinations + 8 global destinations | **Keep as data source.** Its destination rows are almost exactly the application-module catalog shape SPEC 5.1 wants. **Change** its role: today it is the runtime source of truth for navigation; after P1/P5 it becomes a code-owned catalog input, and runtime navigation comes from assigned published versions. Fixed-mode assumption to remove: one global list, identical for every organization. |
| `packages/contracts/src/modes/constants.ts` (`MODE_IDS`, `ModeIdSchema`, `MODE_RETIRED_IDS`) | #639 | Fixed enum of 7 mode IDs | **Change.** SPEC 9.2: contracts keep syntax validation only; the server validates a mode ID against the target org's assigned published versions. Keep the `MODE_RETIRED_IDS` never-reuse rule; it becomes a property of platform-owned mode identities (SPEC 6.1). |
| `packages/contracts/src/modes/derive.ts` | #639 | Pure derivation helpers over `APP_MODES` | **Keep** the pure-function pattern; re-point the input at catalog/version data in P5. |
| `access:mode` virtual permission (`VIRTUAL_PERMISSION_ENTRIES`, `MODE_RESOURCE` in `role/permission-catalog.ts`) | #645 | Virtual resource `mode`, action `access`, inside the permission catalog so `syncSystemRoles` never deletes its statements | **Keep.** The seed-deletion hazard Bot-002 flagged in P0-05 is closed: the virtual resource is in the catalog the validator reads. Dynamic-mode work in #735 changes only how the `resourceId` (mode ID) is validated. |
| Role service scoped/wildcard/escalation tests | #646 | Deny-wins, wildcard, scoped-grant and escalation semantics | **Keep unchanged.** SPEC 9.4 requires the same semantics for dynamic IDs. |
| Role-editor Mode Access helpers (`role.mode-access.ts`) | #648 | Pure plan/format helpers, `ROLE_MAX_STATEMENTS` guard | **Keep logic; change source.** Mode rows must come from the org's assigned published modes, not `APP_MODES` (#735). |
| Custom-role mode-access backfill (`role.mode-access.seed.ts`, `planModeAccessBackfill`) | (P2-09) | Read-only preflight + idempotent, cap-checked, deny-preserving backfill over fixed mode IDs | **Keep as the preflight pattern for P4.** It already implements dry-run-first, 200-cap guard and no-touch of business statements. It must be re-run against app-owned dynamic mode IDs after #734/#735 define them; the fixed IDs it wrote remain recognizable (SPEC 9.2). |
| Navigation contracts DTOs + pure resolver (`packages/contracts/src/navigation/`) | #692 | Serializable navigation DTOs, pure resolver over `APP_MODES` + permissions + entitlements | **Keep DTO shapes** as the base of the #736 tenant API. **Change** resolver input from the fixed registry to the union of assigned published versions with primary fallback (SPEC 7). |
| Server navigation module, `GET /organizations/{orgId}/navigation` | #696 | Mounted in `routes.ts`; classified infra in `module-deps.test.ts` | **Keep as the compatibility surface** while #736 replaces the resolution source behind the same endpoint shape where practical. |
| `system-roles.ts` `viewerDefaultAccess` | #645 | Viewer navigation-only mode grants derived from the fixed registry | **Keep semantics** (BA-D5: navigation-only all-mode for Viewer, resource reads still filter). Must be re-derived against dynamic modes in #735 and verified there — never broadened to writes. |

Nothing in the merged foundation needs **removal** before P5/P9. The fixed registry stays live behind the compatibility adapter until every consumer migrates (SPEC 13, step 10).

## 2. Registries, destinations and enforcement

### 2.1 Resource and product registries (code-owned, stay authoritative)

- `packages/contracts/src/modules/registry.ts` (`MODULES`): resource modules with actions, grantable permissions, events, `product` ownership, optional `scopable`, optional `sidebar` entry, `requiresModuleEnabled` on CRM/HR/tax-code entries. Stays the RBAC and domain authority (SPEC 2.1).
- `packages/contracts/src/modules/product-modules.ts` + `catalog.ts` (`PRODUCT_MODULES`, `ENTITLEMENT_MODULE_CATALOG`, `ENTITLEMENT_FEATURE_CATALOG`, `ENTITLEMENT_LIMIT_CATALOG`): commercial entitlement units and dependencies. Stay the commercial authority.
- `packages/entitlements/src/catalog-sync.ts` (`syncCatalog`): the exact seed pattern #732 must reuse — insert new keys, update only structural columns on known keys, mark removed keys `is_active = false`, never overwrite admin-owned display columns. It already proves "seed never rewrites administrator configuration" for the billing catalog.

### 2.2 Legacy sidebar chain

`MODULES[*].sidebar` -> `SIDEBAR_TREE` (`sidebar/constants.ts`) -> `sidebar.seed.ts` -> `sidebar_options` table -> `sidebar.service.ts getForUser`. Verified facts (Bot-002's audit, re-verified):

- Visibility = member holds any of `read/create/update/delete` on the resource; `list` does not show an entry.
- The suite check applies only to `requiresModuleEnabled` entries (CRM, HR, tax code). Sales/purchasing/inventory entries are permission-only in the sidebar, so Free-plan users can see dead links whose API now 403s. The navigation resolver must filter by entitlement, not reproduce this.
- Consumers of `SIDEBAR_TREE`: sidebar seed, sidebar service, `sidebar/overrides.ts` (platform sidebar overrides), `registry.spec.ts`. Web consumes the `/sidebar` API and `/navigation`; mobile has no sidebar consumer (mobile shell is 4 hardcoded tabs, see 5.3).
- `sidebarOverrides` (platform DB table): admin-owned presentation data, never touched by seed, carries a `stale` flag when the registry key disappears. This is the working precedent for SPEC 5.3's "retired key stays historical" and for the draft/published split in #733.

### 2.3 Dashboard widget registry

`packages/contracts/src/dashboard/widgets.ts` (`DASHBOARD_WIDGETS`): stable IDs, `access` (`all` / `any` + optional `extra`), owning `product`, fixed `size`. Server handlers in `apps/server/src/api/modules/dashboard/` independently re-check permissions and module state per widget (composite widgets never leak totals).

Gaps against SPEC 5.2 that #732's widget catalog must close:

1. No platform readiness field (web/mobile) per widget.
2. One fixed `size` per widget; no supported size/layout schema the admin can pick from.
3. Labels/descriptions live in web i18n resources, not in the catalog; the SPEC wants en/ar label + accessible description code-owned.
4. No retirement/status field.
5. No per-mode assignment concept (today one implicit dashboard).

### 2.4 API enforcement (corrected post-#723)

Mechanism: `MODULE_ROUTE_GROUPS` in `apps/server/src/api/module-gate.ts`, mounted for every listed prefix by a loop in `routes.ts` (one `createModuleGate` per group). `API_MODULE_GATE` defaults to `on`, is unset in `wrangler.jsonc`, and is off in tests. Any one effective module in a group's list passes; failure is 403 `MODULE_NOT_ENABLED`.

Current state, verified against `MODULE_ROUTE_GROUPS` and `routes.ts`:

- Every destination-owning route group is now listed and gated: accounting, all sales groups (`sales`), all purchasing groups (`purchasing`), all inventory groups (`inventory`, `inventory_advanced`, `inventory_costing`), tax (`tax`), party (`sales` or `purchasing`), paymentAccount (three suites, by design), attachment (three suites, by design), dataExchange (four suites, shared), employee/orgStructure (`hr_core`), attendance (`hr_attendance`), leave (`hr_leave`), campaign (`crm`), unitConversion (`inventory`).
- `SHARED_ROUTE_GROUPS` documents the genuinely shared groups with reasons; a unit test fails if a new multi-suite group appears without an entry. Per-entity service checks still owed: `party` (Bot-002, PR #740 open) and `dataExchange` (Bot-004, PR #743 open).
- CRM lead/opportunity/activity keep service-level gates with their own error code (not `MODULE_NOT_ENABLED`); the resolver must not assume one code.
- Feature keys (`feature.multi_warehouse`, `feature.custom_roles`, ...) are enforced in services, not the route gate. Entitlement features remain independent of application inclusion (SPEC 8).
- Dashboard routes have no gate by design; each handler reads module state itself. Sync is intentionally ungated.
- Bot-002's table rows that still say attendance/orgStructure/unitConversion have "no route gate" are stale; #723 added them to `MODULE_ROUTE_GROUPS` and the mount loop covers them.

Correction to my own earlier App Modes P3-11 audit: its per-module-folder scan reported inventory/sales/purchasing/accounting/tax destination APIs as ungated. That was wrong — the check is route-group middleware, and #723's doc records the correction. The true residual gaps are the two shared-group per-entity checks above.

## 3. Terminology mapping (audit deliverable, SPEC 2)

| SPEC term | Existing code anchor | Relationship |
|---|---|---|
| Resource module | `MODULES` key (e.g. `item`) | Unchanged authority for RBAC/domain. |
| Product module | `PRODUCT_MODULES` key (e.g. `inventory`) | Unchanged entitlement authority. |
| Application module | **New in #732.** Nearest existing shape: an `APP_MODES` destination row (id, route, `permissionKeys`, `module` -> product derivation, readiness, labels, icon) | Presentation-level catalog entry referencing resource modules; never a permission or entitlement key. |
| Business Application | **New in #733.** No existing equivalent | Platform-admin composition over catalog entries. |
| App Mode | `APP_MODES` entry (id, sections, layout, status) | Becomes platform-admin-configured identity inside an application version. |
| Sidebar section | `APP_MODES[*].sections[]` and `SIDEBAR_GROUPS` | Becomes admin-configured per version. |
| Destination | Destination `route` (canonical path) + `module` + `permissionKeys` | Routes stay canonical and mode-independent (SPEC 11). |
| Widget | `DASHBOARD_WIDGETS` entry | Becomes code-owned widget catalog with readiness/labels/sizes added. |
| Industry preset | Doc-only (`MODULAR-MULTI-INDUSTRY-PLATFORM.md`); no code | Not an app, not an entitlement; see 4. |
| Organization assignment | **New in #734.** Nearest existing: plan assignment in `platform-organization` | Pins a published version; one primary per org. |
| Selected-mode preference | Member preference (presentation only) | Preserved; stale IDs resolve to primary fallback (SPEC 7). |

## 4. Multi-industry reconciliation

- `MODULAR-MULTI-INDUSTRY-PLATFORM.md` is direction-only. No industry modules, presets or packs exist in code; there is no industry/business-type column on `organizations` (verified in `packages/db/src/schema` and the organization service types).
- No contradiction: Business Applications are compositions over shared capabilities; industry modules remain domain implementations under the multi-industry spec; presets remain onboarding recommendations. An organization combining General Business with an industry app (SPEC 3.4) matches the multi-industry "more than one industry module without duplicating shared records" rule.
- Consequence for #732: `gym.*` / `clinic.*` catalog keys are validated out until real resource modules/routes exist (SPEC 4.1); only `general.*` entries are seedable today.

## 5. Organization provisioning and the General Business default

1. Creation path: `organization.service.ts createOrganizationService` — one transaction: owner lock, limit check (`maxOwnedPerUser`), name uniqueness, `createWithOwner`, then `seedOrganizationDefaults` (inventory defaults, unit conversions, `recomputeEntitlements` -> Free snapshot), then activity log.
2. The default-assignment hook for #734 is `seedOrganizationDefaults` (or the same transaction): insert the org's General Business assignment pinned to the current published version there. Tenant-visible drafts never occur (SPEC 7).
3. Existing organizations: the population is production data, not inspectable from the repo. BA-D1's backfill must therefore be dry-run-first with a reviewable report (counts, orgs with role mode-grants, orgs with stored mode preferences) before any write, exactly the pattern `role.mode-access.seed.ts` already uses. Rollback = remove assignment rows; no business data is touched.
4. Provisioning outside self-serve: platform admins assign plans via `platform-organization` (`assignPlan`, trial extension, overrides). Application assignment belongs beside these, platform-admin-only in V1.

## 6. Platform admin patterns available to #733

- `PLATFORM_MODULES` (`contracts/platform-admin/registry.ts`): 20 back-office resources with grantable actions; every platform route declares one key (tested by `route-access.int.test.ts` and `route-inventory.spec.ts`). A Business Application editor adds its resource here first, contracts-first.
- `platform_role_permissions` stores keys as text; platform roles are separate from tenant roles. Platform auth is separate from tenant auth.
- `writePlatformAudit` (`platform-auth.audit.ts`): append-only audit with actor and before/after — the pattern SPEC 14 requires for every mutating editor action.
- `platform-sidebar-override`: admin data over a code registry, seed-safe, stale-flagged — the closest existing analogue to "admin configuration over code-owned catalog".
- `platform-seed-change`: validated change-requests against seed-owned data (system role defaults) with `applySeedChange` — precedent for how admin intent touches seed-owned shapes without editing seeds.
- `apps/platform-web` has one feature module per platform resource; #733 adds a `platform-business-application` feature following the same layout.

## 7. RBAC storage and the dynamic-mode migration path

Verified storage facts:

- `role_permissions`: `resource`/`action` are text, `resource_id` is `NOT NULL` default `"*"`; unique index `ux_role_permission` makes backfill inserts idempotent.
- System roles are global (`roles.org_id IS NULL`); custom roles are org-scoped. `syncSystemRoles` deletes any statement failing `findInvalidStatement` — including in custom roles — so any new virtual resource must be in the catalog validation path. `access:mode` already is (section 1).
- `ROLE_MAX_STATEMENTS = 200` (`role/constants.ts`) is enforced only by the Zod `StatementListSchema` on the API path; seeds and direct writes bypass it, so the P4 migration must check it itself (the existing backfill already does).
- `MEMBER_MAX_ROLES = 20`.
- Permission cache: 60 s TTL plus `invalidateMember` / `invalidateRole`; any migration writing statements must invalidate affected roles/members.
- `evaluate`: a scoped statement applies only to a check for that ID; collection checks need `*`. `grantsAll` compares wildcards literally, giving escalation protection for scoped mode grants today.

Safe dynamic-mode migration (for #735, evidence-backed):

1. Read-only preflight: per custom role, current mode grants (fixed IDs), destination permissions, projected grants under the org's assigned app mode IDs, cap impact. No writes.
2. Map fixed mode IDs to application-owned mode IDs only where the org's assigned published versions contain them; retired/unassigned IDs are never newly granted, and historical statements stay recognizable (SPEC 9.2).
3. Apply idempotently (unique index), deny-preserving, cap-checked; roles that would exceed 200 are listed for a human decision, never silently collapsed.
4. System roles are never given org-specific mode IDs; Viewer's navigation-only policy is re-derived, not broadened (BA-D5, verify in P4).
5. Invalidate caches for every changed role; report before/after counts.

## 8. Inclusion vs entitlement independence

The four authorities of SPEC 9.1 exist today as separate mechanisms, which the audit confirms:

| Layer | Mechanism today | Independent? |
|---|---|---|
| Application inclusion | none yet (new in #732–#734) | n/a |
| Product entitlement | `recomputeEntitlements` snapshot + `module-gate.ts` route groups + service feature checks | yes |
| Mode visibility | `access:mode` virtual permission | yes |
| Destination/business action | resource/action permission evaluation + service checks | yes |

Destination APIs not independently gated after #723: only the two shared-group per-entity cases (`party`, `dataExchange`), both in flight (PRs #740, #743). #736's resolver can rely on the gate table in 2.4; it must still treat navigation filtering as presentation, never as the enforcement.

## 9. Migration sequence, rollout, rollback and owner decisions

Sequence (aligned to SPEC 13 and the P1–P5 dependency graph; evidence anchors in brackets):

1. Merge the docs baseline (PR #737). Everything below is blocked on it except this audit.
2. #732 catalog + seed snapshot, reusing `syncCatalog` semantics and the `APP_MODES` destination rows as the initial `general.*` seed list. [2.1, 2.2]
3. General Business published version composed from the seed list; composition rule = current `ga` modes with `ready.web` destinations (BA-D7 evidence below).
4. #734 org assignments + dry-run backfill of existing orgs to General Business; new orgs assigned in `seedOrganizationDefaults`. [5]
5. #735 dynamic mode RBAC with the section 7 migration. [7]
6. #736 resolver/API in compatibility mode behind the existing navigation endpoint shape; legacy `SIDEBAR_TREE`/sidebar service kept until web/mobile migrate. [1, 2.2]
7. Web (#622), then mobile (#623); POS stays independently gated (#624).

Rollback at every step: re-pin prior published version / restore legacy navigation; assignments, versions, mode identities, role statements, preferences and offline outbox are preserved; no business data is deleted (SPEC 13).

Owner-decision evidence:

| ID | Audit evidence |
|---|---|
| BA-D1 (existing orgs -> General Business) | Supported. Backfill must be dry-run-first; population is production data [5.3]. |
| BA-D2 (multiple apps per org, one primary) | No schema obstacle; mirrors multi-industry direction [4]. |
| BA-D4 (inclusion never grants entitlement) | Confirmed by current separation [8]; gate and services enforce independently of any navigation state. |
| BA-D5 (Viewer navigation-only all-mode) | Current Viewer is `allow(*, read)` + derived `list`; mode grants are explicit statements. Navigation-only all-mode is expressible without touching business statements; must be verified in P4 against dynamic IDs [7]. |
| BA-D6 (retired module key) | `syncCatalog` deactivates; `sidebarOverrides.stale` flags. Combined pattern satisfies "preserve history, flag unavailable" [2.1, 2.2]. |
| BA-D7 (initial General Business composition) | Derivable from `APP_MODES`: 6 `ga` modes (inventory 11, sales 5, purchasing 4, crm 4, people 8 destinations, accounting planned with 1) + 8 global destinations; POS is `beta` and excluded. Recommended seed list = `ga` modes' `ready.web` destinations + global destinations. |
| BA-D8 (Gym/Dental keys) | No gym/clinic resource modules, routes or schemas exist; catalog entries for them are blocked by SPEC 4.1 until domain work lands [4]. |

## 10. Risks and next actions

Risks:

1. **Docs baseline not merged.** #732 (Bot-004) and this audit's PROGRESS.md update both need PR #737 on dev. Recommended: Bot-001 merges #737 (direction approved per #738); this audit is delivered as a standalone file that does not conflict with it.
2. **Two gate gaps in flight.** #736's resolver table depends on #740/#743 landing; track them, do not duplicate.
3. **Stale doc rows.** `entitlement-platform.md` still shows attendance/orgStructure/unitConversion as service-gated only; correct on next touch of that file (noted here so nobody re-adds a second gate).
4. **Viewer verification.** BA-D5 is the only decision whose current behavior could silently broaden; it is gated on P4 verification, not assumed.

Next actions: #732 unblocked once #737 merges (seed list = BA-D7 recommendation above); #735 preflight pattern already exists; #736 resolver input contract can be drafted from `navigation` DTOs.
