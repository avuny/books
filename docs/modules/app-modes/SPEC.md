# App Modes & Workspace Navigation — Product and Technical Specification

> Version: 1.0 · 2026-12-04  
> Status: Proposed implementation baseline  
> Platforms: Web and mobile (shared domain model; independent platform release)  
> Scope: Cross-cutting application-shell capability

> **AMENDMENT A (2026-12-05, Proposed).** Modes and dashboard widgets become configured data, not a code-only registry. This supersedes section 6.1 to 6.3 (registry location and fields), the "dashboard is shared, not a mode" statement in 1.2, and the fixed seven-mode list in 2.2. See [ADR-2026-12-05](../../decisions/ADR-2026-12-05-app-modes-as-data.md) and Appendix A below. Authorization rules in section 4 are unchanged: a mode never grants permission. Not accepted until the owner answers the ADR questions; implementation of the old registry-dependent phases is paused on acceptance.

## 0. Agent reading order and authority

Before implementation, read:

1. Root AGENTS.md.
2. packages/contracts/AGENTS.md and apps/server/AGENTS.md.
3. apps/web/AGENTS.md and apps/mobile/AGENTS.md.
4. .agents/skills/rbac-permissions/SKILL.md.
5. This SPEC.md, then IMPLEMENTATION-PLAN.md, PROGRESS.md and TEST-PLAN.md.
6. Existing sources listed in §2.5 Repository audit.

This document specifies product behavior and cross-platform navigation. It does not replace the SaaS entitlement specification, resource permission registry, business-module specifications or mobile offline-sync rules. Those remain authoritative for their domains. If an implementation finds a conflict, record it in PROGRESS.md and propose a deviation before changing an established contract.

## 1. Executive summary

### 1.1 Problem

Avuny Books is evolving from an inventory-led application into a multi-suite ERP. A single global sidebar on web, or one global tab bar on mobile, will accumulate unrelated destinations. This makes the application harder to learn and forces employees to navigate functions unrelated to their roles.

### 1.2 Solution

Introduce **App Modes** (also called Workspaces): task-oriented environments grouping related destinations behind a persistent switcher.

Initial mode concepts:

- Inventory
- Sales
- POS
- Purchasing
- Accounting
- CRM
- People (HR)

A mode has its own landing destination, navigation sections and platform-specific primary navigation. Web and mobile share the same mode IDs, business meaning, ownership and authorization rules while rendering platform-appropriate navigation.

The organization overview/dashboard and global Settings remain shared application areas, not operational modes. (Amended by Amendment A: the dashboard route is shared, but its widget set is configured per mode.) Tax remains cross-functional, not a standalone mode.

### 1.3 Governing principle

**Entitlements determine what the organization may use. Resource permissions determine what a member may do. Mode access determines which workspaces the member may discover and select. The selected mode is a navigation preference, never an authorization credential.**

Modes must not create a second business permission engine, duplicate suite ownership or become a boundary for API, data, sync or tenant access.

## 2. Product context and repository baseline

### 2.1 Product suite target matrix

This is the product direction supplied for this planning baseline. It is not a UI hard-code list and does not replace the resolved organization entitlement snapshot.

| Product suite | Intended plan availability | Capabilities / notes |
|---|---|---|
| Core | Always on | Users, roles, organization, invitations, entitlements, activity log and sync |
| Inventory | Free, Pro, Max | Items, categories, units, warehouses, stock movements, adjustments |
| Advanced Inventory | Pro, Max | Batches and transfers |
| Inventory Costing | Max | Inventory valuation/costing |
| Sales | Pro, Max | Customers, sales orders, deliveries, invoices, credit notes, customer payments and POS |
| Purchasing | Pro, Max | Vendors, purchase orders, shipments, receipts, returns, bills, supplier payments and supplier credit notes |
| Accounting | Pro, Max | Accounting operations and financial reports |
| Tax | Free, Pro, Max | Tax codes, rates, groups, rules and reports |
| Assembly | Max | BOM and assembly orders |
| CRM | Not assigned yet | Leads, opportunities, activities and campaigns |
| HR Core | Not assigned yet | Employees, departments, positions, branches and grades |
| HR Attendance | Not assigned yet | Attendance, shifts, holidays, overtime and corrections |
| Planned HR | Not assigned yet | Leave, payroll, expenses/loans, recruitment, onboarding/exit, performance, training, self-service and HR reports |
| Inventory reservation | Planned | Not part of initial workspace rollout |

The runtime source of truth is packages/contracts/src/modules/product-modules.ts and the derived module catalog. The plan labels above describe intended commercial mapping. Runtime code must read the resolved entitlement snapshot and must not compare strings such as Free, Pro or Max in UI components.

### 2.2 Proposed mode catalog

| Mode ID | Name | Product suites contributing destinations | Release direction |
|---|---|---|---|
| inventory | Inventory | Inventory, Advanced Inventory, Inventory Costing, Assembly | First operational workspace candidate |
| sales | Sales | Sales | Release as real Sales destinations ship |
| pos | POS | Sales; optional enforceable POS feature entitlement if one is introduced | Separate focused layout; hide until the transaction path ships on a platform |
| purchasing | Purchasing | Purchasing; relevant Tax context | Release as purchasing pages ship |
| accounting | Accounting | Accounting, with Tax integrations | Web/mobile availability is independent; current web page gap is documented below |
| crm | CRM | CRM | Planned until entitlement allocation and usable destinations are approved |
| people | People | HR Core, HR Attendance and future HR suites | Planned until entitlement allocation and usable destinations are approved |

