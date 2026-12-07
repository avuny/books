# Operational Branches — Implementation Plan

Companion to SPEC.md v1.0 and [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md). Operational Branches is a cross-cutting organization foundation. It must be implemented for all applicable ERP domains; POS is one later consumer, not the purpose of the branch model.

## 1. Execution rules

- Read root, contracts, db, server and web AGENTS.md files before each slice.
- Follow the six mandatory server service methods and existing closure-factory/repository conventions.
- Update the SPEC, PROGRESS, TEST-PLAN, docs/features/REGISTRY.md and affected domain specs together.
- Do not change current warehouse/location/inventory semantics without a documented migration and regression suite.
- Branch visibility is never authorization by UI selector alone.
- Define branch attribution per source document; do not use one generic "copy branch_id to every table" migration.
- Keep branch attribution, branch member scope, RBAC, entitlement, App Mode, warehouse scope and payment-account availability as distinct controls.
- Migration sequence must be checked against latest dev and production migration journal before implementation.

## 2. Dependency graph

```text
B0 Enterprise-wide attribution / policy / repository preflight
 |
 v
B1 Operational Branch contracts + organization master + MAIN
 |
 v
B2 Physical Warehouse ownership + legacy migration
 |
 v
B3 Member branch scope + shared server enforcement
 |
 +--> B4 Inventory / warehouse / transfer / costing integration
 |
 +--> B5 Source-document + accounting attribution across ERP
 |      Sales / orders / deliveries / invoices / returns
 |      Purchasing / receipts / bills / supplier returns
 |      AR/AP allocations and customer/vendor payments
 |      Expenses / reimbursements / payroll allocations
 |      Fixed assets / tax obligations where applicable
 |      GL journal dimensions and branch reporting
 |
 +--> B6 Shared shell context + branch-aware screens in all domains
 |
 +--> B7 Shared Financial Operations + cash-account scope
 |      and POS register/shift as one branch-bound consumer
 |
 v
B8 Cross-module migration, security, reconciliation and release
```

B4-B7 may have parallel owners only after B1-B3 contracts/schema/API are stable. No phase depends on POS existing. A one-branch organization must continue to work as a normal organization.

## 3. Phase plan

### B0 — Enterprise policy and repository preflight

- B0-01: confirm Organization remains one legal-entity/accounting boundary for V1.
- B0-02: audit hr_branches, organization_users and existing role/owner semantics.
- B0-03: inventory every physical/system virtual warehouse, default warehouse, location and dependent table.
- B0-04: create the cross-module document-to-branch attribution matrix for Sales, Purchasing, inventory, AR/AP payments, returns, expenses, payroll, assets, tax, POS and journal lines.
- B0-05: distinguish document header branch, line branch, source allocation branch, fulfillment warehouse branch and payment-account availability.
- B0-06: audit member access scope and API coverage for every module that lists, reads, writes, posts, reverses, exports or reports branch-owned data.
- B0-07: inspect Treasury account scope and shared-bank versus branch-cashbox cases.
- B0-08: inspect current FIFO/WAC transfer code/tests and resolve any spec/code discrepancy.
- B0-09: define read-only legacy migration preflight, historical attribution and access compatibility policy.
**Gate B0:** signed enterprise-wide attribution/security matrix, schema diff proposal, read-only migration report design and cross-domain test matrix.

### B1 — Operational Branch contracts and master

- Add operational-branch constants, errors, create/update/list/options DTOs and en/ar.
- Add operational_branch resource/actions and audit events to the module registry.
- Implement operational_branches table with org-scoped composite keys, code uniqueness, status and explicit soft-deactivation.
- Implement server service/repository/routes: create, update, delete/deactivate, listOptions, list, get.
- Add idempotent default MAIN branch initialization for new organizations.
- Keep initial one-branch organizations backward compatible and avoid forcing extra configuration.
**Gate B1:** contract and service tests, tenant isolation, seed initialization and registry audit tests.

### B2 — Warehouse ownership and legacy migration

