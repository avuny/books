# Avuny Modular Multi-Industry Platform

**Specification:** v0.2  
**Date:** 29 Nov 2026  
**Status:** Proposed  
**Audience:** Engineers, architects, product owners, and coding agents  
**Implementation approach:** Incremental delivery in the existing Avuny monorepo

---

> **Business Applications relationship (2026-12-05):** This document remains the domain/module-boundary authority for reusable business and industry capabilities. [Business Applications SPEC](./business-applications/SPEC.md) adds the platform-managed application-composition/navigation layer: code-seeded application-module entries, Business Applications, published App Modes, sections and widget assignments. These concepts are not interchangeable. Industry presets remain onboarding recommendations for product modules/settings; they are not Business Applications, entitlements or permissions. An organization may be assigned multiple Business Applications (one primary), consistent with the multi-industry direction. Gym/Dental apps cannot make planned or unimplemented modules available.

## 1. Overview

### 1.1 Purpose

Build one modular, multi-tenant business management platform that can serve organizations across multiple industries. Each organization can enable and configure the product modules it needs, in any supported combination.

The platform combines:

- **Core platform capabilities** used by every organization, such as identity, tenancy, organization membership, permissions, contacts, audit history, and notifications.
- **General business modules** used across industries, such as inventory, sales, purchasing, accounting, manufacturing, CRM, and HR.
- **Industry-specific modules** that add specialized workflows and records for verticals such as gyms, nurseries, retail, restaurants, clinics, and construction businesses.

An organization is not permanently locked to one industry. A business that operates a retail shop and a service center can enable both relevant industry solutions and share the same organization, users, contacts, products, inventory, and accounting foundation.

### 1.2 Product outcome

A single organization should be able to start with a small configuration and grow without migrating to another application. Examples:

- A service agency can use CRM, sales, and accounting without enabling inventory.
- A retailer can use inventory, purchasing, POS/sales, and accounting.
- A gym can manage members, memberships, attendance, classes, and trainers, then connect billing to sales and staff to HR.
- A nursery can manage children, guardians, groups, attendance, pickup authorization, and tuition, with optional HR and accounting integrations.
- A manufacturer can combine inventory, purchasing, manufacturing, sales, and accounting.
- A multi-activity organization can enable more than one industry module without duplicating shared records.

### 1.3 Architectural decision

Use a **modular monolith** in the existing application, not separate integrated applications or microservices.

Reasons:

1. Modules share master data and business workflows.
2. Sales, inventory, purchasing, and accounting require reliable transactional coordination.
3. One authentication, authorization, billing, deployment, observability, and release pipeline is simpler to operate.
4. Module boundaries can be enforced in code before there is a demonstrated need to extract services.
5. Industry modules should extend shared business capabilities rather than rebuild them.

The modular monolith is a boundary and dependency model, not permission to let modules read each other's tables or import arbitrary internals.

### 1.4 Scope

This specification defines:

- Product-module tiers and the product catalog.
- The distinction between resource modules, product modules, and industry presets.
- Manifests, registries, dependency rules, and module-boundary validation.
- Organization entitlements, activation, suspension, and lifecycle operations.
- API, service, job, event, web, and mobile enforcement.
- Cross-module communication and the transactional outbox.
- Organization onboarding, presets, module settings, and packaging.
- Security, tenant isolation, testing, CI guardrails, and phased delivery.
- Ten target industry families, while keeping the first implementation scope small.

### 1.5 Out of scope

Unless approved in a later domain specification, this document does not define:

- The detailed domain behavior of Inventory, Sales, Accounting, Gym, Nursery, or any other individual module.
- Payment-provider implementation or Avuny's complete subscription/billing domain.
- Runtime-loaded third-party plugins or a public marketplace.
- Microservice extraction.
- Per-tenant database schemas or per-tenant migrations.
- Automatic deletion of business data when a module is disabled.
- Full historical event replay for every newly enabled integration.

### 1.6 Non-negotiable principles

1. **Core remains small.** Core contains capabilities required by the platform and shared identity/master-data primitives, not industry workflows.
2. **Dependencies are one-way.** Industry modules may depend on business and core modules. Business modules may depend on core and explicitly declared business dependencies. Core depends on nothing.
3. **No industry-to-industry dependency.** Shared behavior belongs in a business module or a shared contract, not in another vertical module.
4. **Modules own their data.** A module reads and writes its own tables and exposes supported behavior through public service interfaces and domain events.
5. **Global schema, tenant-level enablement.** Migrations apply globally; activation is organization data.
6. **The server is authoritative.** Hiding a menu item is not authorization.
7. **One registry drives product metadata.** Resource permissions, audit actions, sidebar entries, route ownership, and module membership must not be maintained in unrelated lists.
8. **Verticals compose shared capabilities.** An industry module does not implement its own general ledger, stock ledger, invoicing engine, HR system, or CRM.
9. **Disable never means delete.** Disabling a module preserves its data.
10. **Extensibility must not create speculative complexity.** Future verticals are represented as planned catalog candidates, not as empty implemented modules.

---

## 2. Terminology and domain model

| Term | Definition |
|---|---|
| **Resource module** | A code-level domain module, such as `item`, `warehouse`, `invoice`, or `gym-member`, with its own routes, permissions, activity-log actions, schemas, and feature folder. |
| **Product module** | A selectable, organization-level capability that groups one or more resource modules under one stable ID. Example: `inventory` groups item, unit, warehouse, location, batch, adjustment, and stock-movement resources. |
| **Module tier / kind** | `core`, `business`, or `industry`. |
| **Industry vertical** | A business category such as retail, hospitality, or fitness. A vertical may be served by a product module, a preset, or a combination of both. |
| **Industry module** | A product module that implements specialized workflows for a vertical, such as `gym` or `nursery`. |
| **Industry preset / pack** | A recommended configuration of available product modules and default settings for a business type. A preset is not itself an entitlement or a permission boundary. |
| **Entitlement** | An organization's commercial right to use a product module or a quantitative limit, calculated from its plan and overrides. |
| **Activation** | The organization's operational state for a product module: enabled, disabled, or suspended. |
| **Integration** | A declared interaction between two independently enabled modules, usually implemented through a domain event. |
| **Module lifecycle hook** | A server-side, idempotent callback used for module activation or deactivation tasks that must run within the platform lifecycle. |
| **Platform billing** | Avuny charging an organization for platform access, plans, subscriptions, and related invoices. |
| **Tenant invoicing** | An organization creating invoices for its own customers through the Sales module. It is separate from platform billing. |

**Important distinction:** Choosing “Retail” during onboarding does not permanently classify or restrict the tenant. It applies a suggested preset and may save the organization's selected business categories for reporting and future recommendations. The enabled product modules remain the actual operational capability set.

---

## 3. Product architecture and tiers

### 3.1 Tiers

| Tier | Responsibility | May depend on |
|---|---|---|
| `core` | Platform identity, tenancy, organization membership, authorization primitives, shared contacts, audit log, files, and notifications. | Nothing |
| `business` | Reusable business capabilities shared across multiple industries. | `core` and explicitly declared `business` dependencies |
| `industry` | Specialized workflows and records for a particular business vertical. | `core` and `business`; never another industry module |

The tier is an architectural boundary. It does not indicate pricing, plan level, implementation priority, or whether a module is mandatory for every customer.

### 3.2 Core platform

Core is always available and cannot be disabled. It should contain only capabilities that are genuinely shared across the platform:

