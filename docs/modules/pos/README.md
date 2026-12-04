# POS workspace

Avuny's cashier workspace and retail point-of-sale operating model. POS is a channel/workspace over shared ERP capabilities, not an independent finance, inventory or branch subsystem.

## Read in this order

1. [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md) for the global branch and financial architecture that POS consumes.
2. [SPEC.md](./SPEC.md) for product behavior, domain boundaries, register and shift model, permissions, accounting/inventory effects and acceptance criteria.
3. [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) for dependency-ordered implementation slices.
4. [PROGRESS.md](./PROGRESS.md) for verified repository baseline, decisions and the next action.
5. [TEST-PLAN.md](./TEST-PLAN.md) for required tests and release gates.

## Important boundaries

- POS owns cashier UX, register assignment, shift lifecycle and POS-specific orchestration/context.
- Sales Orders, Deliveries, Invoices, Returns and Customer Payments remain canonical business documents.
- Inventory, costing and accounting remain owned by their respective domains.
- Operational Branches is a global organization dimension used by all relevant business modules. A POS Register is assigned to a branch; POS does not define branch semantics.
- Financial Operations owns the shared account/method/settlement capabilities. POS uses the same services as Sales, Purchasing, Expenses, Payroll and Tax; it does not create its own money model.
- App Mode navigation is separate from POS business authorization. See [App Modes](../app-modes/SPEC.md).

## Contributor workflow

Implementation work is assigned through [POS tracker #656](https://github.com/avuny/books/issues/656). Read [Work Tracking](../../WORK-TRACKING.md) before claiming, resuming or closing an issue.

**Status:** proposed product and technical baseline. The existing quick-sale backend is present; register, shift, cashier-control and complete retail terminal capabilities are not yet complete.