Modes are not product suites. A mode may contain destinations owned by several suites. A suite may contribute to more than one mode. Do not create a new mode merely because another suite or resource is added.

### 2.3 Cross-cutting functionality

**Global Settings (Core)** is outside operational modes and is accessible from the shared shell when the member has the relevant Core permissions. It includes organization settings, members, roles, invitations, plan/subscription management, suite settings, activity log, user preferences and relevant sync settings. Tax configuration may be linked from Settings when entitled and authorized.

**Organization Overview** is a shared destination. It is not a mode and cannot be used as a permission bypass.

**Tax** is cross-functional. Configuration belongs in Settings; tax workflows appear in relevant Sales, Purchasing and Accounting contexts. An organization with Tax enabled on Free must not need Accounting merely to use entitled Tax features.

**Shared shell utilities** include organization switching, global search, notifications, sync status and profile. They retain their own permissions and API data checks.

### 2.4 Terminology

| Term | Meaning |
|---|---|
| Product suite / product module | Commercial entitlement unit, e.g. inventory_advanced |
| Registry module | Business resource in MODULES, with actions and product ownership, e.g. item |
| App Mode | Curated workspace grouping destinations, e.g. inventory |
| Destination | Page/workflow inside a mode, tied to a registry module |
| Mode access | Virtual RBAC permission access:mode scoped by resourceId = mode ID |
| Resource permission | Existing action/resource permission, e.g. read:item |
| Entitlement | Resolved organization suite, feature or limit state |
| Preference | Last selected mode for a member, organization and device |
| Global destination | Shared destination outside operational modes, usually Core |

### 2.5 Repository audit (dev baseline)

These facts were verified by inspecting the repository's dev branch while preparing this specification:

| Area | Current evidence | Design consequence |
|---|---|---|
| Business registry | packages/contracts/src/modules/registry.ts | MODULES owns business resources, grantable actions, activity events, product ownership and legacy sidebar metadata. Keep business responsibilities; migrate navigation metadata deliberately. |
| Product catalog | packages/contracts/src/modules/product-modules.ts and modules/catalog.ts | ModuleSpec.product already connects each resource to a product suite. Derive ownership; never duplicate it in modes. |
| Permission evaluation | packages/contracts/src/role/rbac.ts | Owner, no-access members, wildcard matching, deny-wins, resourceId matching and multi-role aggregation already exist. Reuse them. |
| Permission catalog | packages/contracts/src/role/permission-catalog.ts | Permission unions/catalog are derived from MODULES. Add virtual mode permission as an explicit extension, not a fake business entry. |
| Role persistence | packages/db/src/schema/access-control/role.ts | role_permissions.resource/action are text; effect is a PostgreSQL enum and resource_id is text. Adding mode/access should not require a database enum migration; verify by generating/diffing schema. |
| System roles | packages/contracts/src/role/system-roles.ts and apps/server/src/api/modules/role/role.seed.ts | Administrator wildcard already covers new modes. Team manager has Core administration rights. Viewer currently derives read/list grants and needs explicit mode defaults. |
| Sidebar | packages/contracts/src/sidebar/constants.ts and apps/server/src/api/modules/sidebar/sidebar.service.ts | Legacy sidebar comes from MODULES.sidebar / SIDEBAR_TREE. The service checks any grantable resource action; product entitlement is only applied when requiresModuleEnabled is set. This is not universal suite enforcement. |
| Role editor | apps/server/src/api/modules/role/SPEC.md and RBAC skill | Role updates invalidate permission caches; escalation guard remains mandatory. Existing UI preserves statements it cannot edit. |
| Web | apps/web/AGENTS.md | TanStack Router shell, feature modules, generated API, i18n and cosmetic permission hiding conventions apply. |
| Mobile | apps/mobile/AGENTS.md and docs/modules/mobile/SPEC.md | Mobile is documented as scaffold-only and untested. Do not advertise mobile destinations until real routes/screens and tests exist. Offline/outbox rules remain authoritative. |
| SaaS | docs/modules/saas-architecture/SPEC.md and PROGRESS.md | Entitlements are snapshot-driven. Modes must not read plans/subscriptions directly. |

**Critical gap:** the current sidebar's optional requiresModuleEnabled flag is not sufficient. The new resolver must require an enabled entitlement for every operational destination, and each destination's underlying API/service must independently enforce the same suite entitlement. Hiding navigation is not API enforcement. P0 in the implementation plan must identify missing entitlement gates and coordinate them with the SaaS work before those destinations are released.

## 3. Goals and non-goals

### 3.1 Goals

