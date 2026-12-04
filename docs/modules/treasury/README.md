# Treasury, Cash & Cash Flow

The optional operational capability for controlling company funds across cashboxes, bank accounts, payment methods, providers, transfers, petty cash, reconciliation and cash flow.

## Read in this order

1. [SPEC.md](./SPEC.md) for domain definitions, accounting rules, payment method design, country configuration, data model and reporting.
2. [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) for the staged integration plan.
3. [PROGRESS.md](./PROGRESS.md) for verified existing Payment Account/Accounting foundations and remaining gaps.
4. [TEST-PLAN.md](./TEST-PLAN.md) for accounting, settlement and reconciliation tests.

## Boundaries

- Accounting General Ledger remains the financial source of truth; Treasury is not a second ledger.
- Existing Customer Payment and Vendor Payment documents remain the owners of AR/AP settlement.
- Existing Cash & Bank Accounts feature is preserved and completed; Treasury management is an optional next capability.
- POS register cash drawers are Treasury accounts with a POS shift control layer.
- Operational Branches define branch ownership; warehouses are not cash accounts.

**Status:** proposed Treasury baseline. Avuny already has a Chart of Accounts, Customer/Vendor Payments, a Payment Accounts table/service and the optional feature.payment_accounts direction. The general-purpose Treasury, payment method catalogue, transfer, bank reconciliation and cash flow reporting are not complete.
