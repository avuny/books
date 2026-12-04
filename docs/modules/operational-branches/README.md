# Operational Branches

The organization-level operating-unit model that connects physical operations, user data scope, POS registers and branch reporting.

## Read in this order

1. [SPEC.md](./SPEC.md) for branch ownership, warehouse/location relationship, inventory/costing, accounting, user scope, UI and migration rules.
2. [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) for dependency-ordered implementation slices.
3. [PROGRESS.md](./PROGRESS.md) for current repository facts and next action.
4. [TEST-PLAN.md](./TEST-PLAN.md) for invariants and regression coverage.

## Critical distinction

This is not the existing HR branch concept. The current hr_branches table is an HR work unit for employee assignment and explicitly does not replace warehouses. Operational Branches is a separate organization-wide concept for stores, distribution centers and other operating units.

**Status:** proposed; no operational branch schema or application behavior is implemented today.