1. Reduce navigation clutter through task-oriented workspaces.
2. Share one typed mode/destination model across web and mobile.
3. Allow roles to grant access to selected modes using existing RBAC.
4. Keep resource permissions and API authorization independent.
5. Filter every operational destination by entitlement and platform implementation state.
6. Keep global Settings, organization switching, search, notifications and sync outside modes when authorized.
7. Support English, Arabic and RTL.
8. Provide adaptive mobile/tablet navigation.
9. Preserve canonical routes, history and deep links.
10. Preserve offline records, queued writes and sync scope when switching modes.
11. Support specialized layouts such as POS without creating another application.
12. Make new suites/destinations registry-driven and testable.

### 3.2 Non-goals for V1

- Tenant-defined custom modes or a navigation designer.
- Replacing resource-action RBAC.
- Treating mode as API, data, tenant, branch, warehouse or register authorization.
- A role-per-mode join table or second authorization service.
- Changing plan pricing or entitlement definitions.
- Rewriting business workflows or prefixing existing routes with mode IDs.
- Mode-scoped PowerSync subscriptions or sync authorization.
- Branch-, warehouse-, department- or register-level data scope.
- A new POS transaction, payment or outbox lifecycle.

## 4. Authorization and entitlement model

### 4.1 Four separate decisions

| Layer | Question | Authority |
|---|---|---|
| Organization entitlement | May this organization use the suite/feature? | Resolved entitlement snapshot |
| Mode access | May this member discover/select this workspace? | Effective RBAC statements |
| Destination access | May this member open this destination? | Existing page-opening resource permission |
| Business/API access | May this member perform an action on this record? | Existing service-level entitlement, permission, scope and domain checks |

Never collapse these into one boolean.

### 4.2 Add virtual permission resource

Add one virtual permission resource, **mode**, with action **access**. The permission key is **access:mode**. The specific mode ID is stored in resourceId.

Example allow statement:

~~~ts
{
  effect: "allow",
  resource: "mode",
  action: "access",
  resourceId: "inventory",
}
~~~

A POS grant uses resourceId = pos. A deny uses effect = deny. resourceId = * grants all registered modes. Existing allow *:*:* already covers mode access through wildcard semantics.

Implementation rules:

1. Extend permission catalog/type definitions with virtual mode/access.
2. Keep mode out of MODULES because it is not a business resource, product suite, audit aggregate or database module.
3. Type access:mode as a valid permission key.
4. Validate each non-wildcard mode resourceId against APP_MODES. Reject unknown IDs. Keep retired IDs recognized as deprecated until their grants are safely migrated/removed.
5. Reuse evaluate, canAccess, hasPermission and grantsAll unchanged in semantics.
6. Add localized role-editor labels for resource mode and action access in English and Arabic.
7. Ensure role catalog, API validator, role editor and system-role seed agree on the virtual resource.
8. Do not add a separate user-mode table or authorization engine.

The current role_permissions resource/action columns are text. No database migration is expected for this addition, but confirm this with the schema toolchain and a generated migration diff.

### 4.3 Mode access is navigation only

access:mode is a workspace discoverability permission.

- It does not grant read:item, create:sales-invoice or any business permission.
- It does not bypass organization entitlement.
- It does not grant API, record, sync, branch, warehouse or register access.
- It is not required by business API routes.
- It is evaluated by the navigation resolver and mode switcher only.

A member with resource permission but no mode access may still open an authorized canonical deep link or focus view, subject to real suite entitlement and resource checks. The user does not gain the denied mode navigation. Conversely, mode access without read:item does not permit reading item data. Any future requirement to block underlying data must use resource/data-scope permissions, not a mode ID.

### 4.4 Mode availability

A mode is selectable only when:

~~~text
ModeSelectable =
  mode released for this client
  AND at least one destination implemented for this client
  AND at least one destination's suite entitlement is enabled
  AND member allowed access:mode for this mode ID
  AND member has that destination's navigation permission
~~~

Each destination must be registered, implemented for the current client, owned by a real MODULES resource, entitled by the resolved snapshot, satisfy additional enforceable feature requirements and pass its page-opening permission.

A mode remains available when some of its destinations are unavailable. Inventory remains usable if Inventory is enabled even when Inventory Costing is locked. Only the costing destinations are omitted/locked.

Server resolution is authoritative. Client filtering is presentation only.

### 4.5 Business enforcement order

For each protected business operation:

1. Authenticate and resolve organization membership.
2. Enforce product-suite and feature entitlement.
3. Enforce exact resource/action permission.
4. Enforce record scope and domain rules.
5. Perform the operation.

The active mode is not part of this sequence. No entitlement must deny the operation even when resource permission exists. No resource permission must deny it even when the organization has entitlement.

Locked upgrade information is presentation only. Follow product catalog showLocked policy and show upgrade details only to members allowed to view/manage plan information. Upgrade cards never enable operations.

### 4.6 Default role behavior

- **Owner:** current implicit full access; sees all entitled, implemented modes.
- **Administrator:** existing allow(*, *) covers all modes and IDs; existing deny on organization deletion remains.
- **Team manager:** keep existing Core statements; no automatic operational mode grants. Settings appears only for its Core permissions.
- **Viewer:** retain read/list-only business rights. Add access:mode for released modes whose registry entry opts into Viewer visibility. POS is excluded by default. Mode grants never add write permissions.
- **Custom roles:** explicit per-mode configuration; multi-role aggregation and deny-wins semantics remain.
- **Inactive, portal and nonmember users:** remain without managed-member permissions and receive no operational modes.