- Organizations, tenant context, organization settings, and branches/locations where these are globally meaningful.
- Users, organization memberships, roles, and permission primitives.
- Entitlement resolution and module activation infrastructure.
- Shared contacts/parties, including the common identity used by customers, suppliers, guardians, members, and other people or organizations.
- Activity log / audit metadata.
- Shared files and attachments infrastructure.
- Notifications and communication infrastructure.
- Shared portal identity and own-record access primitives.

Core should not own industry-specific profile fields. Vertical-specific attributes belong in module-owned profile tables linked to shared core records.

### 3.3 Initial general business catalog

The following is the recommended catalog. `Available in MVP` identifies what the implementation phases in this specification intend to deliver, not a claim that every domain feature already exists in production.

| Product module | Tier | Hard dependencies | Optional integrations | Main responsibility |
|---|---|---|---|---|
| `inventory` | business | `core` | `sales`, `purchasing`, `accounting`, `manufacturing` | Items, units, categories, warehouses, locations, batches, stock ledger, adjustments, and stock valuation inputs. |
| `sales` | business | `core` | `inventory`, `accounting`, `crm`, `purchasing` | Quotes, sales orders, invoices, receipts, customer billing, recurring invoices, and sales channels including POS workflows. |
| `purchasing` | business | `core` | `inventory`, `accounting` | Suppliers, purchase orders, receiving, purchase returns, and vendor bills. |
| `accounting` | business | `core` | `sales`, `purchasing`, `inventory`, `manufacturing`, `hr_payroll`, `hr_expenses`, `hr_onboarding` | Chart of accounts, journals, ledgers, fiscal periods, reconciliation, and financial reports. |
| `manufacturing` | business | `core`, `inventory` | `purchasing`, `sales`, `accounting` | Bills of materials, work orders, production operations, material consumption, finished goods, and production costing. |
| `crm` | business | `core` | `sales` | Leads, opportunities, pipelines, interactions, and follow-up activities. |
| `hr_core` | business | `core` | - | Employees, departments, positions, branches and grades; shared HR Core. |
| `hr_attendance` | business | `hr_core` | - | Attendance, shifts and holidays. |
| `hr_leave` | business | `hr_core`, `hr_attendance` | - | Leave requests, leave types, leave policies and leave ledger. |
| `hr_payroll` | business | `hr_core`, `hr_attendance`, `hr_leave` | `accounting` | Payroll runs, payslips, salary structures, compensation and rule sets. Goes last. |
| `hr_expenses` | business | `hr_core` | `hr_payroll`, `accounting` | Expense claims, advances and loans; reimburse and recover through payroll. |
| `hr_recruitment` | business | `hr_core` | - | Job openings, applicants, applications, interviews and offers. |
| `hr_onboarding` | business | `hr_core` | `hr_payroll`, `hr_leave`, `hr_expenses`, `accounting` | Onboarding and exit checklists and final settlement. |
| `hr_performance` | business | `hr_core` | - | Goals, review cycles and reviews. |
| `hr_training` | business | `hr_core` | - | Courses, training sessions, enrolments and certifications. |
| `hr_self_service` | business | `hr_core` | - | Self-service (My HR) for employees. |
| `hr_reports` | business | `hr_core` | - | HR reports. |
| `hr_extras` | business | `hr_core` | - | HR assets, letters and disciplinary records. |

