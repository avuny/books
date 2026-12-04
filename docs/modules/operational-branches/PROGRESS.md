# PROGRESS — Operational Branches

| | |
|---|---|
| Spec | [SPEC.md](./SPEC.md) v1.0 · 2026-12-04 |
| Plan | [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) |
| Tests | [TEST-PLAN.md](./TEST-PLAN.md) |
| Last updated | 2026-12-04 |
| Status | Planned; read-only repository baseline verified |
| Current phase | B0 — policy and repository preflight |
| Tasks done | 3 / 48 (read-only discovery only) |
| Gates passed | 0 / 9 |

## How to resume

Read root and relevant package/app AGENTS.md files, then SPEC sections 0-3 and the current implementation-plan phase. Continue at Next action. A checkbox requires source/test evidence. Keep HR branch and Operational Branch separate.

## Next action

> B0-04: complete the document-to-branch attribution matrix for Sales, deliveries/invoices/returns, Purchasing/receipts/bills, AR/AP allocations and payments, Inventory, Expenses, Payroll, Fixed Assets, Tax, POS and journal lines. Distinguish header, line, fulfillment and payment-allocation branch.

## Enterprise-wide scope

Operational Branches is an organization-wide operating dimension. Its implementation must cover Sales, Purchasing, Inventory, AR/AP payments, Returns, Expenses, Payroll, Fixed Assets, Tax, Accounting reports and POS. POS is a downstream consumer, not a dependency or owner. The cross-module source-of-truth matrix is defined in [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md).

## Verified repository baseline

| Finding | Evidence |
|---|---|
| hr_branches exists but is HR-only | packages/db/src/schema/hr/hr-branches.ts explicitly says HR-only work units and not warehouse replacement |
| Warehouses do not have branch_id | packages/db/src/schema/warehouse/warehouse.ts |
| First physical warehouse is org default; TRANSIT is system virtual | warehouse schema/service and inventory transfer docs |
| Location belongs to one warehouse | warehouse location composite FK in warehouse.ts |
| Inventory item balance is location-level | packages/db/src/schema/inventory/inventory-item.ts |
| Batch master belongs to org + item and has no quantity/cost | packages/db/src/schema/inventory/batch.ts |
| Stock movement line stores from/to location endpoints | packages/db/src/schema/inventory/stock-movement.ts |
| Inventory Transfer owns source and destination warehouses | packages/db/src/schema/inventory/inventory-transfer.ts |
| FIFO is location/batch sensitive; WAC pool is org-wide per item | docs/modules/inventory-costing/SPEC.md |
| Journal lines have no branch dimension today | packages/db/src/schema/accounting/journal-entries.ts |
| POS currently has no register/branch context | packages/db/src/schema/sales/pos-sale.ts and pos-sale service |

## Status board

| Phase | Title | Gate | Status |
|---|---|---|---|
| B0 | Policy and repository preflight | Owner policy + migration preflight approved | [~] |
| B1 | Branch contracts and master | Service/registry tests pass | [ ] |
| B2 | Warehouse ownership and MAIN migration | Stock remains unchanged | [ ] |
| B3 | Member branch scope and API enforcement | Cross-branch API tests pass | [ ] |
| B4 | Inventory/transfers/costing | Stock/cost reconciliation passes | [ ] |
| B5 | Accounting/document attribution | Branch reports reconcile | [ ] |
| B6 | Web Settings and context | Web e2e/RTL tests pass | [ ] |
| B7 | POS/Treasury integration | Register/cash branch scope passes | [ ] |
| B8 | Migration hardening and release | Legacy migration/access check signed | [ ] |

## B0 tasks

| ID | Task | Done when | Status |
|---|---|---|---|
| B0-01 | Define Organization versus legal entity versus branch | V1 assumption stated and owner-reviewed | [x] |
| B0-02 | Audit HR branch and warehouse distinction | Exact schema facts recorded in SPEC §2 | [x] |
| B0-03 | Audit location-level inventory, batch, movement and costing baseline | Exact source paths and non-duplication rules recorded | [x] |
| B0-04 | Build source-document branch attribution matrix | Each transaction type has authoritative branch source | [ ] |
| B0-05 | Audit member/access scope and role semantics | organization_users + RBAC plan recorded | [ ] |
| B0-06 | Audit POS/Treasury cash account requirements | Register and payment-account relationship recorded | [ ] |
| B0-07 | Reconcile inventory transfer/costing code with specs | FIFO and WAC paths evidenced by tests | [ ] |
| B0-08 | Define read-only legacy preflight and access compatibility policy | Report and rollback plan approved | [ ] |

## Decision log

| ID | Decision | Status | Reason |
|---|---|---|---|
| BR-01 | Operational Branch is separate from hr_branches | Baseline | HR schema explicitly says HR-only |
| BR-02 | One physical warehouse belongs to one operational branch | Proposed | Avoid shared warehouse ownership ambiguity |
| BR-03 | Warehouse/location determines stock branch | Proposed | Preserve location-level inventory model |
| BR-04 | Batch master is shared across branches | Baseline | Batch belongs to org/item, quantities live at locations |
| BR-05 | TRANSIT remains org-wide and branch-neutral | Proposed | Transfer document has source/destination ownership |
| BR-06 | WAC stays organization-wide per item | Baseline | Preserve current costing policy |
| BR-07 | Branch scope is separate from RBAC, entitlement and mode access | Proposed | Distinct security questions |
| BR-08 | Existing physical warehouses backfill to MAIN before remapping | Proposed | Preserve all existing inventory and routes |
| BR-09 | Warehouse branch ownership becomes immutable after use | Proposed | Do not rewrite historical attribution |
| BR-10 | Existing unknown journal attribution remains unassigned | Proposed | Do not fabricate historical branch dimensions |

## Deviations

None.

## Verification log

| Date | Scope | Evidence | Result |
|---|---|---|---|
| 2026-12-04 | HR and Warehouse | Read-only inspection of hr-branches.ts, warehouse.ts and org-structure contracts | HR branch is not suitable as operational branch |
| 2026-12-04 | Inventory baseline | Read-only inspection of inventory item, batch, stock movement, transfer and costing specs | Location-based stock design can derive branch through warehouse |
| 2026-12-04 | Accounting / POS | Read-only inspection of journal line schema and pos-sale schema/services | No branch dimension or register/branch context exists |
| 2026-12-04 | Documentation | SPEC, plan, progress and test plan authored | Documentation only; no code/schema/API or tests changed |
