# Test Plan — Operational Branches

Standard: docs/TESTING-PLAN.md section 4. Every acceptance criterion in SPEC.md §10 needs tests. Record actual test names and evidence in PROGRESS.md after implementation.

The enterprise-wide source attribution and security matrix is defined in [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md). Tests must verify each applicable domain, not only Inventory and POS.

## Acceptance criteria to tests

| AC / rules | Layer | Required test | Status |
|---|---|---|---|
| AC1 MAIN branch | Organization integration | New organization receives exactly one MAIN branch and default warehouse compatibility | [ ] |
| AC2 shared masters | Integration | Same item, party and batch identity can be used in several branches | [ ] |
| AC3, AC4 warehouse ownership | DB + service | Physical warehouse has one branch; one branch may own many; office branch may own none; virtual system warehouse stays null | [ ] |
| AC5 derived branch | DB + repository | Location/inventory/batch query derives branch through warehouse; inconsistent branch is not writable | [ ] |
| AC6 stock aggregation | Integration | Branch sums equal location-level onHand/reserved/on-order/in-transit projections | [ ] |
| AC7 batch | Integration | One batch master exists in multiple branch locations and recall shows all branches | [ ] |
| AC8 transfer/costing | Integration | Dispatch/receive between branches preserves batch and FIFO origin; WAC pool unchanged | [ ] |
| AC9 immutable warehouse owner | Service + DB integration | Reassign unused warehouse allowed only if policy permits; used warehouse branch reassignment rejected | [ ] |
| AC10 member scope | RBAC integration | ALL, SELECTED, empty SELECTED, unauthorized list/get/create/post all behave correctly | [ ] |
| AC11 future branches | Integration | SELECTED member does not see new branch; ALL member does | [ ] |
| AC12 separate security layers | RBAC/API integration | Mode visibility or entitlement does not bypass branch scope; branch scope does not grant resource action | [ ] |
| AC13 UI context | Web e2e | Switch branch, warehouse picker filters by branch, selected warehouse derives branch | [ ] |
| AC14 report reconciliation | Accounting/inventory integration | Branch values sum to org totals plus explicit unknown bucket | [ ] |
| AC15 no false BS | Report test | Branch BS is not presented unless all lines/subledgers can reconcile | [ ] |
| AC16 HR separation | Contract/DB integration | HR branch remains separate and employee HR assignment does not automatically grant operational access | [ ] |
| AC17 tax mapping | Integration | External branch code and register device ID are independent of internal branch code | [ ] |
| AC18 migration safety | Migration integration | Legacy warehouse, inventory, batch, transfer and user access remain intact | [ ] |

## Cross-module branch attribution and security matrix

| Domain | Required scenario | Assertions |
|---|---|---|
| Sales | Non-POS order/invoice, delivery from a warehouse and multi-branch commercial lines | Originating and fulfillment branches remain distinguishable; line attribution is immutable |
| Customer Payments / AR | One receipt settles invoices from several branches | Allocation branches are preserved; shared receiving account does not collapse them |
| Purchasing | Organization-wide purchase order, receipt into one branch and bill allocated to multiple branches | Buying/receiving/bill responsibility is explicit and not guessed |
| Vendor Payments / AP | One payment settles bills from several branches | Payment allocation preserves branch splits; shared paying bank is allowed |
| Inventory | Same-branch and cross-branch transfer, adjustment, return and transit | Endpoints derive source/destination branches; TRANSIT stays neutral |
| Expenses | Employee reimbursement and central expense | Responsible branch or explicit unassigned state; no inference from HR branch |
| Payroll | Employee working across branches during a payroll period | Approved operational-branch allocation is used; HR branch alone grants no access |
| Fixed Assets | Asset assigned to a branch and depreciated/disposed | Asset responsibility and GL allocation reconcile |
| Tax | Tax liability/remittance with an external tax branch identity | External tax code differs from internal branch ID; branch used only where required |
| POS | Register, shift and cash drawer | POS branch is a consumer of global branch and Financial Operations scope |
| Shared account and reports | Shared bank account activity across restricted branches | Aggregate/list/export/report paths do not leak unauthorized branch detail |

Documents spanning branches require allocation-aware authorization: test both permitted and denied member access and ensure hidden branch amounts cannot be inferred through totals or exports.

## Checklist

- [ ] Contract validation, locale en/ar parity and registry/action tests.
- [ ] Fresh database migration.
- [ ] Legacy organization migration with one physical warehouse.
- [ ] Legacy organization migration with multiple warehouses and open transfers.
- [ ] Data migration dry-run/read-only preflight test.
- [ ] Composite organization FK and cross-tenant tests for branches, warehouses and members.
- [ ] Warehouse default uniqueness by branch and organization default compatibility.
- [ ] Branch scope on every list/get/options/export/import and mutation route.
- [ ] Branch aggregation reconciles to inventory location records.
- [ ] FIFO and WAC transfer/cost regression.
- [ ] Accounting P&L and unknown legacy line handling.
- [ ] Web e2e, settings, branch selector, branch filter and RTL.
- [ ] Audit entries for create, update, deactivate, assignments and scope change.
- [ ] Generated API client, typecheck, lint and package tests.
