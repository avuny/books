# Operational Branches — Product and Technical Specification

| | |
|---|---|
| Version | 1.0 · 2026-12-04 |
| Status | proposed implementation baseline |
| Owner | Avuny product / engineering |
| Depends on | Organization, Warehouse, Inventory, Sales, Purchasing, AR/AP, Inventory Transfer, Costing, RBAC, Accounting, HR/Expenses/Payroll, Fixed Assets, Tax, Financial Operations/Treasury, POS |

## 0. Reading order and authority

Before implementation, read root and relevant package/server/web AGENTS.md files, then:
- [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md) for the enterprise-wide branch attribution matrix and cross-module ownership rules.
- Warehouse and Warehouse Location specifications, Inventory Transfer and Inventory Costing specifications.
- Sales, Purchasing, Customer/Vendor Payment, Returns and Accounting specifications.
- HR / Expenses / Payroll, Fixed Assets and Tax specifications where implemented.
- [Financial Operations/Treasury SPEC](../treasury/SPEC.md), [POS SPEC](../pos/SPEC.md) and the source files in §2.5.

This document defines an organization-wide operating-unit dimension used by the full ERP. It does not define legal-entity consolidation or replace the organization boundary, warehouse model, location tree, batch model, stock ledger or HR branch work unit. POS is one consumer of this model, not its owner. The Shared ERP Foundations document is authoritative for cross-domain source attribution where this module's examples are narrower.

## 1. Goals and non-goals

### 1.1 Goals

1. Let one legal-entity organization operate multiple stores, offices, showrooms and distribution centers.
2. Distinguish Branch from Warehouse, Warehouse Location, Batch, POS Register and Legal Entity.
3. Make physical warehouse ownership by branch explicit and stable.
4. Derive branch inventory and stock-movement reporting from the existing location-level stock model.
5. Add branch access scope independently from RBAC action grants and App Mode access.
6. Attribute relevant operational documents and accounting lines to the responsible branch.
7. Provide stable branch attribution and access scope for Sales, Purchasing, Inventory, payments, Expenses, Payroll, Fixed Assets, Tax, Accounting reports and POS registers/drawers.
8. Migrate existing organizations without losing inventory history or hiding existing warehouses.
9. Keep master Items and Parties organization-wide by default.
10. Preserve current inventory costing and internal transfer invariants.

### 1.2 Non-goals

- Replacing Avuny Organization or implementing a multi-legal-entity group ledger.
- Replacing warehouses or warehouse locations with branches.
- Copying items, parties, batches or stock ledgers per branch.
- A branch-specific WAC pool in V1.
- Branch-owned chart of accounts or a separate company journal for each store.
- Allowing physical warehouses to belong to several branches.
- Treating an active branch selector as a security control.
- Reusing HR branches as operational branches.
- Automatically deciding a branch from a customer's address or a user's location.

## 2. Domain model and repository baseline

### 2.1 Definitions

| Concept | Meaning | Example |
|---|---|---|
| Organization | Tenant and current accounting/legal-entity boundary | ABC Retail Ltd |
| Operational Branch | Operating unit responsible for local activity | Downtown Store |
| Warehouse | Physical or virtual stock-holding site | Downtown Backroom |
| Warehouse Location | A place within a warehouse's location tree | Rack A / Shelf 03 |
| Batch | Organization/item lot identity | LOT-2026-104 |
| POS Register | Checkout station assigned to one branch | Till 02 |
| Cash Drawer | Treasury cash Payment Account used by a register | Downtown Till 02 Cash |
| HR Branch | HR work unit used for employee organization | Existing hr_branches record |

A Branch answers “which operating unit is responsible?” A Warehouse answers “which stock-holding site?” A Location answers “where is the stock inside that warehouse?” A Register answers “which checkout station performed the sale?”

### 2.2 Canonical hierarchy

Organization
→ Operational Branch
→ zero or more physical Warehouses
→ Warehouse Location tree
→ Inventory item/location projection and batch/location quantities.

A branch may exist without a warehouse (for example, an administrative office). A branch may own several warehouses (shop floor, backroom, returns area, distribution depot). Each physical warehouse belongs to exactly one operational branch.

