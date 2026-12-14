# Operational Branches

Operational Branches is the organization-wide operating-unit model for the entire ERP. It applies across Sales, Purchasing, Inventory, Accounting, Expenses, Payroll, Assets, Tax and POS. It is not a POS feature or an HR work-unit alias.

## Read in this order

1. [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md) for the cross-module operating and financial architecture, source-of-truth matrix and implementation order.
2. [SPEC.md](./SPEC.md) for branch ownership, warehouse/location relationship, inventory/costing, accounting, member scope, UI and migration rules.
3. [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) for dependency-ordered implementation slices.
4. [PROGRESS.md](./PROGRESS.md) for current repository facts and next action.
5. [TEST-PLAN.md](./TEST-PLAN.md) for invariants and regression coverage.

## Domain boundaries

- An Operational Branch is a global operating dimension within one Organization/legal-entity book.
- A physical Warehouse belongs to one Operational Branch; locations and stock projections derive branch through the warehouse.
- Sales, purchasing, payments, expenses, payroll, assets, tax and accounting documents carry or derive branch attribution according to their source-domain rules.
- Branch member scope is server-enforced across all branch-owned APIs and reports. A branch selector is context, never authorization.
- POS registers are assigned to a branch, but POS does not own or define Branches.
- The existing `hr_branches` table remains an HR work-unit model and is not reused.

## Contributor workflow

Implementation work is assigned through [Operational Branches tracker #654](https://github.com/avuny/books/issues/654). Read [Work Tracking](../../WORK-TRACKING.md) before claiming, resuming or closing an issue.

**Status:** proposed; no operational branch schema or application behavior is implemented today.
