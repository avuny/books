# Operational Branches — Implementation Plan

Companion to SPEC.md v1.0. This is a cross-cutting foundation. Do not implement branches as a POS-only feature or combine every dependent module into one PR.

## 1. Execution rules

- Read root, contracts, db, server and web AGENTS.md files before each slice.
- Follow the six mandatory server service methods and existing closure-factory/repository conventions.
- Update the SPEC, PROGRESS, TEST-PLAN, docs/features/REGISTRY.md and touched module docs together.
- Do not change current warehouse/location/inventory semantics without a documented migration and regression suite.
- Branch visibility is never authorization by UI selector alone.
- Migration sequence must be checked against latest dev and production migration journal before implementation.

## 2. Dependency graph

    B0 Policy and repository preflight
          |
          v
    B1 Branch contracts and master
          |
          v
    B2 Warehouse ownership + MAIN migration
          |
          v
    B3 Branch member scope and server enforcement
          |
      +---+-------------------+
      |                       |
      v                       v
    B4 Inventory/transfers    B5 Accounting + document attribution
      |                       |
      +-----------+-----------+
                  |
                  v
             B6 Web Settings and branch context
                  |
                  v
             B7 POS / Treasury integration
                  |
                  v
             B8 Migration hardening and release

B4 and B5 may have parallel work owners only after B1-B3 contracts/schema/API are stable.

## 3. Phase plan

### B0 — Policy and repository preflight
- B0-01: confirm organization remains one legal entity/accounting boundary for V1.
- B0-02: audit hr_branches, organization_users and existing role/owner semantics.
- B0-03: inventory every physical/system virtual warehouse, default warehouse, location and dependent table.
- B0-04: map all document sources that must carry branch attribution.
- B0-05: audit POS registers and Treasury cash account requirements.
- B0-06: inspect current FIFO/WAC transfer code/tests and resolve any spec/code discrepancy.
- B0-07: define migration preflight report and legacy branch access policy.
Gate B0: signed policy matrix, schema diff proposal, read-only migration report design and test matrix.

### B1 — Operational Branch contracts and master
- Add operational-branch constants, errors, create/update/list/options DTOs and en/ar.
- Add operational_branch resource/actions and audit events to the module registry.
- Implement operational_branches table with org-scoped composite keys, code uniqueness, status and explicit soft-deactivation.
- Implement server service/repository/routes: create, update, delete/deactivate, listOptions, list, get.
- Add default branch initialization for new organizations.
Gate B1: contract and service tests, tenant isolation, seed initialization and registry audit tests.

### B2 — Warehouse ownership and legacy migration
- Add warehouses.branch_id for physical warehouses; keep virtual system warehouses branch-neutral.
- Backfill each existing organization with MAIN and assign existing physical warehouses to MAIN.
- Replace organization-wide default warehouse uniqueness with branch-aware default semantics; retain organization default compatibility.
- Validate every warehouse/location/document invariant and prevent reassignment once used.
- Provide read-only preflight output and an explicit owner mapping step for organizations with multiple actual branches.
Gate B2: migration test across fresh and legacy tenants, inventory counts unchanged, one default warehouse per stock-operating branch.

### B3 — Member branch scope and API enforcement
- Add ALL/SELECTED scope and explicit branch assignments for organization members.
- Add branch-scope resolver/port shared by affected modules.
- Add repository-level filters and service-level create/post validation to every branch-owned resource.
- Include listOptions and export/import paths; don't secure only list endpoints.
- Preserve owner full access and existing roles; run preflight before enabling restrictive SELECTED scope.
Gate B3: direct API cross-branch requests fail for every protected route; ALL and SELECTED semantics verified.

### B4 — Inventory, transfers and costing integration
- Make warehouse, location and stock pickers branch-aware.
- Add branch summary and detailed warehouse/location/batch reports using existing projection tables.
- Validate source/destination branch on inventory transfers; keep existing dispatch/receive/transit states.
- Preserve single TRANSIT warehouse and source/destination identity on the transfer document.
- Reconcile branch on-hand, reserved, on-order, in-transit, batch quantities, FIFO layers and WAC pool.
Gate B4: all existing stock and transfer tests pass; org totals equal branch aggregation plus permitted system/transit/legacy buckets.

### B5 — Accounting and operational document attribution
- Add line-level optional journal branch dimension after confirming reporting policy.
- Add branch attribution to source documents where it cannot be derived reliably at report time; snapshot branch at posting.
- Implement branch P&L and branch-aware cash/tender reporting; show unknown legacy attribution explicitly.
- Keep inventory asset GL organization-wide in V1 unless a separately approved reclassification model is specified.
- Do not add journals for internal same-entity stock transfers.
Gate B5: all journal totals and organization reports unchanged; branch reports reconcile and disclose unassigned legacy rows.

### B6 — Web settings and context
- Build Settings > Operational Branches list/details/create/edit/deactivate.
- Build branch selector in shared shell only when user has multiple authorized branches.
- Make warehouse selector depend on branch; when warehouse chosen, derive branch rather than asking twice.
- Add branch columns/filters to inventory and relevant documents.
- EN/AR parity, RTL, empty states, blocker preview and a11y.
Gate B6: e2e branch setup, member assignment, branch switch, inventory filter and permission-denied flow pass.

### B7 — POS and Treasury integration
- Bind each POS register to one operational branch and validate the default location.
- Bind cash drawer/payment account to register/branch; bank accounts may be shared.
- Add branch attribution to POS sales, shifts, Treasury vouchers and cashbook reports.
- POS cannot switch branch while a register shift is open.
Gate B7: POS and Treasury branch-scope/accounting reports reconcile.

### B8 — Migration hardening and release
- Run preflight on legacy org data and have owner mappings reviewed.
- Run stock/batch/cost/transfer/GL/branch-scope reconciliation in CI and staging.
- Roll out behind feature/API gates; monitor authorization denials and unmapped branch records.
- Update runbook, docs/features/REGISTRY.md, module todos and migration journal.
Gate B8: legacy stock and accounting remain unchanged, user access preserved and branch data scope secure.

## 4. Suggested PR boundaries

1. B0 read-only audit and owner decisions.
2. B1 branch contracts, table and service.
3. B2 warehouse ownership and MAIN migration.
4. B3 member scope/auth enforcement.
5. B4 inventory/transfer integration.
6. B5 accounting/document attribution.
7. B6 UI/context.
8. B7 POS/Treasury integration.
9. B8 release hardening.

Do not run B2 migration before preflight report and owner mapping policy are approved. Do not activate SELECTED member scope before all endpoints are covered.

## 5. Shared work dependencies

- POS: [POS implementation plan](../pos/IMPLEMENTATION-PLAN.md), phases P2/P3.
- Treasury: [Treasury implementation plan](../treasury/IMPLEMENTATION-PLAN.md), account and branch constraints.
- Inventory Transfer: existing two-step dispatch/receive workflow.
- Inventory Costing: WAC remains org-wide; FIFO transfer layers preserve lineage.
- Accounting: branch dimension is reporting attribution, not a new company ledger.

## 6. Done definition

Every phase has automated tests mapping acceptance criteria to behavior, migration verification on fresh and legacy data, RBAC and tenant-scope checks, report reconciliation, typecheck/lint/codegen evidence, localized copy and updated PROGRESS/REGISTRY documentation.