- Add warehouses.branch_id for physical warehouses; keep virtual system warehouses branch-neutral.
- Backfill each existing organization with MAIN and assign existing physical warehouses to MAIN.
- Replace organization-wide default warehouse uniqueness with branch-aware default semantics; retain organization default compatibility.
- Validate every warehouse/location/document invariant and prevent reassignment once used.
- Provide read-only preflight output and an explicit owner mapping step for organizations with multiple actual branches.
- Do not infer branch from a warehouse address or existing HR branch without explicit owner mapping.
**Gate B2:** migration test across fresh and legacy tenants, inventory counts unchanged, one default warehouse per stock-operating branch.

### B3 — Member branch scope and shared server enforcement

- Add ALL/SELECTED scope and explicit branch assignments for organization members.
- Add one reusable branch-scope resolver/port that affected source modules call.
- Cover every list/get/options/create/update/post/reverse/report/export/import path for branch-owned resources.
- Enforce scope at repository/service boundaries; do not secure only the UI or list routes.
- Define allocation-aware access for documents spanning multiple branches and avoid leaking hidden branch data through totals.
- Preserve owner full access and current roles; run preflight before enabling restrictive SELECTED scope.
**Gate B3:** direct API cross-branch requests fail for every protected resource; ALL/SELECTED semantics, multi-branch document access and aggregate isolation are tested.

### B4 — Inventory, warehouses, transfers and costing integration

- Make warehouse, location and stock pickers branch-aware in Inventory, Sales Delivery, Purchasing Receipt and relevant source workflows.
- Add branch summary and detailed warehouse/location/batch reports using existing projection tables.
- Validate source/destination branch on inventory transfers; keep existing dispatch/receive/transit states.
- Preserve single TRANSIT warehouse and source/destination identity on the transfer document.
- Reconcile branch on-hand, reserved, on-order, in-transit, batch quantities, FIFO layers and WAC pool.
- Preserve one organization-wide item/batch master and current costing policy.
**Gate B4:** stock/transfer/cost tests pass; organization totals equal branch aggregation plus permitted system/transit/legacy buckets.

### B5 — Sales, purchasing, subledger and accounting attribution

- Define immutable branch attribution on Sales Orders/quotations, Deliveries, Invoices and Sales Returns according to originating responsibility and fulfillment.
- Define purchasing/receiving branch on Purchase Orders, Receipts, Vendor Bills and Supplier Returns; allow organization-level buying with explicit receiving allocations where needed.
- Preserve branch on AR/AP settlement allocations; a payment settling several branch documents must retain allocation breakdown instead of being forced to one branch.
- Define employee expense/reimbursement and payroll branch allocations with HR; HR work branch must be explicitly mapped to operational branch and is not equivalent by default.
- Define Fixed Asset responsible branch/location and depreciation/disposal attribution.
- Define Tax branch mapping only where the jurisdiction/source transaction requires it; external tax branch codes remain separate identifiers.
- Add line-level optional journal branch dimension after confirming Accounting/reporting policy; source business allocation owns the value.
- Snapshot branch at posting where derivation from mutable warehouse/register/member state would not be historically safe.
- Implement branch-aware P&L/operational reports; disclose unassigned legacy amounts.
- Keep inventory asset GL organization-wide in V1 unless a separately approved subledger allocation model is specified.
**Gate B5:** every implemented source domain has source-to-branch-to-journal evidence; organization journal totals remain unchanged and branch reports reconcile with explicit unknown/unassigned buckets.

### B6 — Shared shell context and domain UI