Viewer defaults must derive from the mode registry, not a hard-coded UI list.

### 4.7 Privilege escalation

The existing grantsAll(actor, statements) guard remains mandatory for role creation, updates and assignment. To grant a scoped mode, the actor must already hold that same mode ID or an appropriately broad grant under the current conservative wildcard rules. A user with Inventory-only access cannot grant resourceId = * to grant every current and future mode. Do not special-case mode to bypass the guard.

### 4.8 Existing custom-role backfill

Existing custom roles predate access:mode. Enforcing it without a backfill could hide workflows that users currently see.

Before enforcing mode access:

1. Produce a read-only preflight report from existing custom-role statements and final destination-to-permission mapping.
2. For each role, derive modes for which it currently has at least one collection-level navigation permission. Respect deny-wins behavior.
3. Add an idempotent allow mode access statement for each qualifying mode ID. Do not add wildcard grants unless the role already has a wildcard that covers them.
4. Preserve all existing resource statements, denies, IDs and unrelated values.
5. Do not grant planned/unreleased modes.
6. Check ROLE_MAX_STATEMENTS before writes. Fail preflight with an actionable report rather than exceed the limit.
7. Wildcard roles already cover new permission; do not add redundant specific statements.
8. Verify representative members and effective permissions after backfill.

Backfill changes workspace visibility only. It must not add or broaden business permissions. Running it a second time must produce zero writes.

If legacy sidebar any-action visibility differs from the new page-opening permissions, document affected roles and resolve compatibility before rollout. Do not silently remove existing workflow entry points.

## 5. User experience

### 5.1 Shared shell

Expose, when authorized:

- Organization switcher.
- App Mode Switcher.
- Global search.
- Notifications.
- Sync status.
- Global Settings shortcut.
- User/profile menu.

Organization and mode switchers are separate controls. Changing organization reloads membership, entitlement and permission state before displaying modes. The active mode name and icon remain visible; color alone is insufficient.

### 5.2 Web desktop

- Organization selector at the top of the organization shell.
- Labelled mode selector directly beneath it, with icon, name and dropdown affordance.
- Selecting a mode opens its best available landing destination.
- Sidebar displays only destinations/sections in the active mode that pass all visibility checks.
- Settings and shell utilities stay outside operational mode navigation.
- About twelve top-level destinations per mode is a usability target, not a hard limit.
- Preserve browser history, refresh and direct route loading.

### 5.3 Mobile phone

- Labelled active-mode control (icon, name and chevron) in the header.
- Mode launcher opens as a bottom sheet.
- Bottom navigation holds up to five meaningful primary destinations per mode. Use fewer when the mode has fewer meaningful destinations; do not pad with placeholders.
- Other destinations go in a More screen/secondary navigation.
- Preserve each primary destination's navigation stack where router structure allows.
- Keep sync state/pending-operation indicators visible in the shared shell.
- Settings/profile remain reachable without consuming an operational tab.

### 5.4 Tablet and large windows

Do not keep the phone bottom bar unchanged at larger widths. Use a navigation rail or expanded navigation selected from the existing responsive/window-size system.

### 5.5 Mode launcher

List only selectable modes. Each entry may show icon, localized name, brief purpose, recent-mode marker and authorized upgrade information. If only one mode is selectable, open it without a redundant launcher step. If several are available and no preference exists, show the launcher or a later explicitly configured default mode.

Planned/unimplemented modes must not appear as working workspaces.

### 5.6 POS specialized layout

POS has a specialized layout, but App Mode access remains navigation-only. Today the POS API reuses Sales Order create and Sales Invoice read permissions; the dedicated POS business authorization and narrow internal service delegation are open implementation decisions in the POS specification.

Requirements:

- Transaction-first full-screen workspace.
- Large touch targets and clear scan/search, cart and payment regions.
- Minimal unrelated navigation.
- Clear POS identity and explicit exit/switch action.
- Visible connectivity, processing and retry state.
- Switching from a non-empty/active cart requires an explicit preserve, park or cancel decision. Never discard silently.
- Reuse the existing pos-sale orchestrator and canonical Sales Order, Delivery, Invoice and Customer Payment services. Do not create a duplicate sales, inventory, payment or outbox lifecycle.
- The current quick-sale path is online-only. Do not advertise offline sales or card acceptance until a separate offline authorization, payment, replay and reconciliation design is implemented.
- Register/shift, operational branch scope and Treasury tender/account rules are separate prerequisites for production cashier operations.
- Hide POS on platforms where the full transaction path and exit protection are unimplemented or untested.

The full cashier, register, shift, tender, branch and payment-control specification is [POS SPEC](../pos/SPEC.md). It depends on [Operational Branches](../operational-branches/SPEC.md) and [Treasury](../treasury/SPEC.md).

## 6. Shared mode registry

### 6.1 Location and separation

Add packages/contracts/src/modes/:

~~~text
packages/contracts/src/modes/
  constants.ts
  types.ts
  registry.ts
  derive.ts
  schemas.ts
  index.ts
  tests/
~~~