> **HR availability (D-HR-25):** `hr_core` is live on dev (PR #481 merged 2026-12-01). The other 11 HR product modules are registered in `product-modules.ts` as `plannedModules` and are not yet implemented; they must not be selectable for activation until the PR that adds their registry modules lands. `hr_payroll` goes last - it depends on the Tax module, which has no owner yet (D-15), and statutory rates, tax brackets, social insurance rules, leave entitlements and end-of-service rules stay DRAFT until an accountant verifies and Khaled approves (D-18).

**Catalog notes**

- Sales must support service-only organizations. It cannot require Inventory.
- Sales may reference an inventory item only through a declared integration and a stable source reference. The sales module must still support ad-hoc service and non-stock lines without Inventory.
- POS is initially a channel/workflow within Sales, not automatically a separate product module. Split it into its own product module only if its permissions, lifecycle, data ownership, licensing, and release cadence justify the additional boundary.
- Manufacturing is a reusable business capability. Industry-specific manufacturing presets can be layered on it without duplicating its BOM, work-order, or stock-consumption logic.
- Payroll is not assumed to be part of the first HR delivery. Do not expose payroll integrations until the payroll domain and its event contracts exist.

### 3.4 Future reusable business capabilities

Potential future business modules include `projects`, `assets`, `maintenance`, `service-management`, `subscriptions`, `appointments`, and `document-workflows`. They are candidates, not part of the initial implemented catalog. Add a module only when it has a clear owner, data boundary, permission model, lifecycle, and customer value.

---

## 4. Target industry catalog: ten verticals

The platform should focus on ten high-value industry families rather than trying to create a separate module for every small niche. Each family can later contain subtypes and configurable workflows.

| # | Industry family | Example niches | Specialized capabilities that may justify an industry module | Shared modules commonly reused |
|---:|---|---|---|---|
| 1 | **Retail & Wholesale** | General retail, supermarkets, fashion, electronics, pharmacies, wholesale distributors, multi-branch stores | Store operations, POS extensions, price lists, promotions, barcode workflows, returns, cashier shifts, branch transfers, and retail-specific reports | Inventory, sales, purchasing, accounting, CRM |
| 2 | **Food & Hospitality** | Restaurants, cafés, quick-service, cloud kitchens, bakeries, catering, hotels and guest houses | Menus, modifiers, tables, kitchen tickets, recipes, meal production, reservations, room/booking operations, and service charges | Sales/POS, inventory, purchasing, accounting, HR |
| 3 | **Healthcare & Clinics** | Medical clinics, dental clinics, physiotherapy, diagnostic centers, veterinary clinics | Patient/client records, appointments, encounters, treatment plans, clinical documents, service catalog, and controlled access to sensitive records | Sales, accounting, CRM, HR; inventory where medical stock is needed |
| 4 | **Education & Training** | Schools, tutoring centers, language institutes, training centers, academies, online education providers | Learners, courses, cohorts, enrollment, schedules, assessments, attendance, certificates, and tuition workflows | Sales, accounting, CRM, HR |
| 5 | **Nursery & Childcare** | Nurseries, daycare centers, preschool childcare, after-school childcare | Children, guardians, classrooms, groups, enrollment, attendance, authorized pickup, daily reports, fee schedules, and child-safety records | Sales, accounting, HR, contacts/portal |
| 6 | **Fitness & Sports** | Gyms, personal training studios, yoga/Pilates, sports clubs, martial arts academies | Members, plans, memberships, renewals, freezes, check-ins, classes, bookings, trainers, session packs, and facility usage | Sales, CRM, HR, accounting, inventory where a shop exists |
| 7 | **Construction & Property** | Contractors, subcontractors, engineering firms, property managers, real estate agencies, developers | Projects, sites, contracts, progress claims, budgets, subcontractors, work orders, property units, leases, and maintenance requests | Projects (future), purchasing, inventory, accounting, HR, CRM, assets (future) |
| 8 | **Manufacturing & Production** | Food production, textiles, garments, furniture, packaging, printing, metal workshops, assembly | Industry-specific production routing, quality checks, scrap, traceability, production planning, and compliance extensions | Manufacturing, inventory, purchasing, sales, accounting, HR |
| 9 | **Automotive & Vehicle Services** | Repair workshops, spare-parts stores, dealerships, inspection centers, car rental and fleet service | Vehicle records, service jobs, inspections, estimates, labor operations, parts consumption, service history, rentals, and fleet workflows | Inventory, sales, purchasing, accounting, HR, CRM |
| 10 | **Professional & Field Services** | IT/software agencies, marketing agencies, consultants, legal/accounting offices, cleaning, maintenance, security and creative studios | Client engagements, service delivery, work orders, timesheets, appointments, service contracts, resource scheduling, and recurring retainers | CRM, sales, accounting, HR; projects/service-management when available |

### 4.1 How to represent the industry catalog

Do not immediately add all ten verticals to `ProductModuleId`. Only modules that have a real implementation, manifest, resource ownership, permissions, route groups, tests, and lifecycle behavior belong in the active product-module registry.

Use two concepts:

1. **Industry preset definitions:** serializable metadata describing the vertical, recommended modules, default settings, and readiness (`available` or `planned`). These can exist before the full vertical module is implemented.
2. **Industry product modules:** implemented capabilities such as `gym` and `nursery`, registered only when their actual domain implementation is delivered.

A planned vertical may be displayed in internal roadmap/catalog experiences, but it must not be selectable for activation until its required product modules are implemented and available. Presets may reference only product modules known to the active catalog, unless the preset itself is explicitly marked planned.

### 4.2 Industry module design rules

- Reuse shared contacts instead of creating duplicate people or organizations.
- Use module-owned profile tables for industry-specific attributes.
- Use Sales for invoices and receipts; do not build a second invoicing engine.
- Use Inventory for stock quantities, batches, and movements; do not create parallel stock tables in a vertical module.
- Use Accounting for journals and financial statements; industry modules may provide source documents and accounting mappings, not a second ledger.
- Use HR for employee records when enabled; a vertical may keep a staff assignment or trainer profile but must not duplicate the employee master.
- Industry modules may operate with optional integrations disabled, but the corresponding workflows must be clearly unavailable or limited. They must not silently write to another module's tables.

---

## 5. Module manifests and registries

### 5.1 Location and ownership

- Serializable product-module IDs, kinds, manifests, industry presets, permission constants, event names, schemas, and locale keys live in `@avuny/contracts`.
- Runtime lifecycle hooks, public service adapters, event handlers, activation checks, and dependency resolution live in the server package.
- Database tables and relations live in `@avuny/db`.
- Web feature folders remain organized by resource/domain module. Product grouping is declared in the manifest, not by moving all feature folders under a product-module directory.

The contracts package must not import database or server implementation code.

### 5.2 Type model

The following is illustrative and should be adapted to existing repository types rather than copied blindly:

```ts
export const PRODUCT_MODULE_IDS = [
  "core",
  "inventory",
  "sales",
  "purchasing",
  "accounting",
  "manufacturing",
  "crm",
  "hr_core",
  "hr_attendance",
  "hr_leave",
  "hr_payroll",
  "hr_expenses",
  "hr_recruitment",
  "hr_onboarding",
  "hr_performance",
  "hr_training",
  "hr_self_service",
  "hr_reports",
  "hr_extras",
  "gym",
  "nursery",
] as const;

export type ProductModuleId = (typeof PRODUCT_MODULE_IDS)[number];
export type ModuleKind = "core" | "business" | "industry";
export type ModuleAvailability = "available" | "planned";
export type SensitiveDataClass = "pii" | "child" | "health" | "financial";

export interface ProductModuleManifest {
  readonly id: ProductModuleId;
  readonly kind: ModuleKind;
  readonly version: number;
  readonly availability: "available";
  readonly labelKey: string;
  readonly descriptionKey: string;
  readonly featureKey: `module.${ProductModuleId}`;
  readonly dependsOn: readonly ProductModuleId[];
  readonly integratesWith: readonly ProductModuleId[];
  readonly resources: readonly ResourceModuleId[];
  readonly emits: readonly DomainEventType[];
  readonly subscribes: readonly DomainEventType[];
  readonly sensitiveData?: readonly SensitiveDataClass[];
}

export interface IndustryPresetDefinition {
  readonly id: string;
  readonly labelKey: string;
  readonly descriptionKey: string;
  readonly readiness: "available" | "planned";
  readonly recommendedModules: readonly ProductModuleId[];
  readonly defaultSettings?: Readonly<Record<string, unknown>>;
}
```

The actual active `ProductModuleManifest` list must include only implemented modules. If a module is planned, it belongs in the industry preset/roadmap catalog, not in the active ID union or activation API.

### 5.3 Runtime separation

Do not put executable callbacks in `@avuny/contracts`. Define runtime hooks in the server package:

```ts
export interface ModuleRuntime {
  readonly id: ProductModuleId;
  onEnable?(ctx: ModuleLifecycleContext): Promise<Result<void, ModuleError>>;
  onDisable?(ctx: ModuleLifecycleContext): Promise<Result<void, ModuleError>>;
  readonly eventHandlers: readonly EventHandlerRegistration[];
}
```

Lifecycle hooks must be idempotent. Database-only seeds may run inside the activation transaction. External side effects must be represented as outbox events and executed after commit.

### 5.4 Resource registry integration

The existing `MODULES` registry remains the single source of truth for resource-level actions and metadata.

Every resource entry must declare a required `productModule: ProductModuleId`. Core resources map to `core`. The registry must expose a filtered catalog function such as:

```ts
getCatalog(activeProductModules)
```

The returned catalog includes, as applicable:

- Resource metadata and permission actions.
- Activity-log actions.
- Sidebar navigation nodes.
- Route/resource ownership metadata.
- Localized labels and descriptions.

The catalog always includes core and includes only active product modules. Do not independently hardcode module-specific sidebar, permission-editor, or route-guard lists.

### 5.5 Validation task

Add a `validate:modules` task and run it in CI. It must fail when:

- Product-module or resource-module IDs are duplicated.
- A resource has no product-module owner.
- A resource references an unknown product module.
- A dependency or integration references an unknown module.
- The dependency graph contains a cycle.
- A dependency violates tier direction.
- A module depends on another industry module.
- A module declares an event it does not own or subscribes to an unknown event.
- An event lacks a schema/version declaration.
- Required English or Arabic locale keys are missing.
- A route group is not assigned to a product module or is not protected by its module gate.
- A preset references an unavailable module without being marked planned.

---

## 6. Dependency and integration model

### 6.1 Hard dependencies

A hard dependency is required for the dependent module to operate at all. A module cannot be enabled unless every hard dependency is entitled and active.

Examples:

- `manufacturing` requires `inventory` because work orders consume and produce stock.
- `gym` may require `sales` if the first implementation treats membership billing as essential to the module's promised scope. If Gym is intended to operate as a membership/attendance-only system without invoicing, make Sales optional instead and clearly gate billing features.
- `nursery` may require `sales` if tuition invoicing is essential. Otherwise it can require only core and expose tuition billing when Sales is active.

**Product decision required before implementation:** Confirm whether Gym and Nursery require Sales or whether Sales is optional. Do not let this remain an implicit assumption in route or UI code. The recommended architecture is to keep Sales optional unless the vertical module's minimum usable scope genuinely depends on invoicing.

### 6.2 Optional integrations

An optional integration does not prevent either module from being enabled. It becomes operational only when both modules are active and the integration is declared by the relevant manifests.

Examples:

- `sales` ↔ `inventory`: issue or reserve stock for tracked sales lines.
- `inventory` → `accounting`: post inventory valuation changes.
- `purchasing` → `inventory`: create stock movements from posted receipts.
- `gym` → `sales`: create membership invoices or recurring billing records.
- `nursery` → `sales`: create tuition invoices and receipts.
- `gym` / `nursery` → `hr_core`: associate staff members with employees.

Optional integrations must degrade safely. If the target module is disabled, the source workflow must either remain valid without the integration or show a clear validation error before an action that requires it.

### 6.3 Graph rules

1. Core has no dependencies.
2. Business modules may depend only on core or explicitly declared business modules.
3. Industry modules may depend only on core or business modules.
4. Industry-to-industry dependencies are prohibited.
5. All hard dependencies form a directed acyclic graph.
6. Optional integrations are not hard dependencies and must not be used to create hidden activation requirements.
7. Dependency closure is calculated server-side; the client cannot submit its own trusted dependency list.

### 6.4 Direct calls versus events

- Direct synchronous calls are allowed only to a module declared as a hard dependency and only through its public service interface.
- Optional integrations should use domain events or a narrow, activation-aware integration service that does not make the source module depend on the target being enabled.
- Do not import another module's repository, schema internals, service implementation, or database tables.
- Sideways and upward reactions should use events. A shared workflow that requires synchronous cross-module writes should be redesigned around an explicit application service and transaction boundary rather than bypassing module ownership.

---

## 7. Data model

Columns below are indicative. Follow the existing domain-folder schema layout, Drizzle conventions, and one relations file per domain. Reuse existing tables where possible; do not create duplicates just to match this document.

| Table | Status | Purpose and key fields |
|---|---|---|
| `organizations` | existing | Add `modules_version` integer, incremented whenever effective entitlement or activation state changes. |
| `features` | existing | Feature definitions, including `module.<id>` flags and quantitative limits. |
| `plan_features` | existing | Features and values included in each plan. |
| `org_feature_overrides` | existing | Organization-level grant/revoke/limit; include `expires_at` for trials and time-bound overrides. |
| `organization_modules` | new | `organization_id`, `module_id`, `status`, `suspended_reason`, `suspended_from_status`, `enabled_at`, `enabled_by`, `disabled_at`, `module_version`, timestamps. Unique `(organization_id, module_id)`. |
| `organization_module_settings` | optional/new | Organization-specific module configuration, keyed by `(organization_id, module_id)`, validated by the module's settings schema and versioned. |
| `domain_event_outbox` | new | `id`, `organization_id`, `type`, `version`, `payload`, `occurred_at`, `actor_id`, `status`, `attempts`, `next_attempt_at`, `last_error`, timestamps. |
| `domain_event_deliveries` | new | `event_id`, `handler_id`, `status`, `attempts`, `processed_at`, `last_error`, lease fields. Unique `(event_id, handler_id)`. |

### 7.1 Tenant and schema rules

1. The schema is global. Every migration is applied to the shared database schema for all tenants. Do not run per-organization or per-module migrations.
2. Every tenant-owned table has a non-null `organization_id`, indexed and included first in tenant-scoped indexes.
3. Use organization-scoped composite unique keys and foreign keys where appropriate so a record in one organization cannot reference another organization's record.
4. Global reference tables, such as seeded units, may be exempt only when they are truly tenant-independent.
5. Industry table names use a stable module prefix, such as `gym_` and `nursery_`. Business modules retain existing domain table names.
6. Modules must not add vertical-specific columns to shared contacts, users, items, or other shared master tables. Use module-owned profile or relation tables.
7. A module may use a foreign key to a table owned by a declared hard dependency when the relationship is part of its domain and does not introduce a cycle. Optional integrations use soft references and public interfaces/events.
8. Cross-module source references must identify the source module and source type as well as the source ID. Do not assume a UUID alone identifies the source domain.
9. Do not delete data as a side effect of disablement, suspension, plan downgrade, or removal of an industry preset.
10. JSON/JSONB is appropriate for validated module settings or event payloads where flexibility is needed. It must not be used as a shortcut for core transactional entities or relationships that require typed columns, constraints, and indexes.

### 7.2 Module settings

Module settings are organization-scoped configuration, not a place to hide business data.

- Each module owns its settings schema and validation.
- Settings are read and written through the module's public settings service/API.
- Persist a `settings_version` or schema version so future code can migrate validated settings safely.
- Defaults must be available in code and must not require a settings row to exist.
- Secrets must not be stored in ordinary JSON settings; use the platform's secret-management mechanism.
- Settings changes are audited when they materially change business behavior.

### 7.3 Data ownership and referential integrity

The owning module controls creation, updates, deletion, and invariants for its data. Another module may store a source reference but cannot mutate the owner's record directly. When a reference must remain referentially valid, use a foreign key only where the dependency graph permits it; otherwise resolve it through the owner's public interface.

---

## 8. Entitlements, activation, and lifecycle

### 8.1 Keep entitlement separate from activation

A module is **entitled** when the organization's plan or an active override grants `module.<id>`. A module is **active** only when:

1. It is entitled.
2. Its organization activation state is `enabled`.
3. Every hard dependency is also entitled and active.
4. The module is available in the deployed product catalog.

Core is always entitled and active.

An entitlement does not automatically mean the tenant has activated the module. This allows an organization to have access to a module but enable it only when needed.

### 8.2 Override precedence

Define and test one deterministic precedence rule:

1. An explicit organization-level revoke denies the feature.
2. An explicit, unexpired organization-level grant enables the feature unless revoked.
3. Otherwise, the plan feature value applies.
4. Expired overrides have no effect.

If the existing entitlement service already has a different precedence model, document and preserve it consistently rather than introducing a second resolver for modules.

### 8.3 Activation states

| State | Meaning | API behavior |
|---|---|---|
| `enabled` | The organization has activated the module and meets entitlement/dependency requirements. | Normal reads and writes, subject to permissions. |
| `disabled` | An organization administrator intentionally turned the module off. Data is retained. | Module routes and UI are unavailable; requests are rejected. |
| `suspended` | A previously enabled module cannot currently be used because entitlement lapsed or a dependency became unavailable. | Read-only access may be allowed for recovery/export; all writes and jobs are blocked. |

Suspension is not the same as an administrator disabling a module. Preserve the previous activation intent with `suspended_from_status` or equivalent state so restoring an entitlement does not accidentally re-enable a module the administrator had disabled.

### 8.4 Enable flow

Enabling a module must be an authorized, server-side operation and must be safe under retries and concurrent requests.

1. Authenticate the actor and resolve the organization.
2. Lock or otherwise serialize module-state changes for that organization.
3. Resolve entitlement using the canonical entitlement service.
4. Validate the module is implemented and available.
5. Calculate hard-dependency closure on the server.
6. Require entitlement for the requested module and every dependency to be enabled in the closure.
7. Validate dependency status and any required setup prerequisites.
8. Upsert activation rows and run idempotent database-only `onEnable` hooks within the transaction.
9. Write lifecycle audit entries and outbox events in the same transaction.
10. Increment `organizations.modules_version` once for the committed state change.
11. Commit, invalidate cache, and return the refreshed module catalog.

`withDependencies` may request automatic activation of the dependency closure, but it must never bypass entitlement checks. The default should be false or require an explicit confirmation in the UI so an administrator can see all modules being enabled.

If any hard dependency is not entitled, fail the operation and return the missing dependency list. Do not partially enable a dependency closure.

### 8.5 Disable flow

1. Confirm the actor has the module-management permission.
2. Lock or serialize the organization's module-state changes.
3. Reject disablement if another enabled module has a hard dependency on this module (`MODULE_HAS_DEPENDENTS`).
4. Run idempotent database-only deactivation logic if required.
5. Change status to `disabled`, record actor/time, and write an audit event.
6. Increment `modules_version`, commit, and invalidate cache.
7. Keep all module data, settings, historical references, and audit records.

Optional integrations stop delivering new events to the disabled module. Pending deliveries must be marked skipped or retained in a retryable state according to the integration's documented policy; they must not execute after disablement without a deliberate recovery operation.

### 8.6 Suspension and restoration

The entitlement service or a scheduled reconciliation job evaluates organizations after plan changes, subscription changes, and override expiration.

- If an enabled module loses entitlement, suspend it.
- If a hard dependency is suspended, suspend dependent modules recursively.
- If entitlement returns, restore only modules that were enabled before suspension and whose complete dependency closure is valid.
- Never restore a module that was deliberately disabled before the entitlement lapse.
- Record the reason, source, and timestamp for every transition.
- Increment `modules_version` whenever the effective state changes.

The product must define a read-only recovery window. During suspension, allow only the minimum read/export operations required by the policy. Do not allow writes, background processing, event-handler writes, or scheduled jobs.

### 8.7 Late activation and integrations

A module enabled after another module has been in use must not silently process the entire historical event stream.

Default behavior:

- Event handlers process only events with `occurredAt >= integrationActivatedAt`.
- Older events are marked as skipped for that integration and counted for observability.
- Where required, the UI may offer an explicit, domain-specific opening-balance/backfill workflow.
- Every backfill must define its source snapshot date, idempotency key, reconciliation report, and rollback/reversal approach.
- Full history replay is deferred unless a specific integration proves it is needed.

Example: if Accounting is enabled after Inventory has existing stock, an explicit opening inventory valuation workflow may create opening journals as of a chosen go-live date. It must not replay every old stock movement by default.

### 8.8 Quantitative limits

Limits such as branch count, users, storage, or transaction volume remain service-layer checks through the canonical entitlements service. Do not encode plan names in module business logic. Check limits at the operation that consumes the resource and return stable limit error codes.

### 8.9 Caching and consistency

- Resolve the active module set once per request and reuse it in that request.
- A short-lived cache may be keyed by `(organization_id, modules_version)`.
- Increment `modules_version` on activation, deactivation, suspension, restoration, entitlement override changes, and other entitlement changes that affect the effective module set.
- Avoid relying on stale web-session data for server authorization.
- Cache invalidation must be triggered after commit, not before.

---

## 9. Enforcement across the application

### 9.1 Request order

The API request pipeline must follow:

**authenticate → resolve organization and membership → resolve module state → module gate → permission check → handler**

The module gate runs before permission evaluation so users cannot infer or exercise permissions for unavailable modules.

### 9.2 API and service layer

- Every product-module route group is mounted with `requireModule(id)`.
- Core routes are exempt from product-module gates because core is always active.
- Services that can be called from jobs or other services must enforce the target module's state at the appropriate application-service boundary; route middleware alone is insufficient.
- Cross-module service calls use public interfaces and verify that the target module is active.
- Error responses use the repository's `Result` and `fail` / `handleResult` conventions.

### 9.3 Suspended read-only behavior

For a suspended module, allow only explicitly approved read endpoints. Use HTTP method and route metadata carefully: not every `GET` is necessarily harmless if it creates state or triggers side effects. Mark read-only routes explicitly and test them. All write endpoints, commands, mutations, jobs, and event handlers must fail closed.

### 9.4 Permissions

- Permission definitions are generated from the active resource catalog.
- The role editor displays only permissions for active modules.
- Permissions already assigned to roles for a disabled module remain stored but are inert.
- Re-enabling the module restores those permissions without rewriting role assignments.
- The permission check remains mandatory after the module gate.
- Portal users receive own-record permissions only; the module must verify record ownership in the repository/service, not only in the UI.

### 9.5 Background jobs and event handlers

Every scheduled job, queue consumer, event handler, and recurring task must resolve module state per organization at execution time. A module that was enabled when a job was queued may be disabled or suspended before the job runs.

### 9.6 Web and mobile

- Session/bootstrap responses include the active module set and per-module state needed to render the app.
- Sidebar entries, route registration, and permission editor content derive from the filtered catalog.
- Inactive product-module routes should be lazy-loaded where supported so they do not unnecessarily inflate the main application bundle.
- A route guard displays a “Module not enabled” or “Module suspended” page. Owners/admins may see a management action; other users are directed to their organization administrator.
- The UI is a usability layer only. Every server operation remains protected.
- Mobile consumes the same module state model and must not implement a separate activation source of truth.

---

## 10. Cross-module communication and domain events

### 10.1 Boundaries

A module may:

- Read and write its own tables.
- Call the public interface of an explicitly declared hard dependency.
- Publish domain events for committed state changes.
- Subscribe to events declared in its manifest.

A module may not:

- Import another module's repository or private service.
- Query or mutate another module's tables directly.
- Use an event as a hidden synchronous RPC mechanism.
- Assume an optional integration is available without checking activation.

### 10.2 Event envelope

Use a versioned event envelope. Example:

```ts
interface DomainEvent<TType extends DomainEventType, TPayload> {
  id: string;
  type: TType;
  version: number;
  organizationId: string;
  occurredAt: string;
  actorId: string | null;
  payload: TPayload;
}
```

Event type naming: `<module>.<entity>.<past_tense>`, for example `sales.invoice.issued` or `inventory.stock_movement.created`.

Payload schemas live in `@avuny/contracts`. Events should carry stable identifiers and the minimum data needed by the consumer. Avoid copying personal, child, clinical, or other sensitive data into event payloads.

### 10.3 Transactional outbox and delivery

1. The source module writes its business change and outbox event in the same database transaction.
2. An outbox dispatcher claims pending rows with `FOR UPDATE SKIP LOCKED` or the repository's equivalent lease mechanism.
3. Delivery is at least once; consumers must be idempotent.
4. A delivery record is unique by `(event_id, handler_id)`.
5. Handler execution checks organization module activation and integration activation time.
6. Retries use bounded exponential backoff with jitter and a maximum attempt count.
7. Failed events move to a dead-letter state and are visible to an authorized operator with safe retry tooling.
8. One failed handler must not prevent unrelated handlers from receiving the event.
9. Delivery state and failure details must not expose sensitive payloads to unauthorized users.

Suggested delivery states: `pending`, `processing`, `delivered`, `retry`, `skipped`, and `dead_letter`.

### 10.4 Idempotency

Any consumer that creates a durable business record from an event must use an idempotency key. For accounting postings, use a stable unique source key such as:

`(organization_id, source_module, source_type, source_id, source_version)`

Do not rely only on in-memory deduplication or dispatcher timing.

### 10.5 Initial integration contracts

| Event | Consumer | Result |
|---|---|---|
| `inventory.stock_movement.created` | Accounting | Create the corresponding inventory valuation journal when the accounting integration is active. |
| `sales.invoice.issued` | Inventory | Issue/reserve stock for tracked lines when the inventory integration is active and the sales document requires stock fulfillment. |
| `sales.invoice.issued` | Accounting | Create receivable and revenue entries; create COGS/inventory entries only when the inventory integration is active and valuation data is available. |
| `purchasing.receipt.posted` | Inventory | Create stock movements and batch/location updates. |
| `purchasing.receipt.posted` | Accounting | Record the appropriate payable or goods-received accounting effect according to the accounting policy. |
| `hr_payroll.payroll_run.approved` | Accounting | Create payroll journals only after payroll is implemented and the event contract is finalized. |
| `gym.membership.activated` | Sales | Optionally initiate membership billing according to the configured billing workflow. |
| `nursery.enrollment.confirmed` | Sales | Optionally create tuition billing according to the configured fee schedule. |

The exact accounting treatment and stock-posting order belong in the domain specifications for the relevant modules. This platform spec defines the integration boundary, not the accounting policy.

---

## 11. Industry module specifications

Every industry module must have its own domain specification before implementation. The spec must follow Appendix A and define scope, users, data ownership, workflows, integrations, permissions, events, reports, data sensitivity, and acceptance criteria.

### 11.1 Gym — first reference industry module

Initial capabilities:

- Members linked to shared contacts.
- Membership plans with duration, pricing reference, visit limits, and freeze/cancellation rules.
- Membership records, renewals, expiry, and status history.
- Check-in and attendance records.
- Classes, schedules, bookings, capacity, and attendance.
- Trainers and trainer profiles, with an optional association to an HR employee.
- Personal-training packages or session packs.
- Member portal access with own-record permissions.

Integrations:

- Sales for invoices, receipts, renewals, and recurring billing when enabled.
- HR for employee/trainer linkage when enabled.
- Accounting through Sales and approved accounting events.
- Inventory for a gym shop or merchandise only when enabled.
- CRM for lead-to-member conversion when enabled.

Do not duplicate customer contacts, invoices, receipts, accounting journals, employee masters, or inventory quantities.

### 11.2 Nursery — second reference industry module

Initial capabilities (early-childhood daycare is the assumed scope):

- Children linked to shared contact/profile records.
- Guardians linked to shared contacts, with explicit authorized relationships.
- Groups, classrooms, age bands, and capacity.
- Enrollment and enrollment status history.
- Daily attendance and absence records.
- Authorized pickup persons and pickup verification records.
- Daily notes/reports and parent communication.
- Tuition and fee schedules, with invoicing through Sales when enabled.
- Staff assignment, with employee linkage through HR when enabled.
- Guardian portal access restricted to the children and records they are authorized to access.

Child data is sensitive. Apply stricter access, audit, retention, and export controls than ordinary business records.

### 11.3 Remaining verticals

The other eight verticals remain target industry families, not MVP commitments. They should be delivered only after validating demand and defining their own domain specifications. Avoid creating empty tables or placeholder modules merely to make the catalog appear complete.

---

## 12. Onboarding, presets, and module management

### 12.1 Onboarding flow

Recommended flow:

1. Organization information.
2. Business category selection (one or multiple categories).
3. Recommended module preset(s).
4. Module selection and dependency review.
5. Plan/entitlement impact and limits.
6. Confirmation and activation.

The selection UI must:

- Group modules as Core, General Business, and Industry.
- Preselect an available preset based on the selected business category.
- Show which modules are included, optional, unavailable, or require a plan upgrade.
- Show hard dependencies and explain why they are required.
- Distinguish “included in plan” from “enabled for this organization”.
- Prevent selection of planned/unavailable modules.
- Allow users to choose more than one industry preset.
- Explain that presets are starting points and can be changed later.

### 12.2 Initial presets

| Preset | Recommended modules | Notes |
|---|---|---|
| Retail / wholesale | `inventory`, `sales`, `purchasing`, `accounting` | CRM optional; multiple branches can be configured separately. |
| Manufacturing | `manufacturing`, `inventory`, `purchasing`, `sales`, `accounting` | HR optional; manufacturing requires inventory. |
| Services / agency | `crm`, `sales`, `accounting`, `hr_core` | Must work without Inventory. Projects can be added when available. |
| Gym | `gym` plus its declared hard dependencies; `sales`, `accounting`, `hr_core` recommended | Inventory optional for merchandise. Final dependency decision is D1 below. |
| Nursery / childcare | `nursery` plus its declared hard dependencies; `sales`, `accounting`, `hr_core` recommended | Guardian portal and child-data permissions are required. |
| Restaurant / café | `sales`, `inventory`, `purchasing`, `accounting` | Hospitality vertical module is a future addition; recipe/kitchen workflows must not be implied until implemented. |
| Clinic | `sales`, `accounting`, `hr_core` | Healthcare vertical module is planned; do not present generic CRM as a clinical record system. |
| Education / training | `sales`, `accounting`, `hr_core`, `crm` | Education vertical module is planned. |
| Construction / property | `sales`, `purchasing`, `accounting`, `inventory`, `hr_core` | Projects/assets modules may be needed before a full construction solution is available. |
| Custom | Any available and entitled combination | Always validate hard dependencies. |

Selecting multiple presets creates the union of their recommended modules. It must not duplicate modules or override organization settings. Changing a preset after onboarding must never silently disable modules or rewrite historical data.

### 12.3 Settings → Modules

Organization administrators can:

- View the full module catalog and the organization's entitlement/activation status.
- Enable an entitled module.
- Disable a module when no enabled dependents prevent it.
- Review missing dependencies and required plan changes.
- Open module settings for active modules.
- Review suspended-module reasons and recovery steps.

An activation preview should show the exact dependency closure and any default setup actions before confirmation.

### 12.4 Packaging and commercial model

Plans are bundles of `module.*` feature entitlements and quantitative limits. Industry modules may be add-ons, plan inclusions, or trial features. The implementation must not hardcode plan names.

- Plan changes update entitlements, not tenant business data.
- Trials use expiring organization overrides.
- Pricing and packaging are configuration/data changes where possible.
- A module that is entitled but not activated remains unavailable until the organization enables it.
- A module that is activated but loses entitlement is suspended according to the lifecycle rules.

---

## 13. API surface

Add an `organization-module` server resource module under core/platform administration. It follows the repository convention that each server resource module has an offset-paginated list endpoint and a cursor-paginated options endpoint, both permission-checked.

| Endpoint | Purpose | Permission |
|---|---|---|
| `GET /organization-modules` | Return catalog entries with entitlement, activation state, dependencies, missing dependencies, dependents, availability, and settings metadata. | `list:organization-module` |
| `GET /organization-modules/options` | Cursor-paginated `{ id, name }` options for reusable selectors where appropriate. | `list:organization-module` |
| `POST /organization-modules/:id/enable` | Enable module; optional `withDependencies` requests server-calculated dependency closure. | `enable:organization-module` |
| `POST /organization-modules/:id/disable` | Disable module if no hard dependents are enabled. | `disable:organization-module` |
| `GET /organization-modules/:id/settings` | Read active module settings through the module settings interface. | Module-specific settings permission |
| `PATCH /organization-modules/:id/settings` | Validate and update module settings. | Module-specific settings permission |
| `GET /me` (extended) | Return `enabledModules`, module states, and `modulesVersion` in the session/bootstrap payload. | Authenticated |

The module catalog endpoint must return data from the server registry and entitlement service. The client must not decide whether a module is entitled or activatable.

### 13.1 Error codes

At minimum:

- `MODULE_NOT_FOUND`
- `MODULE_UNAVAILABLE`
- `MODULE_NOT_ENTITLED`
- `MODULE_NOT_ENABLED`
- `MODULE_SUSPENDED`
- `MODULE_DEPENDENCY_MISSING`
- `MODULE_HAS_DEPENDENTS`
- `MODULE_SETTINGS_INVALID`
- `MODULE_ACTIVATION_CONFLICT`
- `MODULE_LIMIT_EXCEEDED`

Use suitable HTTP status codes consistently: unauthorized/forbidden for authentication or permission failures, conflict for invalid state/dependency conflicts, and validation errors for malformed input. Do not leak another tenant's module or entitlement data.

---

## 14. Web, mobile, and localization

- Keep feature folders in the existing flat convention, such as `features/<resource>-module`, including forms, list, details, and `index` exports.
- The product-module grouping exists in the contracts manifest and resource registry; it does not require a parallel feature-folder hierarchy.
- Add `useEnabledModules()` and a `ModuleGate` component that consume the session/bootstrap state.
- Use the existing `@workspace/ui` conventions (shadcn on Base UI; use `render`, not `asChild`), semantic theme tokens, and dark-mode support.
- Module picker and module settings screens should be driven by API catalog data, not a hardcoded frontend catalog.
- Names, descriptions, error messages, preset labels, and onboarding copy belong in the `modules` namespace of `@avuny/contracts` locales, with English and Arabic parity and correct RTL behavior.
- Mobile consumes the same bootstrap contract and state semantics as web.
- Do not load industry feature bundles for organizations that do not have those features enabled unless the application architecture requires static inclusion; in either case, server authorization is still mandatory.

---

## 15. Security, privacy, and tenancy

1. Every repository query is scoped by `organization_id`; never trust a tenant ID supplied only by the client.
2. Use composite organization-aware foreign keys and unique constraints where applicable.
3. The module gate always runs before the permission check.
4. Every enable, disable, suspension, restoration, entitlement override, and significant settings change is audited with actor, organization, module, reason, and timestamp.
5. Industry manifests declare sensitive-data classes, such as `pii`, `child`, `health`, or `financial`.
6. Child and clinical data require strict role permissions, own-record checks, access logging, and data-minimization in events and exports.
7. Portal access is restricted to records explicitly associated with the authenticated portal identity. A guardian must not gain access to another child's records by guessing an ID.
8. Files and attachments inherit the access policy of their owning domain record; a shared file URL must not bypass authorization.
9. Exports must respect module access and sensitive-data permissions. A disabled module's data remains retained, but access is governed by the documented disabled/suspended policy.
10. Database row-level security is a later defense-in-depth measure, not a substitute for organization-scoped repositories.
11. Do not include sensitive personal data in logs, error messages, event payloads, or dead-letter views unless strictly required and protected.
12. Define retention and erasure policies for sensitive industry modules before production launch in regulated or child-related use cases.

---

## 16. Observability and operations

The platform must make module lifecycle and integration failures diagnosable without exposing tenant data.

Track at least:

- Activation/disable/suspension/restoration counts by module.
- Failed activation attempts and dependency failures.
- Active module counts per organization (operational metrics only; avoid exposing tenant details in public metrics).
- Outbox backlog age and count.
- Delivery retry count and dead-letter count by event type/handler.
- Handler processing duration and failure rate.
- Skipped events caused by disabled/suspended modules or late activation.
- Cache version mismatches or stale module-state incidents.

Provide an authorized operational view for dead-lettered events with handler, event ID, timestamps, attempts, and safe error details. Payload inspection must be permission-controlled and redacted for sensitive data. Retrying an event must be an explicit operation and must preserve idempotency.

---

## 17. Agent and CI guardrails

Add these rules to the applicable `AGENTS.md` files and enforce what can be automated in lint/CI.

1. **Tier import boundaries:** no business-to-industry imports; no industry-to-industry imports; core imports no business or industry modules.
2. **No private cross-module imports:** a module cannot import another module's repositories, schema internals, or private services.
3. **Route ownership:** every route group declares exactly one product-module owner and is mounted with `requireModule`, except core routes.
4. **Tenant ownership:** every tenant-owned table has non-null `organization_id`; composite indexes and foreign keys follow the repository tenant rules.
5. **Registry ownership:** every resource entry declares `productModule`; permissions, activity-log actions, and navigation entries derive from the registry.
6. **Contracts-first:** event schemas, product-module IDs, permissions/constants, validation schemas, and locales live in `@avuny/contracts` as appropriate.
7. **No `any`:** TypeScript strict; do not introduce `any` except where an existing documented interop boundary explicitly requires it.
8. **Imports:** use `.js` extensions where required by repository conventions.
9. **Testing:** use Vitest and the existing test utilities. Do not weaken tests to make a module boundary pass.
10. **Module spec:** each product module has a domain `SPEC.md`; the server module spec references its contract spec.
11. **Progress tracking:** keep the module's `PROGRESS.md` (next to its spec) current; the per-package `<module>.todo.md` rule is retired.
12. **Server architecture:** preserve route → service → repository, closure-based module factories (no service classes), organization-scoped repositories, and the existing `Result`/`fail`/`handleResult` pattern.
13. **Registry-derived actions:** module permissions, `ActivityLogAction`, and sidebar metadata must not be duplicated in hand-maintained lists.
14. **No speculative modules:** do not add a placeholder industry module, table set, or route group without a confirmed domain specification and acceptance criteria.
15. Run `validate:modules`, lint, typecheck, unit tests, and relevant integration tests in CI.

---

## 18. Testing strategy and acceptance criteria

### 18.1 Unit tests

- Product-module ID and manifest uniqueness.
- Dependency graph validation: unknown nodes, cycles, tier direction, and industry-to-industry dependency rejection.
- Hard-dependency closure calculation.
- Industry preset validation and availability checks.
- Entitlement precedence, trial expiry, and override resolution.
- Activation state resolution and restoration behavior.
- Filtered catalog generation for permissions, activity-log actions, and navigation.
- Event schema registration and subscription validation.

### 18.2 Server integration tests

- Enable an entitled module successfully.
- Reject enablement when the module is not entitled.
- Reject enablement when any required dependency is missing or not entitled.
- Enable a dependency closure atomically when explicitly requested.
- Ensure a failed lifecycle hook rolls back activation and audit/outbox writes.
- Disable a module with no dependents.
- Reject disabling a module with an enabled hard dependent.
- Verify disabling retains data and prevents API access.
- Suspend a module after entitlement lapse; reject writes but allow only explicitly configured recovery reads.
- Restore only modules that were enabled before suspension.
- Verify a deliberately disabled module remains disabled after plan restoration.
- Verify every organization query and module-state lookup is tenant-scoped.
- Verify concurrent activation requests do not create inconsistent state.

### 18.3 Event and integration tests

- Outbox event is written in the same transaction as the source change.
- Dispatcher safely claims rows under concurrent workers.
- Delivery is at least once and handler processing is idempotent.
- Retry/backoff and dead-letter behavior work.
- A disabled/suspended consumer does not process events.
- Late activation skips pre-activation events by default.
- Explicit opening-balance/backfill operations are repeatable and reconcile to the source snapshot.
- One failing handler does not block other handlers.

### 18.4 Web/mobile tests

- Sidebar only shows active product-module entries.
- Route guard blocks unavailable modules.
- Suspended modules display recovery state and do not expose write actions.
- Role editor filters inactive module permissions while preserving stored assignments.
- Onboarding presets produce the expected module selection.
- Multiple presets produce a deduplicated union.
- Arabic locale keys exist and RTL layouts remain correct.
- Mobile consumes the same module state contract.

### 18.5 Acceptance criteria for the platform foundation

The foundation is ready when:

1. A tenant can operate with Inventory and Sales enabled, then disable an unrelated module without affecting them.
2. A service-only tenant can use Sales and Accounting without Inventory.
3. A module cannot be enabled without entitlement and all hard dependencies.
4. A module cannot be disabled while an enabled module hard-depends on it.
5. Inactive module APIs reject requests even if the user has a previously assigned permission.
6. Sidebar, route catalog, and role editor reflect the server-resolved active set.
7. Suspension blocks writes and background processing.
8. Cross-module integrations use public interfaces or events and do not access another module's tables.
9. Outbox delivery is idempotent and observable.
10. Gym and Nursery can coexist in one organization without duplicate shared contacts, users, sales invoices, or accounting records.

---

## 19. Phased implementation plan

The implementation must proceed incrementally. Do not build all ten industry verticals as part of the platform-foundation project.

| Phase | Deliverables | Acceptance |
|---|---|---|
| **0. Decisions and audit** | Confirm open decisions; inspect existing registries, entitlements, contacts/parties, route mounting, permissions, activity log, and locale structure; update relevant `AGENTS.md` files. | Decisions are recorded; current implementation is mapped; no parallel registry or entitlement resolver is introduced. |
| **1. Module foundation** | Contracts: IDs/manifests for existing core and Inventory resources; `productModule` on every resource registry entry; filtered `getCatalog`; `organization_modules`; module feature keys; entitlement resolution; `requireModule`; organization-module endpoints; extended `/me`; sidebar filtering; route guard; Settings → Modules. | Enable/disable follows dependencies; disabled module routes and permissions are filtered; API rejects inactive modules; Inventory data remains intact. |
| **2. Onboarding and guardrails** | Preset definitions; module picker; server-side apply-preset operation; `validate:modules`; import-boundary lint rules; tenant-table checks; CI integration. | Presets generate expected active sets; multiple presets union safely; CI fails on invalid module boundaries. |
| **3. Event infrastructure** | Outbox, dispatcher, delivery records, retries, idempotency, dead-letter observability, event schema registry. | Events are committed atomically, delivered at least once, and safely retried. |
| **4. Shared business seams** | Confirm/complete shared contacts in core; split Sales and Purchasing from Inventory where necessary; service-only Sales; recurring invoices; public cross-module interfaces. | A service-only organization can invoice without Inventory; customer/supplier/member identities are not duplicated. |
| **5. First industry module: Gym** | Gym contracts/domain spec, member profiles, plans, memberships, check-ins, classes, trainer links, portal permissions, optional integrations. | Gym works with its declared minimum dependencies and with optional integrations enabled; portal own-record access is enforced. |
| **6. Second industry module: Nursery** | Nursery contracts/domain spec, child and guardian relationships, groups, enrollment, attendance, pickup authorization, reports, guardian portal, sensitive-data controls. | Nursery and Gym can coexist; guardian access is restricted; sensitive data is audited and protected. |
| **7. Hardening and next vertical selection** | Row-level security evaluation, export/retention design, dead-letter operator UX, cache tuning, metrics, select the next vertical based on validated demand. | Operational failures are diagnosable; a new vertical can be added without changing the module foundation. |

**MVP definition:** Phases 1–5 establish the first usable modular platform and Gym vertical. Phase 6 adds Nursery. The remaining eight industry families are roadmap candidates and should be prioritized from customer demand rather than committed as MVP work.

---

## 20. Open decisions

Resolve these before the relevant implementation phase. The recommended direction is included to prevent ambiguity.

| ID | Decision | Recommendation |
|---|---|---|
| **D1** | Are contacts/parties a core capability before CRM and industry modules depend on them? | Yes. Migrate existing customer/vendor identities carefully and preserve existing references. |
| **D2** | Should Sales and Purchasing be separate from Inventory? | Yes. Sales must support service-only organizations; Purchasing may operate without Inventory where the purchase workflow does not require stock receiving. |
| **D3** | Should entitlement and activation remain separate? | Yes. A plan grants access; the organization chooses when to activate. |
| **D4** | What is the exact Nursery scope? | Early-childhood daycare/nursery is the initial scope. School and general education workflows belong to a separate future Education vertical. |
| **D5** | Are industry modules plan inclusions or paid add-ons? | Keep this configurable through features/plan data; do not hardcode commercial packaging. |
| **D6** | Is module data export or purge needed in v1? | Export policy must be specified for production; automatic purge on disable is prohibited. Data purge, where legally required, is a separate audited lifecycle operation. |
| **D7** | What runs the outbox dispatcher? | Start with the existing platform job runner or a single in-process worker with safe database locking; preserve an interface that permits a dedicated worker later. |
| **D8** | Are Sales hard dependencies of Gym and Nursery? | Prefer optional integration unless billing is essential to the minimum promised scope. Record the final choice in each industry module spec and manifest. |
| **D9** | Should POS be its own product module? | Keep POS as part of Sales initially; split only when independent lifecycle, entitlement, permissions, and ownership justify it. |
| **D10** | What is the activation recovery read policy during suspension? | Define a bounded read-only/export policy; all writes and background processing remain blocked. |
| **D11** | How are multiple industry categories stored? | Store organization business categories as descriptive metadata/preset inputs, separate from active module state. |

---

## Appendix A. Industry module specification template

Every new industry module must provide:

1. **Purpose and target users:** business subtypes, primary workflows, actors, and portal users.
2. **Scope and exclusions:** what the module owns and what remains in shared business modules.
3. **Resource modules and permissions:** resource IDs, `action:resource` permissions, own-record rules, and administrator roles.
4. **Entities and tables:** module-prefixed tables, tenant keys, relationships, constraints, and indexes.
5. **Dependencies:** hard dependencies, optional integrations, and behavior when an integration is disabled.
6. **Shared-data relationships:** contacts, users, employees, products/items, branches, documents, and source references.
7. **Events:** emitted and subscribed event types, schema versions, idempotency, and activation/backfill behavior.
8. **Lifecycle:** `onEnable` seeds, default settings, default roles, and safe disable behavior.
9. **Web/mobile:** routes, feature folders, portal pages, navigation, and responsive workflows.
10. **Reports and dashboards:** operational KPIs, filters, exports, and permission requirements.
11. **Settings and limits:** validated settings schema, plan limits, and default values.
12. **Sensitive data:** data classes, privacy controls, retention, redaction, and audit needs.
13. **Migration strategy:** existing-data migration, backward compatibility, and rollout/rollback plan.
14. **Testing:** unit, integration, authorization, tenant-isolation, and UI acceptance tests.
15. **Phases and acceptance criteria:** minimum usable scope and explicitly deferred capabilities.

## Appendix B. New product-module checklist

Before a product module is considered available:

- [ ] Stable product-module ID and tier are registered.
- [ ] Manifest, labels, descriptions, and en/ar locale keys are complete.
- [ ] Resource modules declare `productModule` ownership.
- [ ] Hard dependencies and optional integrations are explicit and validated.
- [ ] Data tables follow tenant isolation and module naming/ownership rules.
- [ ] Public service interfaces are defined; no private cross-module imports exist.
- [ ] Route groups are protected by `requireModule`.
- [ ] Permissions, activity-log actions, and navigation derive from the registry.
- [ ] Lifecycle hooks are idempotent and safe under retries.
- [ ] Events and payload schemas are versioned and validated.
- [ ] Jobs and event handlers check activation at execution time.
- [ ] Settings and quantitative limits use canonical validation/entitlement services.
- [ ] Sensitive-data classes and retention requirements are documented.
- [ ] Domain `SPEC.md`, tests, and required task checklist are included.
- [ ] `validate:modules`, lint, typecheck, and relevant tests pass.

## Appendix C. Naming and ID guidance

- Product-module IDs are stable, lowercase, and use kebab-case only when needed.
- Do not rename a product-module ID casually after it has been persisted in entitlements, organization activation rows, activity logs, or event records. Renames require an explicit data migration and compatibility plan.
- Resource module IDs remain distinct from product-module IDs.
- Industry preset IDs are not automatically product-module IDs.
- Event type names identify the owning module and business event; event schema versions are separate from module manifest versions.
- Avoid using plan names, industry labels, or display names as authorization identifiers.

---

**End of specification — v0.2**
