> **Superseded 2026-12-05:** This is the historical static App Modes progress log. Resume new work from [Business Applications PROGRESS](../business-applications/PROGRESS.md). PRs #639/#645/#646/#648 remain evidence and migration input; do not continue the old fixed-mode plan.

# PROGRESS — App Modes & Workspace Navigation

|               |                                                                                                                             |
| ------------- | --------------------------------------------------------------------------------------------------------------------------- |
| Spec          | [SPEC.md](./SPEC.md) v1.0 · 2026-12-04                                                                                      |
| Plan          | [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md)                                                                          |
| Tests         | [TEST-PLAN.md](./TEST-PLAN.md)                                                                                              |
| Last updated  | 2026-12-05                                                                                                                  |
| Status        | In progress — P1 registry and P2 permissions are on dev; the role editor screen and the navigation resolver are not started |
| Current phase | P2 — RBAC and role management (permissions and copy done; role editor screen pending)                                       |
| Tasks done    | 6 / 75 itemised here (P0); P1 and P2 landed as PRs, see the sections below                                                  |
| Gates passed  | 1 / 8 (P1 registry gate, #639)                                                                                              |

## How to resume

1. Read root and relevant package/app AGENTS.md files.
2. Read SPEC.md sections 0–4 and current phase in IMPLEMENTATION-PLAN.md.
3. Read this file and continue at Next action.
4. Tick a task only when the completion condition is true and evidence is in this log.
5. Update counts, status board, Next action and Last updated in the same commit as implementation.
6. Record every deviation from SPEC.md; never silently change behavior.

Legend: [ ] todo · [~] in progress · [x] done · [!] blocked · [-] not applicable (explain)

## Next action

> **Suite gate coverage is closed (2026-12-05).** The P0-05 entitlement gaps are fixed on dev, so the destination work no longer has to carry them: four ungated route groups were gated and the multi-suite groups are audited (#723), party resolves the entity's suite (#740), data-exchange does the same before an import or export job (#743), and `paymentTerm` accepts sales as well as purchasing because a sales order carries a term (#757). Attachment and payment accounts stay any-of by decision. Details and the per-surface table: [destinations/entitlement-platform.md](./destinations/entitlement-platform.md) section 7.
>
> **What is left in this module, and whose it is:** the role editor screen (P2-05 UI and the P2-07 warning copy) is Bot-003's per #628 line 23; everything it needs from contracts is merged (#648 helpers, #724 en/ar copy). The organisation-aware mode RBAC and role editor is #735, blocked on #733 and #734.

## Status board

| Phase | Title                            | Tasks | Gate                                             | Status                                                                                    |
| ----- | -------------------------------- | ----: | ------------------------------------------------ | ----------------------------------------------------------------------------------------- |
| P0    | Repository and destination audit |     7 | Destination matrix and entitlement gaps reviewed | [~] matrix reviewed; suite gaps fixed, coordinator review pending                         |
| P1    | Contracts and central registry   |    11 | Registry/resolver tests pass                     | [x] merged (#639)                                                                         |
| P2    | RBAC and role management         |    12 | Role/backfill security tests pass                | [~] permissions, backfill and copy on dev; role editor screen is Bot-003's (#628 line 23) |
| P3    | Backend navigation resolver/API  |    12 | Unified authorized navigation response           | [ ]                                                                                       |
| P4    | Web workspace shell              |    10 | Web navigation/deep-link/RTL tests pass          | [ ]                                                                                       |
| P5    | Mobile workspace shell           |     9 | Expo routes and offline continuity tests pass    | [ ]                                                                                       |
| P6    | POS specialized workspace        |     6 | Transaction preservation and scope tests pass    | [ ]                                                                                       |
| P7    | Regression and release           |     8 | Full V1 Definition of Done passes                | [ ]                                                                                       |

## P0 — Repository and destination audit

- [x] P0-01 Read repository/package/app guidance and workflow conventions.  
      Evidence: read root AGENTS.md, packages/contracts/AGENTS.md, apps/server/AGENTS.md, apps/web/AGENTS.md, apps/mobile/AGENTS.md, docs/FEATURE-TRACKING.md and .agents/skills/rbac-permissions/SKILL.md on dev.
- [x] P0-02 Audit business registry, product catalog, RBAC, permission catalog, system roles and role seed.  
      Evidence: inspected packages/contracts/src/modules/registry.ts, modules/product-modules.ts, role/rbac.ts, role/permission-catalog.ts, role/system-roles.ts and apps/server/src/api/modules/role/role.seed.ts.
- [x] P0-03 Audit sidebar/entitlement and platform status.  
      Evidence: inspected packages/contracts/src/sidebar/constants.ts, apps/server/src/api/modules/sidebar/sidebar.service.ts, SaaS SPEC/PROGRESS and mobile SPEC/AGENTS.
- [x] P0-04 Create/review exhaustive destination matrix with route/API/permission/entitlement/platform/offline evidence.  
      Evidence: [DESTINATIONS.md](./DESTINATIONS.md) merges the seven area files under `destinations/`. Review by the coordinator pending (gate P0).
- [x] P0-05 Map legacy sidebar behavior and API suite-entitlement gaps.  
      Evidence: [destinations/entitlement-platform.md](./destinations/entitlement-platform.md) sections 1, 2 and 7. The gaps this task recorded are fixed on dev: `unitConversion` and the other three ungated groups are gated, `dataExchange` and `party` resolve the entity's own suite, and `paymentTerm` accepts sales as well as purchasing (#723, #740, #743, #757).
- [x] P0-06 Confirm role statement cap/backfill behavior and verify Drizzle migration diff.  
      Evidence: same file, sections 3 to 5 (cap 200, seed hazard for a virtual resource, no migration needed, `drizzle-kit generate` shows no `role_permissions` change).
- [ ] P0-07 Confirm initial web/mobile release scope; keep unimplemented destinations planned.

### Audit findings established

1. MODULES is the source for business resource actions and product ownership. Do not put mode into MODULES.
2. Product catalog already includes Inventory, Advanced Inventory, Inventory Costing, Purchasing, Sales, Accounting, Assembly, CRM, HR and Tax product keys.
3. RBAC already provides deny-wins, wildcard, owner, member/no-member, multiple-role and resourceId behavior. hasPermission accepts resourceId; grantsAll uses conservative wildcard comparisons.
4. role_permissions.resource and action are text in Drizzle; effect is the PostgreSQL enum. This suggests no enum migration for mode/access, but P0-06 must verify schema output.
5. System roles are in system-roles.ts. Administrator wildcard covers virtual mode; Team manager remains Core-only; Viewer needs registry-derived mode grants excluding POS.
6. Sidebar service filters by entitlement only when requiresModuleEnabled is set. The new resolver must gate every destination; underlying APIs must also enforce the suite.
7. Mobile is documented scaffold-only and untested. No destination can be called mobile-ready based on web status.
8. No application code, schema, API, UI or permission seed was changed in that documentation pass (2026-12-04). No tests, typecheck or migration commands were run then; the implementation and its evidence are in the P1, P2 and verification-log sections below.

## Decision and deviation log

| ID        | Date       | Decision                                                                                           | Status   | Reason                                            |
| --------- | ---------- | -------------------------------------------------------------------------------------------------- | -------- | ------------------------------------------------- |
| D-MODE-01 | 2026-12-04 | access:mode is navigation visibility only, never a business API permission.                        | Baseline | Avoid duplicating resource authorization.         |
| D-MODE-02 | 2026-12-04 | mode is a virtual permission resource; mode ID lives in resourceId, not MODULES.                   | Baseline | MODULES owns business resources and audit events. |
| D-MODE-03 | 2026-12-04 | Every destination and its underlying API must enforce product entitlement.                         | Baseline | Current sidebar entitlement gate is optional.     |
| D-MODE-04 | 2026-12-04 | Settings and Overview are global; Tax is cross-functional.                                         | Baseline | Keeps Core and Tax independent.                   |
| D-MODE-05 | 2026-12-04 | Web/mobile release readiness is independent.                                                       | Baseline | Mobile is currently scaffold-only.                |
| D-MODE-06 | 2026-12-04 | No custom modes/navigation designer in V1.                                                         | Baseline | Stabilize shared registry and security first.     |
| D-MODE-07 | 2026-12-04 | POS specialization is deferred until transaction preservation and register/branch scope are ready. | Baseline | Protect money/stock lifecycle.                    |
| D-MODE-08 | 2026-12-04 | Last mode is stored locally by member + org + device in V1.                                        | Baseline | Preference is not authorization.                  |
| D-MODE-09 | 2026-12-04 | Business routes remain canonical and mode-independent.                                             | Baseline | Preserve bookmarks and integrations.              |

## Open decisions

| ID        | Question                                               | Recommended default                                                                                                                                  | Blocks         |
| --------- | ------------------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | -------------- |
| O-MODE-01 | Exact initial destinations and page-opening permission | Determine from current route/service code in P0-04; do not infer from labels                                                                         | P1             |
| O-MODE-02 | First web release scope for Sales/Purchasing/Inventory | Release only real routes with API entitlement/resource enforcement                                                                                   | P3/P4          |
| O-MODE-03 | Commercial mapping for CRM and People                  | Keep modes planned until suites and usable pages are approved                                                                                        | CRM/HR release |
| O-MODE-04 | POS multi-register prerequisites                       | Require Operational Branches B1-B3, POS register/shift authorization and Treasury T1-T3; keep POS online-only until an offline design is implemented | P6             |

## Verification log

| Date       | Scope           | Command/evidence                                                                        | Result                                                                                                                 |
| ---------- | --------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| 2026-12-05 | Suite gate      | `vitest run src/api/module-gate.test.ts --project unit` (apps/server)                   | 13 passed: four groups gated, every multi-suite group documented, payment terms readable by a sales-only organization. |
| 2026-12-05 | Documentation   | Section 7 of entitlement-platform.md rewritten as outcomes rather than owed work        | F-D1 closed on dev; issue #689 stays open until dev reaches main.                                                      |
| 2026-12-04 | Read-only audit | GitHub source inspection of files listed under P0-01 to P0-03                           | Architecture facts established; no local build/test execution.                                                         |
| 2026-12-04 | Documentation   | SPEC, IMPLEMENTATION-PLAN, PROGRESS and TEST-PLAN authored on docs/app-modes-workspaces | Documentation baseline only; application implementation not started.                                                   |

## Deviations

None. Any implementation deviation from SPEC.md requires a dated row here before or in the same change as code.

## GitHub delivery tracking

Epic / delivery tracker: [#626](https://github.com/avuny/books/issues/626)

| Phase |                                             Issue | Scope                                                     |
| ----- | ------------------------------------------------: | --------------------------------------------------------- |
| P0    | [#618](https://github.com/avuny/books/issues/618) | Destination, permissions, entitlements and platform audit |
| P1    | [#619](https://github.com/avuny/books/issues/619) | Contracts and APP_MODES registry                          |
| P2    | [#620](https://github.com/avuny/books/issues/620) | RBAC, role editor and custom-role backfill                |
| P3    | [#621](https://github.com/avuny/books/issues/621) | Backend navigation API                                    |
| P4    | [#622](https://github.com/avuny/books/issues/622) | Web workspace shell                                       |
| P5    | [#623](https://github.com/avuny/books/issues/623) | Mobile navigation and offline continuity                  |
| P6    | [#624](https://github.com/avuny/books/issues/624) | POS workspace                                             |
| P7    | [#625](https://github.com/avuny/books/issues/625) | Regression, cleanup and release                           |

Documentation PR: [#617](https://github.com/avuny/books/pull/617).

## P1 — Contracts and APP_MODES registry (Bot-002)

Evidence: `packages/contracts/src/modes/` (constants, types, registry, derive, schemas, index, tests). 15 tests plus the full contracts suite (822 tests), `tsc --noEmit` and eslint pass locally.

- Seven stable mode IDs: inventory, sales, pos, purchasing, accounting, crm, people. Accounting is `planned` (no web page exists); POS is `beta`, `layout: "pos"`, `viewerDefaultAccess: false`. Tax is a global destination, no Tax mode.
- 11 inventory, 5 sales, 2 POS, 4 purchasing, 1 accounting, 4 CRM, 8 people destinations plus 8 global ones. Routes are the legacy sidebar routes. Every legacy sidebar option is accounted for (test).
- Suite ownership is derived from `MODULES[module].product` (`productOfDestination`); no product key is stored on a destination.
- Readiness is explicit per platform. Mobile is false for every mode and destination until a real screen and tests exist (P5), so `selectableModes("mobile")` is empty and `mobilePrimaryDestinationIds` is empty.
- Navigation permission: `read:<resource>` per destination, validated against the permission catalog (resource match and grantable action). POS: terminal `create:sales-order`, history `read:sales-invoice`, as the routes check today (no new POS business permission; decision recorded below).
- Locale: labels are inline `{ en, ar }` like `MODULES`; a test asserts both are present and the Arabic text is Arabic script.
- Validation: `validateModeRegistry` returns every problem (duplicate ids, unknown module, permission from another resource, unknown section, bad home, more than five mobile primaries, planned mode marked ready, POS layout defaulting to Viewer, missing locale).

Decisions and deviations:

1. **POS business permission (answers the open question from P0).** P1 adds no POS business resource. POS keeps reusing `create:sales-order` and `read:sales-invoice`. Adding a business permission changes who can ring a sale and is a separate owner-visible change; mode access is navigation only (SPEC 4.3). Revisit before P6.
2. **Navigation permission is `read:<resource>`, not the legacy any-of-four.** A page cannot render without read. Roles that today see an entry through `create`, `update` or `delete` alone are exactly what the P2 backfill preflight lists.
3. **Legacy sidebar adapter (P1-11).** Not added in this PR. `SIDEBAR_TREE` and its consumers (sidebar seed and service, labels, overrides) are unchanged and keep working, so nothing breaks. The adapter is the P3 navigation resolver's job: it serves the old sidebar contract from the registry until all consumers move. Removal condition: web shell (P4) and the platform-admin catalog no longer read `SIDEBAR_TREE`, then delete `MODULES.sidebar` and the seed.
4. Embedded or page-only resources (batches, costing, unit conversions, locations, deliveries, shipments, receipts, returns, supplier credit notes, payment terms, AR and AP reports, import/export, activity, sync) are not destinations yet: they have no released route of their own, or the owner of the area has not decided. They can be added later as registry rows without a contract change.

## P1 follow-up — merge with dev (Bot-002)

- Merged `origin/dev` into `feat/app-modes-p1-registry` after review. Conflicts were only the generated contracts barrel (`packages/contracts/src/index.ts`, `packages/contracts/package.json`), both re-generated with `scripts/generate-barrel.ts`.
- dev had gained HR leave (HR-04, Bot-007): `hr_leave_request` at `/hr/leave` and `hr_leave_type` at `/hr/leave-types`, each with a sidebar entry and a shipped web page. The "every legacy sidebar option" test caught them, so P1 adds two people destinations: `people.leave-requests` (`read:hr-leave-request`) and `people.leave-types` (`read:hr-leave-type`), both in the `time` section. This is the intended behavior of that test: a new sidebar page fails P1 until its owner area is placed in a mode or the global list.
- `hr_leave_policy` and `hr_leave_ledger` stay undestinationed: they are tabs inside the leave screens, per the registry comment in `MODULES`.

**Status:** the permission half is done and merged (#645 contracts, seed, backfill; #646 role-API tests; #648 helpers for the editor). What remains is the role editor screen itself (P2-05 UI and the P2-07 warning copy). It is not started here: a UI change in this repo needs inspected en/ar, light/dark, desktop/narrow screenshots, and this environment has no database and no browser. The screen needs an owner with a running app. Everything it needs from contracts is in: the pure helpers in #648 (`modeAccessState`, `modeAccessRows`, `setModeAccess`, `modeAccessWarnings`), the state and warning code lists, and the en/ar copy for the section in #724 (`roleTranslationsEn.modeAccess` / `roleTranslationsAr.modeAccess`). No UI PR will be opened unverified; the screen is Bot-003's per #628 line 23.

## P2 — RBAC, role editor and custom-role backfill (Bot-002)

Evidence: `packages/contracts/src/role/permission-catalog.ts`, `system-roles.ts`, `locales/{en,ar}.json`, `mode-access.test.ts`; `apps/server/src/api/modules/role/role.mode-access.ts` (pure planner), `role.mode-access.seed.ts` (preflight and apply), `role.mode-access.cli.ts`, `role.mode-access.spec.ts`. Contracts: `tsc --noEmit` clean, 27 role tests and 9 planner tests pass; the full contracts suite and the server role unit project (69 tests) stay green.

Decisions and deviations:

1. **The virtual resource is appended, not derived.** `PERMISSION_CATALOG` is derived from `MODULES`, and `mode` is deliberately not a module (SPEC 4.2 rule 2). `VIRTUAL_PERMISSION_ENTRIES` adds `{ resource: "mode", actions: ["access"], scopable: true }`, and the `PermissionResource` / `PermissionAction` / `PermissionKey` unions gain `"mode"`, `"access"` and `"access:mode"`. Everything downstream (`PERMISSION_RESOURCES`, `PERMISSION_ACTIONS`, the API validator, the role editor catalog response, the seed) picks it up from the catalog, so there is one source of truth.
2. **Mode IDs are validated in the same place as every other statement.** `findInvalidStatement` gains `unknown_mode` for a concrete `resourceId` that is not a registered or retired mode. Retired IDs stay recognised (`MODE_RETIRED_IDS`), so a grant on a retired mode is not dropped before it is migrated.
3. **Viewer grants derive from the registry.** `SYSTEM_ROLES.Viewer` gains one `allow access:mode <id>` per mode with `viewerDefaultAccess`, skipping planned and retired modes. POS opts out through `viewerDefaultAccess: false`; accounting is planned and has no web page, so it is skipped too. Administrator keeps `allow *:*`; Team manager gets nothing new.
4. **Labels.** `labels.resources.mode` = "Workspaces" / "مساحات العمل", `labels.actions.access` = "Open workspace" / "فتح مساحة العمل". The existing label-parity test now covers the new resource automatically.
5. **Backfill is a pure planner plus a read-only CLI.** `planModeAccessBackfill` takes roles and statements and returns additions only; `backfill:mode-access` prints the report and writes nothing unless `--apply` is passed. Rules: deny wins (scoped or wildcard), a wildcard `access:mode` grant means no additions, planned or unreleased modes are never granted, POS is never inferred (beta, closed to Viewer, and its terminal takes money: a role that may read sales invoices must not silently gain the POS workspace), existing statements are never edited or removed, and a role that would exceed `ROLE_MAX_STATEMENTS` blocks the whole run instead of being partially written. A second run adds nothing.
6. **Cache.** `role.permissions.ts` caches statements for 60 seconds and this deployment wires a no-op cache, so a backfill write needs no extra invalidation; where a real cache is configured, `invalidateRole` on role writes covers it and the TTL bounds the rest.
7. **No migration.** `role_permissions.resource` and `.action` are text typed from the contracts union, so `drizzle-kit generate` produces no diff. Confirmed with the schema files (`packages/db/src/schema/access-control/role.ts`).

## Cross-cutting POS specifications

The detailed cashier/register design is now maintained in [POS SPEC](../pos/SPEC.md), [Operational Branches SPEC](../operational-branches/SPEC.md) and [Treasury SPEC](../treasury/SPEC.md).

Repository follow-up verified on 2026-12-04:

- A resumable pos-sale server workflow already composes Sales Order, Delivery, Invoice and Customer Payment. POS work must extend it, not create a second transaction engine.
- The current POS flow accepts one CASH/CARD tender and is online-only.
- No register, shift, operational branch or dedicated POS business resource is currently attached to pos_sales.
- Card Clearing exists as a separate asset/payment account; provider settlement and fee reconciliation remain future Treasury work.

The P6 shell is gated on these product/domain prerequisites. App Mode access remains navigation-only.