Wire the package root and exports following packages/contracts/AGENTS.md. Registry data and pure functions must not import database, HTTP, React, filesystem or platform APIs.

Keep sources separate:

| Source | Owns | Must not own |
|---|---|---|
| MODULES in modules/registry.ts | Business resources, actions, product ownership, activity events | Workspace grouping/preferences |
| PRODUCT_MODULES / MODULE_CATALOG | Suite metadata, dependencies and entitlement vocabulary | Per-member navigation |
| APP_MODES in modes/registry.ts | Mode definitions, layouts, sections, destinations, platform readiness and mobile primary navigation | Business action catalog or plan prices |
| RBAC | Effective allow/deny decisions | Navigation presentation |
| Entitlement resolver/snapshot | Organization suite/feature availability | Role or user preferences |

APP_MODES becomes the source of truth for operational navigation. Existing MODULES.sidebar and SIDEBAR_TREE consumers must be migrated with an adapter. Remove duplicate sidebar metadata only after web, mobile, platform-admin/catalog and seed consumers no longer depend on it.

### 6.2 Mode fields

Each mode defines:

- Stable lower-kebab ID; never silently rename/reuse.
- Localized name and description in English and Arabic.
- Shared icon identifier supported by both clients.
- Display order.
- Status: planned, beta, ga or retired.
- Layout: standard or pos.
- Explicit platform readiness for web and mobile independently.
- Preferred home destination ID with fallback behavior.
- Ordered sections.
- Ordered mobilePrimaryDestinationIds, maximum five.
- viewerDefaultAccess boolean.

Planned modes may exist in the registry for roadmap/validation, but do not render as working entries.

### 6.3 Destination fields

Each destination defines:

- Stable destination ID.
- Owning ModuleKey from MODULES.
- Section ID.
- Localized label (and description where useful).
- Icon.
- Canonical organization-relative route.
- One or more existing navigation permission keys (OR semantics), validated against the destination resource.
- Per-platform readiness/release.
- Optional enforceable feature requirements using existing feature keys.
- Whether it is the primary automatic mode target for its resource.
- Optional offline metadata: online_only, offline_read or offline_write_queue. This is presentation/capability metadata, not authorization.

Product ownership is derived from MODULES[destination.module].product. Do not duplicate a product key in the destination object or hard-code plan/module state.

Validate in tests:

1. Mode IDs and destination IDs are unique.
2. Every destination references a real registry module.
3. Permission keys exist and belong to that resource.
4. Section, home and mobile-primary references exist within the mode.
5. Mobile primary has no duplicates and maximum five.
6. Platform readiness is explicit; no destination is assumed ready by omission.
7. Every business navigation item is in one mode or explicitly classified as global.
8. Every resource has exactly one primary auto-navigation target unless a documented domain rule says otherwise.
9. A mode with no released destination cannot be selected.

### 6.4 Global destinations

Represent global Settings/Overview separately in the same navigation contract/response. Global destinations identify their owning Core resource and navigation permission. Do not create a fake Core operational mode.

Tax setup is global/contextual; tax workflow links may appear within Sales, Purchasing and Accounting without creating a Tax mode.

## 7. Backend navigation contract

### 7.1 Unified endpoint

Introduce or evolve one authenticated organization navigation endpoint:

**GET /organizations/{orgId}/navigation**

Confirm exact route conventions and the current sidebar endpoint before implementation. Keep the legacy sidebar response as an adapter until all existing consumers migrate.

Response contains organization ID and navigation/snapshot version where available, selectable modes, localized metadata, layout, sections, authorized destinations, chosen landing destination, mobile primary/More destinations and permitted global destinations. Return resolved navigation, not raw permission statements or private role details.

### 7.2 Platform hint

A hint such as platform=web|mobile may filter destinations that are implemented on that client. It is presentation metadata, not a trusted authorization input. Manipulating it must not change access to modes, modules, records or operations.

### 7.3 Resolver

Build pure resolver logic in contracts and server orchestration that loads active membership/effective permissions plus the resolved entitlement snapshot.

Resolver must:

1. Exclude planned, retired and unsupported destinations.
2. Derive product ownership from MODULES.
3. Require suite state enabled and all required feature states.
4. Evaluate access:mode for the specific mode ID.
5. Evaluate destination navigation permission using existing deny-wins RBAC rules.
6. Remove destinations that fail any gate.
7. Remove modes with no destinations remaining.
8. Select an available landing destination.
9. Return global destinations separately.
10. Sort deterministically.

Owners use current owner semantics. Pure resolver performs no I/O.

### 7.4 Cache and invalidation

- Never put personalized navigation into a shared public cache.
- Keep private/no-store response semantics.
- Refresh after role statement changes, member-role assignments, entitlement changes, organization changes, platform release changes and sign-out.
- Reuse existing role permission cache invalidation and entitlement snapshot versioning.
- No logout/login required after ordinary changes.

### 7.5 API authorization

Every business endpoint independently enforces suite entitlement, resource/action permission, organization/tenant scope, data scope and domain rules. Never add access:mode to business route middleware.

The current optional sidebar gate does not prove API entitlement enforcement. Audit every destination's actual service. Coordinate missing suite gates with the SaaS SPEC/PROGRESS before release.

