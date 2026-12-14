
# Business Applications and Edition-Driven Workspaces — Specification

| | |
|---|---|
| Version | 1.0 · 2026-12-05 |
| Status | Proposed — documentation baseline only |
| Owner | Khaled |
| Platforms | SaaS platform admin, tenant web and mobile |
| Depends on | MODULES / PRODUCT_MODULES, SaaS entitlements, RBAC, dashboard, App Modes and Modular Multi-Industry Platform |

## 0. Authority

Read root AGENTS.md, docs/WORK-TRACKING.md, .agents/rules/70-bot-coordination.md, relevant package/app AGENTS.md, this SPEC, IMPLEMENTATION-PLAN, PROGRESS and TEST-PLAN, then the assigned issue.

This specification governs Business Applications, application modules, App Modes, sections, widgets, organization assignments and runtime navigation. The ownership boundary between product suites and sidebar sections is defined by [ADR-2026-12-06-product-suites-vs-sidebar-sections](../../decisions/ADR-2026-12-06-product-suites-vs-sidebar-sections.md) and is mandatory for every phase. It does not replace:
- packages/contracts/src/modules/registry.ts for resource modules, business permissions, events and product ownership.
- packages/contracts/src/modules/product-modules.ts and catalog.ts for commercial product modules, dependencies and entitlements.
- docs/modules/saas-architecture/SPEC.md for plans, subscriptions and organization entitlement snapshots.
- docs/modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md for domain-module boundaries, reusable capabilities, vertical modules and integrations.
- Each business-domain SPEC for its entities, workflows, permissions and lifecycle.
- docs/modules/mobile/SPEC.md and OFFLINE-SYNC-PLAN.md for offline state and sync authorization.

