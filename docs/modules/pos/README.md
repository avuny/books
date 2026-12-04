# POS workspace

Avuny's cashier workspace and retail point-of-sale operating model.

## Read in this order

1. [SPEC.md](./SPEC.md) for product behavior, domain boundaries, register and shift model, permissions, accounting/inventory effects and acceptance criteria.
2. [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) for dependency-ordered implementation slices.
3. [PROGRESS.md](./PROGRESS.md) for verified repository baseline, decisions and the next action.
4. [TEST-PLAN.md](./TEST-PLAN.md) for required tests and release gates.

## Important boundaries

- This is a specialized cashier workspace built on the existing pos-sale orchestration.
- It does not create a second sales, inventory, payment or accounting ledger.
- Operational branches are defined in [Operational Branches](../operational-branches/README.md).
- Cash accounts, tenders, clearing and cash management are defined in [Treasury](../treasury/README.md).
- App Mode navigation remains separate from POS business authorization. See [App Modes](../app-modes/SPEC.md).

**Status:** proposed product and technical baseline. The existing quick-sale backend is present; register, shift, cashier-control and complete retail terminal capabilities are not yet complete.