## 8. Routing and cross-mode links

### 8.1 Canonical routes

Do not prefix business routes with mode ID. Preserve organization-relative routes such as:

~~~text
/organization/{orgId}/items/{itemId}
~~~

A mode landing route may use /organization/{orgId}/m/{modeId}, but business record identity and canonical URLs remain mode-independent.

### 8.2 Deep-link resolution

1. Authenticate and resolve organization.
2. Enforce target resource entitlement and permission through existing backend services.
3. Resolve resource's primary mode/destination.
4. If current mode contains it and mode access passes, retain current mode.
5. Otherwise switch to another accessible mode containing it, when available.
6. If no accessible mode exists but resource permission and entitlement pass, render an authorized record focus view without denied mode navigation.
7. If entitlement or resource permission fails, show existing access-denied/feature-unavailable behavior. Never reveal record data.

If a focus view is unsupported for a route, show a clear unavailable-workspace state; do not bypass resource checks.

### 8.3 Cross-mode links and history

A Sales Order may link to stock movements; a Purchase Receipt may link to a batch; an invoice may link to an accounting journal. Switch mode or open contextual detail/focus view as appropriate. Target always checks its entitlement and resource permission.

Web refresh/back/forward must derive consistent active mode. Mode selection creates predictable history. Mobile back must not unexpectedly exit the organization because a mode changed. Deep links take precedence over saved preference.

## 9. Preferences and organization switching

V1 remembers last selected mode per member + organization + device/client. Local persistence is sufficient; do not add a preference DB table or cross-device sync in V1.

Launch order:

1. Resolve authorized deep link.
2. Restore last selected mode if still selectable.
3. If one mode is selectable, open it directly.
4. If several modes exist and no preference, show launcher.
5. If no operational modes exist, show Overview and authorized global destinations.

Organization switching reloads the new organization context and only its own preference.

After permission/entitlement changes, refresh navigation, remove unavailable destinations, move to another mode/Overview if needed, and preserve records and queued operations. POS must protect active transactions before exit.

## 10. Offline and synchronization

Modes do not alter sync authorization or tenant data scope.

- Active mode is never proof of sync access.
- Switching modes must not clear SQLite rows, cached data, PowerSync state or durable outbox.
- It must not discard/rewrite pending mutations.
- Existing server sync validation, idempotency, replay-time entitlement/permission checks and conflict behavior remain authoritative.
- Offline navigation may use last resolved snapshot as stale presentation data only. Mark it stale while disconnected.
- On reconnect, refresh membership, entitlements, permissions and navigation before new online actions.
- Replayed writes are revalidated on server as today.
- Do not add mode-specific sync streams/selective downloads in V1.
- Offline metadata never expands sync scope.

If access is revoked while the phone is offline, the server rejects the next protected request/replay. The client surfaces the failure and keeps the operation visible under existing outbox/conflict rules.

## 11. User stories and acceptance criteria

### US-MODE-01 — Switch workspaces

As an organization member, I want to switch between assigned workspaces so that I can focus on my tasks.

- AC-01.1 Web displays a labelled switcher in the organization shell.
- AC-01.2 Mobile displays a labelled header selector and bottom-sheet launcher.
- AC-01.3 Only selectable modes for current organization, member and platform appear.
- AC-01.4 Selecting a mode opens its available landing destination without re-authentication.
- AC-01.5 Active mode name and icon remain visible.
- AC-01.6 One-mode users do not get a redundant launcher.
- AC-01.7 Organization switching recalculates modes and does not reuse another org's state.

### US-MODE-02 — Mode-specific navigation

As a user, I want each mode to show only its relevant destinations.

- AC-02.1 Web sidebar is derived from the active mode's permitted destinations.
- AC-02.2 Mobile shows at most five meaningful primary destinations.
- AC-02.3 Secondary destinations are reachable through More/secondary navigation.
- AC-02.4 Tablet uses adaptive rail/expanded navigation.
- AC-02.5 Settings, Overview and global utilities remain outside operational mode sections.
- AC-02.6 Planned, retired and unimplemented destinations never appear as working links.
- AC-02.7 Web/mobile readiness is evaluated independently.
- AC-02.8 A mode with no usable destinations is not selectable.

### US-MODE-03 — Entitlement-aware modes

As an owner, I want workspaces to reflect enabled suites.

- AC-03.1 Destination product ownership is derived from the business registry.
- AC-03.2 Destination appears only when its suite and required features are enabled.
- AC-03.3 One locked suite does not hide unrelated destinations in the same mode.
- AC-03.4 API/service independently denies operations when suite entitlement is unavailable.
- AC-03.5 Resolver never reads plan/subscription rows directly.
- AC-03.6 Upgrade info follows existing policy and never enables operations.
- AC-03.7 Tax remains usable to an entitled organization without Accounting.

### US-MODE-04 — Mode permissions

As an administrator, I want to grant selected modes through roles.

- AC-04.1 Canonical permission is access:mode.
- AC-04.2 Mode ID is resourceId, not part of a new permission-key family.
- AC-04.3 IDs are validated against mode registry.
- AC-04.4 Allow/deny, wildcard, owner and multiple-role semantics match existing RBAC.
- AC-04.5 Unknown IDs are rejected.
- AC-04.6 access:mode alone grants no business data/API access.
- AC-04.7 Resource permissions do not automatically grant mode visibility after migration.
- AC-04.8 Existing escalation guard applies.

