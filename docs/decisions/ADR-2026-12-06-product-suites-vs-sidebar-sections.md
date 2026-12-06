# ADR: Product suites are independent from sidebar sections

| | |
|---|---|
| Status | Accepted |
| Date | 2026-12-06 |
| Owner | Khaled |
| Owner confirmation | WhatsApp, 2026-12-06 11:17 EET, item 5 of the owner's morning answers, `wamid.HBgMMjAxMTI4NjYzNjYzFQIAEhggQUMwQkQxOUUzOEMyRURGN0JDNUZGOUI5OEY0NzI3NjgA`. Confirmed outside the repository; recorded here so the decision does not rest on an unverified comment. |
| Related | [Business Applications ADR](./ADR-2026-12-05-business-applications.md), [Business Applications SPEC](../modules/business-applications/SPEC.md), #836, #733, #689 |

## Context

Avuny has four related but different concepts:

1. **Resource modules** in packages/contracts/src/modules/registry.ts own business resources, actions, permissions, events and the product key.
2. **Product modules (commercial suites)** in packages/contracts/src/modules/product-modules.ts and catalog.ts define subscription/entitlement units, dependencies and the resources they contain.
3. **Application modules** in packages/contracts/src/app-catalog/ are code-owned, seeded, user-visible capabilities. They reference resource modules, canonical routes, permissions, readiness and localized labels. Their product requirements are derived from the referenced resource modules.
4. **Sidebar sections** are configurable, platform-admin-owned presentation groups inside a mode of a versioned Business Application. They contain assignments to seeded application-module keys.

The repository already demonstrates why suites and headings cannot be the same thing: the legacy HR sidebar group contains resources belonging to hr_core, hr_attendance, hr_leave and hr_expenses. Conversely, one Inventory suite can be organized under several user-facing sections such as Catalog, Warehousing and Stock Control.

The newer Business Applications editor (#733) already stores sections and application-module assignments per mode/version. The older PLATFORM-ADMIN-SPEC.md section 6 still describes the fixed registry sidebar and its overrides; that model is transitional and must not become the source of truth for the new application composition.

## Decision

### 1. Keep all four ownership layers separate

| Concept | Owner | Responsibility | Example |
|---|---|---|---|
| Resource module | Developers | Business data, actions, permissions, APIs and domain rules | item, sales_invoice, vendor_bill |
| Product suite | Developers / SaaS entitlement system | Commercial entitlement boundary, dependencies and effective capability | inventory, sales, purchasing, accounting |
| Application module | Developers and code seed | Stable, selectable presentation entry backed by real functionality | general.items, general.sales-invoices |
| Sidebar section | SaaS platform administrators | Versioned heading, label, icon, order and grouping of app modules | Catalog, Operations, Finance |

A sidebar section is not a product suite, does not own business resources and is not an authorization boundary.

### 2. The relationship is many-to-many, not one-to-one

- One sidebar section may contain application modules whose resource modules belong to different product suites.
- One product suite may have its application modules distributed across multiple sidebar sections.
- A section may be renamed, reordered, hidden or reorganized without changing any resource or product ownership.
- An application module may be assigned in more than one mode where intended. Within one mode, the same module is assigned only once and belongs to one section in that mode's version.

Examples:

**One section, several suites:** a SaaS administrator can create a Finance section containing Sales Invoices (Sales), Vendor Bills (Purchasing) and an Accounting destination (Accounting), provided those application-module catalog entries exist and are included in the application version.

**One suite, several sections:** Inventory capabilities can be presented under Catalog (Items, Categories, Units), Warehousing (Warehouses and Locations) and Stock Control (Adjustments, Movements and Transfers).

**Existing HR example:** Employees and departments belong to hr_core, Attendance belongs to hr_attendance, Leave belongs to hr_leave, and Expenses belong to hr_expenses. They may still be presented under one HR section or reorganized into People, Time and Expenses.

These are presentation choices, not entitlement changes.

### 3. Product ownership is derived from code, never from the heading

An application-module catalog entry references one or more resource modules. Product requirements are derived from MODULES[resource].product (for example, by appModuleProducts(entry)).

The platform-admin editor may select a seeded application-module key and place it in a section. It cannot:
- change its resource-module references;
- choose, remove or override its product suites;
- add product, resource, route, permission or feature keys;
- change API authorization or create runnable functionality.

For a composed application module, the code-owned catalog and validator define the full set of resource and product requirements. The administrator cannot weaken those requirements by placing the entry under a different heading.

### 4. Keep navigation composition separate from authorization

A destination is available only when the relevant authorities permit it:

1. Its application module is included in an assigned, published Business Application version.
2. Its code-owned catalog entry is active and ready for the requested platform.
3. The organization's current entitlement snapshot enables its required product suites and features.
4. The member has the required resource/page permission.
5. The member has access to the selected mode through navigation-only access:mode rules.

The selected mode and its sidebar sections only organize navigation. They never grant business permissions, product entitlements, record access, API access, branch/warehouse/register scope or access to sensitive data.

Every business API continues to enforce its own resource permission, scope and owning suite. This is consistent with #689: an item operation is owned by Inventory even when an administrator places the Items link under a section called Products or Finance. A customer is owned by Sales; a vendor is owned by Purchasing. The data-exchange and party service checks remain based on the entity/role, not the section in which a link appears.

### 5. Default labels may resemble suite names, but there is no identity mapping

The initial General Business application may use familiar headings such as Inventory, Sales, Purchasing, HR and Accounting. These are defaults only.

SaaS administrators may create headings such as Catalog, Operations, Finance, People, Front Desk or Management, and may group modules across suites. There must be no invariant requiring:
- one section per suite;
- one suite per section;
- a section key equal to a product-module key; or
- section creation/deletion to enable/disable a product suite.

### 6. Legacy sidebar is compatibility only

The static SIDEBAR_GROUPS, SidebarSpec.group, SIDEBAR_TREE and the old sidebar override mechanism remain available only while existing consumers need the compatibility path.

The versioned Business Application composition (application → mode → section → seeded application-module assignment) is the future authoritative source for tenant navigation after the resolver and clients migrate.

Do not extend the legacy fixed-group model for new Business Application composition. Do not remove the adapter or old consumers until the migration plan and P5/P6/P7 gates in the Business Applications implementation plan authorize it.

## Consequences

- No schema, migration, permission-key or entitlement change is required by this decision; the Business Applications model already stores versioned sections and module assignments.
- P2 (#733) remains responsible for authoring and publishing versioned sections and assignments.
- P5 (#736) remains responsible for resolving those assignments with readiness, entitlements, access:mode and resource permissions.
- P6/P7 and the legacy adapter migration move web/mobile consumers to the resolved configuration.
- The suite-specific API protections completed under #689 remain unchanged.
- The old Platform Admin sidebar override specification must be read as transitional compatibility guidance, not as a competing composition model.

## Required verification

The Business Applications TEST-PLAN must cover these cases:

1. A single section contains seeded modules whose derived product requirements differ (for example Sales Invoices and Vendor Bills).
2. One suite's application modules are distributed across several sections.
3. Moving an application module between sections or renaming a section does not change its catalog key, resource references, derived products, permission keys or canonical route.
4. A destination is independently filtered when its owning suite is disabled, even if another suite represented in the same section is enabled.
5. Direct API requests remain denied by the owning service's permission and suite checks regardless of the navigation arrangement.
6. A section with some unavailable modules returns only the modules the member is entitled and permitted to access; the section itself does not broaden access.

---

End of ADR.