- Build Settings > Operational Branches list/details/create/edit/deactivate, default branch and blocker preview.
- Build branch selector/context in the shared organization shell, separate from organization and App Mode switchers.
- Show branch context on Sales, Purchasing, Inventory, Accounting reports, Expenses, Assets, Tax and POS when relevant.
- Add branch columns/filters to relevant document lists/details and reports; hide branch controls on organization-wide/shared master data unless that module has an explicit branch-specific extension.
- Make warehouse/location pickers depend on branch; when a warehouse is selected, derive branch instead of asking twice.
- EN/AR parity, RTL, empty states, branch assignment, blocker preview and accessibility.
- **Scope boundary (owner-confirmed 2026-12-07, [#665](https://github.com/avuny/books/issues/665)):** B1 owns branch contracts, schema, services and API routes; B6 owns the Settings screens, the branch context selector and branch-aware UI filters and context. `hr_branches` is never reused or modified.
- **Plan of record:** [B6-UX-INTEGRATION-MATRIX.md](./B6-UX-INTEGRATION-MATRIX.md) records the selector behaviour, the planned B1 surface B6 consumes, the module-by-module seam matrix and the AC13 test plan. Route names there are B1 plans, not contracts.
**Gate B6:** e2e branch setup, member assignment, cross-module branch switch/filter, report and permission-denied flows pass.

### B7 — Treasury, payment-account and POS integration

- Integrate branch availability on Payment Accounts: organization-wide/shared, one branch or selected branches.
- A branch cashbox/petty cash fund can be branch-bound; shared bank accounts may serve several authorized branches.
- Preserve source document branch allocations when one shared account settles invoices/bills belonging to several branches.
- Integrate Treasury vouchers, internal transfers, cashbook and branch filters without inventing a branch for shared account activity.
- Bind each POS register to one operational branch and validate its default stock location and drawer account scope.
- POS shifts snapshot register branch; POS cannot switch branch while a shift is open.
- Ensure non-POS flows use the same branch resolver, Payment Account eligibility and Financial Operations contracts.
**Gate B7:** payment-account visibility, multi-branch settlement, cash/GL attribution and POS register/shift tests reconcile.

### B8 — Migration hardening and release

- Run preflight on legacy org data and have owner mappings reviewed.
- Run stock/batch/cost/transfer/source-document/GL/branch-scope reconciliation in CI and staging.
- Run isolation tests for multi-branch documents, shared bank accounts, branch aggregates, exports and all authorized APIs.
- Roll out behind feature/API gates; monitor authorization denials and unmapped branch records.
- Update runbook, docs/features/REGISTRY.md, module todos and migration journal.
**Gate B8:** legacy stock and accounting remain unchanged, user access is preserved, every integrated domain has evidence and branch data scope is secure.

## 4. Suggested PR boundaries

1. B0 enterprise audit and owner decisions.
2. B1 branch contracts, table and service.
3. B2 warehouse ownership and MAIN migration.
4. B3 shared member scope and API enforcement.
5. B4 inventory/transfer integration.
6. B5 bounded source-document and accounting attribution slices (Sales, Purchasing, AR/AP, HR/Expenses/Payroll, Assets/Tax).
7. B6 shared shell and domain UI integrations.
8. B7 Treasury account-scope and POS register/shift integration.
9. B8 release hardening.

Do not run B2 migration before preflight report and owner mapping policy are approved. Do not activate SELECTED member scope before all targeted endpoints are covered. No B7 POS work is a prerequisite for B1-B6 branch foundations.

## 5. Shared work dependencies

- [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md): global ownership, branch matrix and financial integration contract.
- [Treasury / Financial Operations](../treasury/IMPLEMENTATION-PLAN.md): shared account resolver and account-branch availability; POS is one client.
- [POS](../pos/IMPLEMENTATION-PLAN.md): register and shift consume branch scope; POS does not own it.
- Inventory Transfer: existing two-step dispatch/receive workflow.
- Inventory Costing: WAC remains org-wide; FIFO transfer layers preserve lineage.
- Accounting: branch dimension is reporting attribution within the organization ledger, not a separate company ledger.
- HR: employee work assignment is not operational branch permission; use explicit mapping/allocation.

## 6. Done definition

Every phase has automated tests mapping acceptance criteria to behavior, migration verification on fresh and legacy data, RBAC and tenant-scope checks across all targeted modules, report reconciliation, typecheck/lint/codegen evidence, localized copy and updated PROGRESS/REGISTRY documentation.