### US-MODE-05 — Role editor

As an administrator, I want a dedicated Mode Access section.

- AC-05.1 Editor shows localized tri-state setting per mode: Inherit, Allow or Deny.
- AC-05.2 Editor writes/removes matching access:mode statement and resourceId.
- AC-05.3 Mode access does not auto-add resource permissions.
- AC-05.4 Warn when a role can enter a mode but has no destination permission.
- AC-05.5 Hint when role has destination permissions but no mode access.
- AC-05.6 Non-entitled modes may be preconfigured by authorized administrators, but remain unselectable until entitlement exists.
- AC-05.7 Wildcard, deny, scoped and uneditable statements are preserved.
- AC-05.8 Existing escalation validation remains authoritative.

### US-MODE-06 — Existing custom roles

As an existing organization, I want my current navigation preserved.

- AC-06.1 Read-only preflight report precedes writes.
- AC-06.2 Backfill grants only mode visibility supported by existing destination permissions.
- AC-06.3 Explicit denies and wildcards are respected.
- AC-06.4 Business resource statements are unchanged.
- AC-06.5 Backfill is idempotent and respects ROLE_MAX_STATEMENTS.
- AC-06.6 Unreleased modes receive no grants.
- AC-06.7 Multi-role members retain expected effective visibility.

### US-MODE-07 — Independent resource authorization

As the system owner, I want mode navigation separate from business authorization.

- AC-07.1 Business APIs do not check access:mode.
- AC-07.2 Each business request checks entitlement before resource permission/domain rules.
- AC-07.3 Missing resource permission returns existing 403 behavior.
- AC-07.4 Mode access alone cannot authorize a record/mutation.
- AC-07.5 Authorized deep link can open a focus view without exposing denied navigation.
- AC-07.6 Hiding a destination never replaces server authorization.

### US-MODE-08 — Deep links

As a user, I want existing links and cross-module workflows to work in every mode.

- AC-08.1 Canonical business routes remain unchanged.
- AC-08.2 Deep links resolve the primary mode where available.
- AC-08.3 Mode switch/focus view happens only after real entitlement/resource authorization.
- AC-08.4 Unauthorized records never reveal data.
- AC-08.5 Browser history and mobile back navigation remain consistent.

### US-MODE-09 — POS safety

As a cashier, I want a dedicated POS environment that protects active transactions.

- AC-09.1 POS layout is used only on platforms where POS is shipped.
- AC-09.2 POS identity is textually clear, not color-only.
- AC-09.3 Exiting non-empty cart requires preserve/park/cancel.
- AC-09.4 Preserved transaction survives navigation and app restart.
- AC-09.5 Existing capture/payment/promotion lifecycle is reused.
- AC-09.6 Offline and pending-promotion status is visible.
- AC-09.7 POS still requires Sales entitlement and resource permissions.
- AC-09.8 Register/branch scope is separately validated.

### US-MODE-10 — Offline continuity

As a mobile user, I want workspace switching not to interrupt offline work.

- AC-10.1 Mode changes do not clear local records/caches/outbox.
- AC-10.2 Mode changes do not change sync scope or authorization.
- AC-10.3 Cached navigation is marked stale offline.
- AC-10.4 Reconnection refreshes permissions and entitlements.
- AC-10.5 Server replay revalidates access.
- AC-10.6 Rejected pending operations remain visible with a useful reason.

### US-MODE-11 — Preferences

As a member, I want Avuny to remember my last workspace.

- AC-11.1 Preference is keyed by member, organization and device/client.
- AC-11.2 Deep link takes precedence.
- AC-11.3 Unavailable saved mode is not restored.
- AC-11.4 Preference never grants permission.
- AC-11.5 No server preference table in V1.

### US-MODE-12 — Arabic, RTL and accessibility

As a user, I want the workspace experience in English and Arabic.

- AC-12.1 All mode/section/destination labels and accessibility strings exist in en/ar.
- AC-12.2 Both clients render correct RTL ordering and logical spacing.
- AC-12.3 Switcher and navigation support keyboard/screen reader.
- AC-12.4 Active states are communicated by more than color.
- AC-12.5 Touch targets and focus order suit platform.

### US-MODE-13 — Dynamic changes

As an administrator, I want mode availability to update when roles or plans change.

- AC-13.1 Role statement changes invalidate permission/navigation state.
- AC-13.2 Member role changes invalidate affected member state.
- AC-13.3 Entitlement snapshot changes refresh navigation.
- AC-13.4 Removed active mode moves to available mode or Overview.
- AC-13.5 Pending offline work is preserved and POS cannot be silently discarded.
- AC-13.6 No logout/login is required for ordinary changes.

## 12. Engineering invariants