Repository evidence for the statements below comes from [AUDIT-P0.md](./AUDIT-P0.md) (merged in #748, #618), which records what the current catalogs, mode registry, RBAC helpers and navigation resolver actually do.

## 1. Purpose and V1 decision

Avuny is one modular, multi-tenant platform that presents different business applications using shared capabilities.

Examples:
- General Business — the general ERP experience.
- Gym Management — gym-specific operations composed with Sales, Accounting, CRM, HR and other capabilities.
- Dental Clinic Management — clinic-specific operations composed with reusable payments, invoicing, accounting and staff capabilities.
- Future applications such as nursery, restaurant, retail, manufacturing and field services.

A Business Application defines which seeded application modules are available and how they are grouped into App Modes, sidebar sections and dashboard widgets. It is a composition, not a separate codebase.

**V1 ownership:** only SaaS platform administrators create/configure Business Applications, App Modes, sections and assignments. Organization administrators cannot create, delete or customize modes in V1. Tenant-side workspace design is a future feature.

**Governing principle:** developers define what Avuny can do; SaaS administrators compose those capabilities into Business Applications; organization assignment determines which published configuration is available; subscription entitlements and user permissions remain the authority for business functionality and data access.

A Business Application, application module, App Mode, section, widget placement or selected mode never grants an entitlement or business permission. In particular, a section may group modules from different suites and one suite may appear in several sections. Moving a seeded application module between sections changes presentation only; its resource references, derived product requirements, permissions, canonical route and API checks remain unchanged.

## 2. Terminology and existing Avuny layers

| Term | Meaning | Example |
|---|---|---|
| Resource module | Code-owned business resource in MODULES, with actions, permissions and domain ownership | item, sales_invoice, gym_member |
| Product module | Commercial entitlement unit in PRODUCT_MODULES, grouping resources and dependencies | inventory, sales, accounting, gym |
| Application module | Code-seeded user-visible capability assigned to App Modes; references real resources/routes/permissions/entitlements | general.items, gym.members |
| Business Application | Platform-admin-managed application composition | General Business, Gym Management |
| Business Application version | Immutable published snapshot of one app composition | Gym Management v1 |
| App Mode / workspace | Task-oriented workspace inside an app version | Front Desk, Coach, Finance |
| Sidebar section | SaaS-admin-owned, versioned, presentation-only heading grouping application modules inside one mode; it is not a product suite or authorization boundary | Catalog, Operations, Finance |
| Destination | Canonical page/workflow opened by an application module | /gym/members |
| Widget | Code-owned dashboard component with a server data handler and permission requirements | Revenue trend |
| Industry preset | Onboarding recommendation of product modules/settings; not an app or entitlement | Gym preset recommends gym + sales |
| Organization assignment | Org-scoped assignment to a published Business Application version | Acme has General Business and Gym |
| Selected-mode preference | Member/device presentation preference | Last opened Coach mode |

### 2.1 Keep module concepts separate

1. Resource modules remain the domain and RBAC foundation. A Gym member resource is introduced only with a real Gym domain implementation.
2. Product modules remain commercial entitlement units. One product module can group multiple resources and has dependencies enforced by the SaaS resolver.
3. Application modules are presentation-level catalog entries. They reference real resources/routes and are what the platform admin assigns to modes and sections.

An application module may reference multiple resource modules when the page is genuinely a combined workflow. Its permissions and entitlements must be declared by code, not invented in the admin UI.

The platform admin cannot create a resource module, product module, route, permission key, data handler or runnable widget through the UI. Product ownership is derived from each referenced resource module's MODULES[*].product; sidebar section names and assignments never define or override that ownership. The relationship between product suites and sections is many-to-many, not one-to-one (see the ADR above).

## 3. Business Applications and examples

### 3.1 General Business

| App Mode | Sidebar section | Example application modules |
|---|---|---|
| ERP | Business | Items, Customers, Vendors, Employees |
| ERP | Operations | Sales Orders, Purchase Orders, Stock Movements |
| ERP | Finance | Invoices, Bills, Payments, Accounting |
| Inventory | Catalog | Items, Categories, Units |
| Inventory | Stock | Warehouses, Adjustments, Transfers, Movements |
| Sales | Customers | Customers |
| Sales | Documents | Orders, Invoices, Returns |
| Purchasing | Suppliers | Vendors |
| Purchasing | Documents | Purchase Orders, Bills, Receipts |
| Accounting | Finance | Accounts, Journals, Reports |

This is an example composition, not a claim that all destinations are implemented or entitled on every plan. Catalog and resolver determine availability.

### 3.2 Gym Management

| App Mode | Sidebar section | Example application modules |
|---|---|---|
| Front Desk | Members | Members, Memberships |
| Front Desk | Operations | Check-in, Class Schedule |
| Coach | Classes | Classes, Sessions, Bookings |
| Coach | Attendance | Attendance, Member Profile |
| Management | Business | Members, Trainers, Memberships |
| Management | Analytics | Gym Reports |
| Finance | Payments | Customer Payments, Invoices, Receipts |
| Finance | Accounting | Accounting Reports |

Members, Classes, Memberships, Check-in, Attendance and Trainers are future domain capabilities. They cannot be selectable until contracts, schemas, services, APIs, permissions, UI and tests exist. docs/modules/MODULAR-MULTI-INDUSTRY-PLATFORM.md remains the domain authority.

Gym should reuse shared parties/contacts, Sales, Accounting, HR employee masters and Inventory where enabled. It must not create parallel invoices, journals, employee masters or stock ledgers.

### 3.3 Dental Clinic Management

| App Mode | Sidebar section | Example application modules |
|---|---|---|
| Reception | Patients | Patients, Patient Registration |
| Reception | Scheduling | Appointments, Calendar |
| Dentist | Clinical | Patient Records, Treatment Plans, Procedures |
| Dentist | Operations | Appointments, Clinical Documents |
| Management | Administration | Staff, Reports |
| Finance | Payments | Patient Payments, Invoices, Accounting |

Clinical modules require domain specs, sensitive-data classification, least privilege, audit and retention. They are not ordinary CRM contacts and cannot be activated by creating an app entry.

### 3.4 Multiple applications per organization

The Multi-Industry direction permits one organization to combine general and industry capabilities without duplicating shared records.

V1 supports multiple Business Application assignments per organization. Exactly one assignment is primary. Effective modes are the deterministic union of assigned, published app versions. The primary app supplies default/fallback mode.

A module may appear in more than one mode. Duplicate destinations are deduplicated inside a mode, not across intentionally different modes.

## 4. Ownership and configuration boundaries

### 4.1 Developer-owned code and seed definitions

Developers own:
- Resource module keys, permissions, schemas, services and events.
- Product module keys, dependencies and entitlement ownership.
- Application-module catalog keys and mappings to resource modules.
- Canonical route IDs, page permissions, product/feature requirements and web/mobile readiness.
- Widget IDs, handlers, data sources, permissions, entitlements, readiness and size schemas.
- Runtime resolver and validators.

A catalog entry must be backed by real functionality. Planned/absent modules are not selectable in a published app.

### 4.2 SaaS-admin-owned configuration

SaaS platform admin can:
- Create, clone, rename, order, publish, archive and retire Business Applications.
- Select seeded app modules available to an application.
- Create/rename/order/retire App Modes in a draft.
- Configure mode labels, descriptions, icons and supported layout.
- Create/configure sidebar sections, labels, icons and ordering.
- Assign seeded app modules to sections/modes.
- Assign code-owned widgets and configure allowed size/order/layout.
- Set a default/fallback mode.
- Preview/publish immutable versions and preview rollout impact.

The UI selects registered keys. It cannot accept arbitrary routes, permissions, product keys, handlers or widget IDs.

### 4.3 Tenant-owned configuration in V1

Organization admins cannot create/edit Business Applications, modes, sections, module assignments or widget assignments in V1. A future tenant workspace designer is a separate feature with its own permissions, data model, reset and migration rules.

## 5. Code-owned application-module and widget catalog

### 5.1 Application-module catalog

Add a typed, runtime-agnostic catalog in packages/contracts, derived from existing registries where practical. P1 finalizes filenames but there must be one source of truth.

Each entry defines:
- Stable namespaced key.
- English/Arabic labels and description.
- Icon and canonical destination/route identity.
- One or more owning resource-module keys.
- Required page-opening permission keys, validated against the permission catalog and owner resources.
- Product entitlement requirements derived from MODULES[*].product or explicitly declared for multi-product pages.
- Required feature keys.
- Independent web/mobile readiness.
- Release/retirement status and supported layout metadata.

Example keys: general.items, general.sales-orders, gym.members, gym.classes, clinic.appointments. These are presentation identities, not permission or entitlement keys.

Product ownership is derived where possible. A composed app module with multiple owners declares and validates the full requirements.

### 5.2 Widget catalog

Widget definitions remain code-owned:
- Stable widget key.
- Server handler/data source owner.
- Required resource permissions and AND/OR semantics.
- Required product modules/features.
- Platform readiness and supported size/layout schema.
- English/Arabic label and accessible description.

A platform admin can assign widgets and configure placement/size/order. It cannot create a handler, arbitrary query or permission rule. Widget endpoints independently re-check membership, entitlement and every required permission.

### 5.3 Seed-owned catalog snapshots

Application-module and widget definitions are code-owned and synchronized from version-controlled seeds/manifests into database snapshots.

1. Each seed computes a deterministic hash of the complete catalog.
2. Unchanged hash is idempotent.
3. Changed catalog creates a new immutable snapshot generation and updates the current pointer.
4. Each Business Application version references the catalog snapshot used to validate it.
5. Seed never edits or deletes an existing Business Application, its drafts, published versions, modes, sections, assignments or org assignments. One exception, and it is a create only: the seeded default composition (General Business, BA-D3) is written once, when the application is absent, as version 1 pinned to the current catalog snapshot. After that the seed leaves it alone, and a later catalog change becomes a new version rather than a silent edit (BA-D11).
6. A key removed from code remains in historical snapshots, is flagged unavailable/retired for new drafts and flags published references. Never silently delete it or pretend the route still works.
7. Publishing against a newer catalog generation requires validation and, if needed, a new app version.

Catalog is code-owned snapshot data. Admin compositions are separate.

## 6. Business Application data model and versioning

Logical entities; P0–P3 finalize Drizzle schema, relations, indexes and migrations.

| Entity | Owner | Purpose |
|---|---|---|
| Catalog snapshots/entries | Seed | Immutable code-defined catalog generations |
| Business Applications | Platform admin | Stable application identity/lifecycle |
| Business Application versions | Platform admin | Draft/published/retired config, catalog snapshot reference |
| Version module allow-list | Platform admin | Seeded modules available to the application |
| Mode identities | Platform admin | Stable application-owned mode IDs |
| Per-version mode rows | Platform admin | Labels, icons, order and layout |
| Sidebar sections | Platform admin | Heading identity, labels, icons and order |
| Mode module assignments | Platform admin | App module assigned to section/order |
| Mode widget assignments | Platform admin | Widget key, order, size and validated config |
| Organization app assignments | Platform admin | Published version and primary flag |

### 6.1 Stable identities

Application keys and mode IDs are stable and never reused after retirement. Mode identities persist when an app version is cloned. Section IDs are stable where practical; labels may vary per version. Application-module/widget IDs are code-owned and not admin-renamable.

### 6.2 Draft and published versions

- Admin edits draft only.
- Publish validates full configuration and creates immutable version with actor, timestamp, reason and catalog snapshot reference.
- Published versions are never edited; changes clone to a new draft.
- Each version has at least one valid mode and default/fallback mode.
- Every section assignment references a valid app module included in the same app version and catalog snapshot.
- Every widget references active widget catalog entry and valid layout schema.
- Retired/unready/unsupported platform entries cannot newly publish.
- Failed publish writes no partial configuration and stores a validation report.

### 6.3 Publish and rollout

Publishing does not silently change orgs pinned to older versions. Preview shows affected orgs, changed modules/modes/widgets, stale preferences/role grants and fallback. Organization rollout is separate, explicit, audited and reversible. Rollback re-pins prior version; it does not delete data or rerun business seeds. Rolling back an application to an older published version is a separate follow-up: it clones the chosen published version into a new draft and publishes it as the next version number. Published history is never mutated or renumbered.

## 7. Organization assignments

- An organization may have one or more Business Application assignments.
- Exactly one assignment is primary.
- Each assignment references a published version; draft versions are never tenant-visible.
- V1 assignments are managed by SaaS admins and provisioning; tenant admins cannot alter them.
- Existing orgs are mapped to General Business through a dry-run/backfill reviewed before enforcement.
- New orgs receive configured General Business baseline unless provisioning explicitly selects another approved set.
- Selected mode preference is per member + org + device and is not authorization.

Navigation resolves the union of modes from all assigned published versions. When a selected mode becomes unavailable, resolve to primary application's fallback. If the primary fallback is inaccessible to a role, choose the first deterministic mode with at least one authorized destination. If none exists, show an empty/no-workspace state; never grant access to force a fallback.

## 8. Inclusion is not entitlement

Every destination requires all of:
1. Application module included in at least one assigned published app.
2. Current org entitlement snapshot enables all required product modules/features.
3. Destination implemented and ready for requested platform.
4. Member has required mode visibility and resource permission.

Application inclusion does not enable subscriptions, activate a product module, grant permissions or bypass service checks. Plan names are never hardcoded in clients; use the resolved entitlement snapshot.

## 9. Dynamic mode RBAC

### 9.1 Four separate authorities

| Layer | Authority |
|---|---|
| Application inclusion | Published app composition |
| Product entitlement | SaaS snapshot |
| Mode visibility | Virtual access:mode RBAC |
| Destination/business action | Resource/action permission, service entitlement and scope |

Mode is navigation-only. Never use it to authorize APIs, records, sync, tenant scope, branch, warehouse, register, payments or sensitive business data.

### 9.2 Dynamic IDs

Current MODE_IDS, ModeIdSchema and role helpers assume one fixed global APP_MODES list. These are intermediate and must be adapted.

Concrete access:mode resourceId is checked against modes active in the target org's assigned published versions. Contracts may validate identifier syntax; server validates org-aware existence/assignment. Retired, removed and unassigned IDs cannot be newly granted. Historical statements remain recognizable and must not match another ID.

### 9.3 Global system roles

System roles are global today (roles.org_id IS NULL). Never mutate shared system role rows with org-specific mode IDs.

- Owner retains implicit full access.
- Administrator wildcard covers navigation-only modes.
- Team manager's Core-focused permissions remain unchanged.
- Viewer may receive a navigation-only all-mode policy, but every destination/widget remains filtered by existing Viewer resource read/list rights. This is proposed and must be verified in P4; it never grants writes or sensitive reads.
- Custom org roles may receive explicit mode grants for IDs available to that org.

### 9.4 Role editor

Mode Access rows come from current org's assigned published modes, not APP_MODES. Preserve Inherit/Allow/Deny, deny-wins, wildcard, multi-role and escalation semantics. Warn if role has mode access but no destination permission or destination permissions but no corresponding mode. Preserve wildcard/deny/scoped statements the current picker cannot edit.

## 10. Per-mode dashboard

There is one dashboard framework. Selected mode chooses its widget set.

- Widget definitions/handlers remain code-owned.
- Widget assignment/order/size/layout is stored in the published Business Application version.
- Same widget may appear in multiple modes; empty mode has intentional empty state.
- Layout returns only widgets assigned to the mode and available under readiness, entitlement, feature state and member permissions.
- Each endpoint independently checks membership, entitlements/features and required permissions.
- Composite widgets require every sensitive input permission or return a clearly defined authorized subset. Never leak totals from unreadable data.
- Cache/invalidation includes org, app versions, catalog snapshot, mode, widget, permission set and entitlement version. Personalized responses private/no-store by default.

## 11. API boundaries

Exact operation IDs/contracts are finalized contracts-first.

Platform API: list/create/clone/archive apps; create/update/validate/publish/retire versions; edit module allow-lists, modes, sections, assignments and widget placements; preview rollouts; assign published versions to orgs and set primary; view stale catalog references. Every mutation needs PLATFORM_MODULES permission, anti-escalation, transaction safety and append-only audit.

Tenant API: return assigned apps/versions, effective modes/sections/authorized destinations, global destinations, default/fallback, catalog/app/entitlement versions, per-mode widget layout and org-aware mode options for role editor. Organization ID comes from authenticated context. Client-supplied IDs are preferences, never authority.

Business routes remain canonical and mode-independent. Keep legacy MODULES.sidebar/SIDEBAR_TREE behind an adapter until web/mobile/platform/search/seed consumers migrate.

## 12. Experience

Platform admin adds Business Applications screens: app list/details, draft module picker, mode editor, sidebar section/module editor, widget editor, desktop/mobile preview, publish/version history, rollout preview and org assignment view. Explain why catalog modules are unavailable.

Tenant web/mobile display effective mode selector/navigation from tenant API. No mode designer in V1. All text supports en/ar, RTL, logical CSS, keyboard navigation and accessible labels.

## 13. Migration and rollback

1. Keep fixed APP_MODES live while new catalog and platform configuration are built.
2. Create seeded catalog and validate against existing destinations/routes.
3. Create reviewed General Business published version.
4. Add industry apps only for real implementations.
5. Dry-run existing-org General Business assignment and inspect all references.
6. Migrate dynamic mode IDs/access:mode with read-only preflight; do not broaden grants; system roles stay global.
7. Deploy assignment and resolver in compatibility mode.
8. Roll web then mobile independently.
9. Keep POS deferred until its own gates pass.
10. Remove fixed APP_MODES/sidebar sources only after every consumer migrates.

Rollback restores legacy navigation while preserving app assignments, versions, mode identities, roles, preferences, offline data and outbox. Retiring an app/mode never deletes business data.

## 14. Audit controls

Audit app create/update/clone/publish/retire/rollout, org assignment and rollback with actor/reason/before/after. Record seed generation/hash and retired key notices. Platform auth remains separate from tenant auth. Platform admin cannot create business permissions or alter enforcement. Reject executable code, arbitrary SQL, untrusted routes and unvalidated handler names in config.

## 15. V1 acceptance criteria

1. General Business is represented using real seeded application modules.
2. Gym/Dental can be represented as app configuration, but unimplemented modules remain unavailable.
3. One module can appear in multiple modes without duplicated implementation.
4. An org can have multiple apps, one primary.
5. Published versions immutable; orgs pin versions.
6. Seed updates code-owned catalog but never app configuration.
7. Retired catalog keys remain historical and cannot be newly published.
8. App inclusion grants neither entitlement nor permission.
9. Dynamic mode validation checks target org assignment.
10. Global system roles remain global.
11. Every destination/widget endpoint independently enforces requirements.
12. Web/mobile readiness independent.
13. Stale preferences safely fall back without data loss or permission broadening.
14. Canonical routes/history/offline state survive migration.
15. RBAC, entitlement, tenant isolation, dashboard, RTL, accessibility and rollback tests pass.

## 16. Deferred

Tenant mode designer; custom tenant modes; public plugin marketplace; arbitrary runtime-loaded code; unimplemented industry modules; per-tenant databases; mode as authorization boundary.

## 17. Owner decisions

All eight questions this specification raised are settled by the owner on 2026-12-05. The canonical table, with the wording and the status of each, is [the ADR](../../decisions/ADR-2026-12-05-business-applications.md) (BA-D1 to BA-D11). Open implementation items that came out of those decisions, including the P4 viewer discovery check, are tracked in [DECISIONS-OPEN.md](./DECISIONS-OPEN.md).

End of specification.