System virtual warehouses such as TRANSIT remain organization-wide and branch-neutral. They are not physical branches and must not be assigned to a store simply to make a branch report work.

### 2.3 Legal entity assumption

V1 assumes one Avuny Organization represents one legal entity/accounting book. A Branch is not a separate legal entity.

If two businesses are legally separate, they must not be modeled as two branches of one organization merely because they share an owner, brand or management. Keep them as separate Avuny Organizations until a dedicated multi-legal-entity/group-accounting architecture exists.

This distinction follows established ERP organization design: legal entities carry legal/accounting obligations, while operating units/sites represent the way one business is organized. See:
- Microsoft Dynamics, [Define organizational strategy](https://learn.microsoft.com/en-us/dynamics365/guidance/organizational-strategy/define-organizational-strategy).
- Microsoft Dynamics, [Plan organizational hierarchy](https://learn.microsoft.com/en-us/dynamics365/fin-ops-core/fin-ops/organization-administration/plan-organizational-hierarchy).

### 2.4 Existing repository facts

| Area | Existing model | Change required |
|---|---|---|
| Organization | organizations and organization_users | Branch membership scope must attach to an organization member |
| HR branches | hr_branches, managed by org-structure | Keep HR-only; never repurpose |
| Warehouse | warehouses with physical/virtual, one organization default, address and active state | Add optional operational branch FK; physical branch required after migration; virtual system warehouses remain null |
| Warehouse locations | warehouse_locations belong to one warehouse and form a location tree | No branch_id; derive through warehouse |
| Inventory projection | inventory_items are item + warehouse/location balances | No branch_id in V1; derive through warehouse |
| Batch master | batches belong to organization + item, have no quantity/cost | No branch_id; same batch can exist at many branches |
| Batch/location quantity | inventory_item_batches | Derive branch through inventory item/location |
| Stock movement | immutable stock_movements and stock_movement_lines with from/to location IDs | Do not add duplicate branch on movement lines; resolve branch through physical endpoints |
| Inventory transfers | source/destination warehouse, dispatch/receive and transit | Validate source/destination branch and keep the transfer document as ownership context |
| Costing | FIFO location/batch lineage; WAC pool per item per organization | Preserve WAC scope; FIFO transfer lineage remains engine-owned |
| Accounting | journal_entry_lines have account/debit/credit but no branch dimension | Add controlled branch attribution for new business postings; historical lines remain explicitly unassigned where unsafe |
| POS | pos_sales has no branch/register/shift context | Link to operational branch through register and persist a historical branch snapshot |

Verified source files include:
- packages/db/src/schema/warehouse/warehouse.ts
- packages/db/src/schema/inventory/inventory-item.ts
- packages/db/src/schema/inventory/inventory-transfer.ts
- packages/db/src/schema/inventory/stock-movement.ts
- packages/db/src/schema/inventory/batch.ts
- packages/db/src/schema/accounting/journal-entries.ts
- packages/db/src/schema/hr/hr-branches.ts
- packages/db/src/schema/organization/organizations.ts

### 2.5 HR branch is not operational branch

The existing hr_branches schema comment states that it represents HR work units and does not replace warehouses. Employee branch assignment is an HR attribute, not proof of inventory, financial or POS access.

Do not rename hr_branches, point warehouses at it or extend its semantics to cover operational stock. An employee may work in an HR branch while being authorized for one or more operational branches; the relationship needs an explicit mapping if HR integration needs it.

## 3. Relationship and ownership rules

### 3.1 Organization and branch

- One organization has many operational branches.
- Branch has org_id, stable internal code, localized name, type, status and operational address/contact fields.
- Suggested types: store, distribution_center, office, showroom, workshop, other. These labels are descriptive and do not create different authorization rules.
- Each organization has one default operational branch.
- A newly created organization receives a MAIN branch through the same idempotent initialization path as its initial warehouse/settings.
- Deactivating a branch does not delete its history. A branch with active registers, warehouses, open shifts or unresolved documents cannot be deactivated until blockers are resolved.
- Branch code is unique per organization and immutable after use in posted documents, unless a controlled display-only rename preserves the stable ID.

### 3.2 Branch and warehouse

- Every physical warehouse belongs to exactly one branch.
- One branch may have zero or many physical warehouses.
- Warehouse cannot be shared across branches.
- Branch is not a warehouse parent. The warehouse/location tree stays unchanged.
- Every branch that operates stock may have one default physical warehouse; warehouses in the same branch may be marked as default only once.
- The organization's default warehouse is the default warehouse of the default operational branch for backward compatibility.
- System virtual warehouses, especially TRANSIT, remain branch-neutral. Other system virtual locations follow the rules of their owning system warehouse.
- Warehouse branch ownership becomes immutable after posted stock movements, cost layers, inventory transfers or branch-scoped operational documents exist. Moving operations to a new branch requires a new warehouse plus a stock transfer, not editing the historical warehouse owner.

This follows a common ERP pattern: SAP Business One assigns a warehouse to one branch and describes warehouse-branch assignment constraints. See [SAP: Assign Warehouses to Branches](https://help.sap.com/docs/PRODUCT_ID/68a2e87fb29941b5bf959a184d9c6727/04b2f7e2d35846108bc4244c7f1cc30d.html?locale=en-US&state=PRODUCTION&version=9.3).

### 3.3 Branch and locations / inventory items

- A location inherits its branch from its warehouse.
- Do not add branch_id to warehouse_locations, inventory_items or inventory_item_batches in V1; it duplicates derivable ownership.
- An Item is a shared organization-level product identity.
- Stock is stored at the existing warehouse/location level; branch on-hand is a sum over locations in warehouses owned by that branch.
- Branch stock reports must filter through warehouse.branch_id and then aggregate the current inventory projection.
- Branch filters must not change the global inventory quantity calculation.

Branch stock on hand = sum of the existing location onHandQty values for all physical warehouses assigned to that branch. Reserved, on-order, in-transit and available quantities must follow the existing inventory projection definitions; do not recompute these independently in the UI.

### 3.4 Branch and batches

The Batch master remains organization + item scoped. One physical lot may exist in several branch warehouses. The same batch ID is referenced by inventory_item_batches and stock movement lines in all locations.

A batch recall/expiry report should group the batch's locations and warehouses by branch. Do not create one batch master per branch.

### 3.5 Branch and stock movements

Stock movement lines continue to identify fromLocationId and toLocationId. Resolve each endpoint's physical warehouse and branch:
- shelf-to-shelf inside one branch: same source/destination branch;
- branch-to-branch transfer: source and destination branch differ;
- supplier/customer endpoints: external/system location, no physical branch;
- transit: system TRANSIT remains branch-neutral.

For transfer visibility, use the Inventory Transfer document's source/destination warehouses and transfer lines as the ownership context. Do not try to identify a branch from pooled stock balances in the organization-wide TRANSIT warehouse.

Internal same-organization transfers do not change the organization's total inventory asset and do not create income/expense journals. Cost lineage remains within the existing costing engine. FIFO layers must preserve origin and location movement; WAC remains one item-level pool per organization.

### 3.6 Branch and costing

Preserve the current costing specification:
- FIFO layers and batch/location quantities are location-sensitive.
- Weighted Average Cost uses the existing organization-wide item pool across branches and warehouses.
- A branch cost report for WAC is analytical: branch quantity multiplied by the organization average cost, with rounding/reconciliation to the organization total.
- Do not silently create independent WAC pools per branch. That would change the valuation policy and must be a separate owner decision, migration and costing project.
- Before branch transfers are released, reconcile actual Inventory Transfer code/tests with the current Inventory Costing transfer rules. Older specifications and current engine progress may not be aligned.

## 4. Branch data scope and authorization

### 4.1 Separate the controls

| Control | Question answered |
|---|---|
| RBAC resource/action | May this member read, create, post, approve or reverse this resource? |
| Product entitlement | Is this capability available to the organization? |
| App Mode access | Can the member discover/select the workspace? |
| Operational branch scope | Which branch-owned records may the member access? |
| Warehouse scope | Which warehouse/location may the member use? |
| Register assignment | Which POS register and active shift may this cashier operate? |

None of these can substitute for another. The branch selector is UI context, not proof of authorization.

### 4.2 Member branch scope

Proposed membership scope:
- ALL: member may access all current and future operational branches, subject to ordinary RBAC and other restrictions.
- SELECTED: member may access only the explicit branch assignments.
- The scope is organization-member scoped, not a global user preference.
- Owner keeps organization-wide access under the current ownership model.
- New branches are not silently granted to SELECTED members.
- A member with no selected branch must not receive a broad implicit fallback.

Proposed storage (names subject to exact existing naming/FK conventions):
- organization_user_branch_scopes: org_id, organization_user_id, scope_mode (ALL/SELECTED), changed_by, changed_at.
- organization_user_branches: org_id, organization_user_id, branch_id.
Use composite organization-scoped FKs and explicit delete behavior. If a branch is selected, the branch assignment must belong to the same organization as the member.

### 4.3 Enforcement

Every list/get/options/create/update/post/reverse/report API handling branch-owned data must enforce scope server-side. The service derives the record's branch from its owning document/register/warehouse; it must not trust a client-supplied branch_id.

For creation, validate the selected branch against the member scope, then validate that warehouse/register/payment account belongs to or is enabled for that branch. For existing documents, derive branch from the immutable document attribution or physical warehouse ownership. A user cannot change the branch by changing a query parameter.

Shared Items and Parties remain organization-wide in V1. Branch restrictions apply across relevant Sales and Purchasing documents, warehouse/stock operations, AR/AP source allocations, returns, payment operations, expenses, payroll allocations, assets, tax contexts, POS registers/shifts and branch reports. Every domain must derive or validate branch through its own authoritative source context.

## 5. Accounting design

### 5.1 Shared chart of accounts

Do not create a separate chart of accounts for each branch and do not require duplicate sales, inventory and expense accounts per branch.

Use the existing organization chart and accounting mappings. Introduce an optional branch dimension on journal entry lines for new branch-attributable activity, once the accounting team confirms reporting rules.

Line-level attribution is preferred over a header-only branch because a journal may eventually contain multiple branch lines. The business source is authoritative for assigning branch:
- Sales order/quotation/invoice: originating commercial branch or line-level branch allocation; a non-POS sale still has a branch.
- Delivery/COGS: issuing warehouse branch; if fulfillment differs from commercial origin, retain both contexts explicitly.
- Customer Payment: branch follows each settled invoice allocation; do not force a multi-branch receipt into one branch.
- Purchase order/bill: responsible buying branch or explicit line allocation; receipt follows receiving warehouse branch.
- Vendor Payment: branch follows bill allocations; the paying bank account may be shared.
- POS sale and shift: register branch snapshot (one consumer-specific rule of the general branch model).
- Warehouse adjustment: affected physical warehouse branch.
- Transfer: source and destination branches are represented by transfer context; no journal for a normal internal transfer.
- Sales Return / supplier return: original commercial document branch plus actual restock/dispatch branch where different.
- Expense/reimbursement and payroll: responsible operational branch or explicit allocation derived through approved HR mapping.
- Fixed asset: responsible branch/location; depreciation/disposal follows the approved allocation.
- Tax payment: taxpayer/legal-entity responsibility; add branch only where local tax rules or source transactions require it.

### 5.2 V1 reporting scope

V1 should offer:
- Branch-filtered P&L and income/expense analysis where journal lines have known branch.
- Branch stock quantity and valuation subledger reports.
- Branch cash/tender reporting derived from POS/Treasury sources and account attribution.
- An explicit “unassigned / legacy” bucket for old journal lines where branch cannot be reliably reconstructed.

Do not promise a complete branch Balance Sheet in V1. The existing Inventory Asset GL is organization-wide and normal internal stock transfers do not create journals. Branch stock valuation can be reported from the inventory subledger; a branch balance sheet needs a separately designed asset/liability attribution and reconciliation policy.

## 6. Tax and external identities

Internal branch code is not an external tax authority branch code. External seller registration data belongs in a provider/taxpayer mapping table keyed by taxpayer profile and operational branch. POS device serial/registration belongs to a register/device identity, not the branch.

For Egypt, keep the Egyptian Tax Authority's external branch identifier and registered address separate from Avuny branch.id/code. Verify current ETA eReceipt/eInvoice schemas and onboarding requirements before implementing any connector. Never invent a branch code or assume the branch's internal code is accepted by the tax authority.

## 7. UI and user experience

### 7.1 Context switchers

Keep these contexts separate:
- Organization switcher: which tenant/legal-entity books?
- App Mode switcher: which task workspace?
- Branch selector: which operating unit?
- Warehouse/location selector: where is stock handled?
- POS Register: which physical checkout station and active shift?

Global branch selector should appear only when the user has more than one authorized branch and the current page is branch-contextual. If a warehouse is selected, derive its branch; don't ask users to choose the same information twice.

### 7.2 Branch settings

Settings → Operational Branches:
- list/search branches; code, type, status and address;
- create/edit/deactivate with blocker preview;
- default branch configuration;
- assigned warehouses/default warehouse;
- assigned members and branch scope;
- POS registers and cash drawers;
- external tax registration mapping status.

### 7.3 Inventory

Inventory pages can filter by All authorized branches or one branch. Warehouse selection is filtered by the selected branch. Stock views support:
- summary by branch;
- breakdown by warehouse;
- detailed location and batch rows.

No virtual TRANSIT warehouse should appear as an ordinary pickable warehouse merely because a branch filter is selected. Transfer screens show source and destination branch, warehouse and transit state.

### 7.4 Cross-module operating context

Branch context is available across Sales, Purchasing, Inventory, AR/AP, Returns, Expenses, Payroll, Fixed Assets, Tax, Accounting reports and POS where the underlying workflow has branch meaning. Each module owns its attribution rules; a single branch selector must not force false single-branch ownership on multi-branch documents.

Sales/Purchasing documents inherit or allocate branch according to their source and fulfillment semantics. Treasury cashboxes/petty-cash funds may be branch-restricted; bank accounts may be shared. Customer/Vendor Payment allocations inherit branches from the invoices/bills they settle, even when one shared bank account pays or receives the money. HR work branches are not operational branches; Expenses/Payroll use an explicit mapping or allocation. POS register fixes the branch for the shift, but POS does not define the branch model.

## 8. Proposed data model

Conceptual names; do not generate migrations before P0 confirms existing naming, composite FK and membership conventions.

| Table/change | Purpose |
|---|---|
| operational_branches | Org-owned operating unit master |
| warehouses.branch_id | Exactly one branch for physical warehouse; null for system virtual warehouses |
| organization_user_branch_scopes | ALL / SELECTED member data scope |
| organization_user_branches | Explicit branch assignments for SELECTED scope |
| journal_entry_lines.branch_id | Optional dimension for newly attributed financial postings |
| business documents | Add branch_id snapshot only where deriving from current warehouse/register is not historically safe |
| payment_accounts | Optional branch association or assignment table for branch cashboxes; bank accounts may be shared |
| pos_registers.branch_id | Register's immutable branch |
| tax branch mapping | External taxpayer/provider branch identity kept separate |

Avoid adding branch_id to every inventory projection and movement line. Prefer a single derivation path through warehouse and immutable business document context.

## 9. Migration and backfill

Migration is an operational risk; it must be staged.

1. Preflight all organizations: current physical/virtual warehouses, stock balances, batches, open transfers, posted movement history, cost layers, reservations, open documents, warehouse default and user access.
2. Create one MAIN operational branch per organization, idempotently.
3. Assign existing physical warehouses to MAIN as an initial compatibility backfill. System virtual warehouses remain branch-neutral.
4. Produce a review report allowing an organization owner to map warehouses to actual branches before restrictive filters are enforced. Never infer store boundaries from warehouse addresses alone.
5. Change default warehouse uniqueness from organization-wide to branch-aware, while preserving an organization default branch/default warehouse compatibility path.
6. Backfill branch attribution on new/known source documents only where there is reliable evidence. Keep unknown legacy journal attribution null/unassigned; do not falsely claim historical precision.
7. Migrate member scopes with compatibility behavior that preserves existing authorized access until branch assignments have been explicitly reviewed. Do not start restrictive filtering before access report and tests pass.
8. Make branch assignment of a warehouse immutable once it has posted operational history. A physical relocation is implemented as a new warehouse and stock transfer.
9. Verify organization stock, branch aggregate stock, batch balances, transfer in-transit quantity, costing and accounting totals before enabling branch reports.
10. Roll out behind feature/API gates; retain a read-only compatibility path if rollback is needed.

No existing stock, batch or movement row should be deleted or rewritten. Any migration to journal line branch attribution must preserve the original posted journal values.

## 10. Acceptance criteria

- AC1: a new organization receives one MAIN branch and existing single-warehouse workflows remain unchanged.
- AC2: an organization can create a second branch without creating duplicate items, Parties or batches.
- AC3: a physical warehouse belongs to exactly one branch; system virtual warehouses remain branch-neutral.
- AC4: a branch may have multiple warehouses and may exist without a warehouse.
- AC5: location, stock projection and batch quantity branch are derived through the warehouse; no inconsistent duplicate branch can be stored.
- AC6: branch aggregate stock reconciles to location-level inventory totals.
- AC7: one batch master is shared across branch locations and recall/expiry reports show all branches.
- AC8: transfer between branches uses existing dispatch/receive/transit behavior and preserves FIFO lineage; WAC pool remains organization-wide.
- AC9: warehouse branch cannot be reassigned after posted stock/document use.
- AC10: ALL and SELECTED branch scopes are enforced on all protected API paths; no UI-only access.
- AC11: selected members do not automatically gain future branches; ALL members do.
- AC12: App Mode access, RBAC, product entitlements, branch scope and warehouse/register scope are tested independently.
- AC13: branch context filters pages without changing organization-level master data.
- AC14: branch P&L and stock reports reconcile to organization totals, including an explicit unassigned legacy bucket.
- AC15: no false branch Balance Sheet is published without a documented subledger/GL policy.
- AC16: operational branches do not mutate or replace hr_branches.
- AC17: tax external branch code and POS device serial are distinct from internal branch code.
- AC18: existing organizations retain access and stock continuity throughout migration.

## 11. Implementation tasks

See IMPLEMENTATION-PLAN.md. No implementation should start until the P0 policy, schema and migration review is complete.

## 12. Repository checks before implementation

- Read root and affected AGENTS.md files, including .agents/skills/rbac-permissions/SKILL.md.
- Inspect organization_users composite keys and owner/member semantics.
- Generate Drizzle migration diff before deciding names or constraints.
- Audit all warehouse creation/seed/default logic, virtual TRANSIT creation and existing warehouse documents.
- Trace every query over inventory_items, inventory_item_batches, stock movement lines, transfers, batches, reservations, cost layers and projections.
- Trace every operational document that requires branch attribution and every endpoint that exposes them.
- Audit inventory costing transfer and return implementation/tests; do not rely on one older spec alone.
- Audit journal entry reports and current organization currency limitations.
- Inventory and branch scope filter must be enforced in server repositories/services and tests.
- Preflight migration must be read-only before apply. Test legacy organization migration on a snapshot with real stock and transfer history.

## 13. Decisions to preserve

| ID | Decision | Default |
|---|---|---|
| BR-01 | Organization remains the tenant/accounting/legal-entity boundary | No new company/group ledger in V1 |
| BR-02 | Operational Branch is separate from HR Branch | Never repurpose hr_branches |
| BR-03 | Physical warehouse belongs to one operational branch | No shared physical warehouses |
| BR-04 | Location and stock branch is derived from warehouse | No duplicate branch on stock projections |
| BR-05 | Items, Parties and Batch masters remain org-wide | Same identity shared across branches |
| BR-06 | TRANSIT virtual warehouse is branch-neutral | Transfer document carries source/destination |
| BR-07 | WAC remains org-wide per item | No branch-specific WAC pool |
| BR-08 | Branch scope is separate from RBAC and mode access | Server enforcement |
| BR-09 | Existing warehouses backfill to MAIN first | Owner maps true branches after preflight |
| BR-10 | Used warehouse branch assignment is immutable | Move stock to a new warehouse |
| BR-11 | Branch financial dimension is initially reporting attribution | No separate charts; no unsupported full branch BS |
| BR-12 | Register and cashbox are associated with branch | POS shift cannot switch branch |