1. Mode/destination IDs are stable; never reuse retired IDs.
2. Registry resolution is deterministic and tested.
3. Every destination has a documented product owner and navigation permission.
4. No plan label or entitlement state is hard-coded in client components.
5. No API authorization depends on active mode or client platform input.
6. No duplicate navigation registry remains at migration completion.
7. English/Arabic keys remain equal.
8. Tests cover allow, deny, wildcard, multiple roles, owner and no-member cases.
9. Web/mobile share contracts and backend response.
10. Mobile uses Expo Router and offline-first AGENTS rules; never import web UI into mobile.
11. A destination is supported only after route, states and tests are complete.
12. Update relevant PROGRESS and package TODO files for each slice.
13. Core Settings and Tax remain independent of operational mode grants.
14. Branch/warehouse/register scope is not implemented through mode IDs.

## 13. Definition of done

V1 is complete when the shared registry is the navigation source of truth; web and mobile members can switch between entitled, implemented and authorized workspaces; web has mode-specific sidebar; mobile has header selector, up-to-five primary tabs and adaptive tablet navigation; global Settings/Overview remain separate; access:mode reuses existing RBAC and role editor; custom roles have a tested compatibility backfill; every destination and API is independently gated; deep links, history, RTL and offline continuity pass; POS is released only after transaction preservation and register-scope prerequisites; all implementation and test gates have evidence; no business or sync authorization is weakened.

**Invariant:** Entitlements gate product capability; RBAC gates business actions; mode access gates workspace visibility; preferences only choose where to start.

## 14. Research references

The design adopts separation and navigation patterns, not another product's complete implementation.

1. **SAP Fiori — Spaces and Pages**  
   https://help.sap.com/docs/SAP_S4HANA_CLOUD/4fc8d03390c342da8a60f8ee387bca1a/f78a65b96121447e8b276c6dec94d637.html  
   SAP spaces are assigned by work profile/business role, contain pages grouped into sections, and may hide apps not supported on mobile. This supports role-oriented workspaces and per-platform readiness.

2. **Microsoft Power Apps — Privileges required to view and access apps**  
   https://learn.microsoft.com/en-us/power-apps/maker/model-driven-apps/app-visibility-privileges  
   Use app visibility as a precedent distinct from the privileges needed to access underlying tables/data.

3. **Android — Layouts and navigation patterns**  
   https://developer.android.com/design/ui/mobile/guides/layout-and-content/layout-and-nav-patterns  
   Android recommends three to five primary destinations in compact navigation and adapting navigation to a rail on larger screens.

4. **Apple — Tab bars**  
   https://developer.apple.com/design/human-interface-guidelines/tab-bars  
   Tab bars represent top-level sections, not actions; navigation should preserve section context. Avoid overloading tabs.

5. **OWASP — Authorization Cheat Sheet**  
   https://cheatsheetseries.owasp.org/cheatsheets/Authorization_Cheat_Sheet.html  
   OWASP recommends deny-by-default and making an explicit authorization decision. This supports retaining server checks on every protected request.

---
End of specification.


## Appendix A. Modes and widgets as data (Amendment A, Proposed)

### A.1 Layers
- **Destination catalog (code)**: destination id, module, route, `permissionKeys`, readiness, offline kind. Source of truth for what pages exist.
- **Modes (data)**: `app_mode` (id slug, labels en/ar, description, icon, order, status, layout `standard|pos`, home destination, `is_system`, hidden), `app_mode_section`, `app_mode_destination` (mode, destination id, section, order, primary flag), `app_mode_widget` (mode, widget id, order, size). Scoped by organization.
- **System modes**: inventory, sales, pos, purchasing, accounting, crm, people, plus `erp` (all destinations and widgets). Seeded, editable, hideable, not deletable.
- **Custom modes**: created, edited, deleted by a member with `manage:app-mode`.

### A.2 Rules
1. A mode lists catalog destinations only. Unknown or unreleased destination ids are rejected on save.
2. Mode lists never change authorization. Resolver output is the intersection of (mode list) and (entitlement) and (permission). `access:mode` decides selectable modes.
3. At least one selectable mode must remain; `erp` cannot be hidden.
4. Delete (custom only): in one transaction remove the mode, remove or flag `access:mode` statements naming it, record the id as retired. Selected-mode preferences fall back to `erp`.
5. POS layout stays a code-defined layout. A custom mode cannot use `pos` layout unless it lists only POS destinations (open question for P6).
6. Every edit is audited and invalidates the navigation cache (7.4).
7. Reset to defaults restores seeded system modes and removes no custom mode.

### A.3 API (draft)
`GET/POST /organizations/{orgId}/app-modes`, `GET/PATCH/DELETE /organizations/{orgId}/app-modes/{modeId}`, `PUT .../app-modes/{modeId}/destinations`, `PUT .../app-modes/{modeId}/widgets`, `POST .../app-modes/reset`. `GET /navigation` is unchanged in shape and reads modes through a loader. Catalog endpoints list available destinations and widgets with their permission keys.

### A.4 Admin UI
One settings page: mode list (create, rename, hide, delete custom), per-mode destination picker grouped by module with section assignment, per-mode widget picker with order. Preview "as this mode". en/ar, light/dark, desktop and mobile, screenshots required.

### A.5 Migration
Seed migration creates the eight system modes per organization from the current registry, preserving ids so existing `access:mode` statements stay valid. Backfill adds `access:mode erp` wherever a role has wildcard mode access. Append-only, next free migration number.
