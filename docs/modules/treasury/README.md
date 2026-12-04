# Financial Operations & Treasury

Financial Operations is a shared ERP foundation. It supports every business flow that receives, holds, transfers, pays or reconciles money: Sales/AR, Purchasing/AP, customer and vendor payments, Sales Returns, Expenses, Payroll, Fixed Assets, Tax and POS.

Treasury is the part of this foundation responsible for operational funds, accounts, payment methods, transfers, petty cash, provider/bank evidence and cash visibility. It is not the General Ledger, not a replacement for domain-owned payment documents and not a POS-only capability.

## Read in this order

1. [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md) for system-wide ownership, settlement integration matrix, branch allocation and financial architecture.
2. [SPEC.md](./SPEC.md) for domain definitions, accounting rules, payment method design, country configuration, data model and reporting.
3. [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md) for the cross-system implementation sequence.
4. [PROGRESS.md](./PROGRESS.md) for verified Payment Account/Accounting foundations and remaining gaps.
5. [TEST-PLAN.md](./TEST-PLAN.md) for accounting, settlement and reconciliation tests.

## Boundaries

- Core Cash/Bank settlement and correct source-document accounting are foundational, not an optional POS add-on.
- Accounting General Ledger remains the financial source of truth; Treasury is not a second ledger.
- Customer Payment, Vendor Payment, Sales Return, Expense, Payroll, Asset and Tax modules retain ownership of their business obligations and allocations.
- Treasury supplies common Payment Account/Payment Method resolution, fund-control workflows, generic vouchers only for events with no other domain owner, internal transfers and external reconciliation evidence.
- Shared bank accounts may serve multiple branches; branch cashboxes may be branch-restricted. Account availability is distinct from branch attribution.
- POS drawers are one use case for shared accounts and shift controls, not the organizing principle for the domain.
- Existing `feature.payment_accounts` behavior is a repository compatibility fact. The implementation must explicitly decide whether it remains an advanced entitlement or moves into the base financial foundation; it must not create competing payment models.

## Contributor workflow

Implementation work is assigned through [Financial Operations tracker #655](https://github.com/avuny/books/issues/655). Read [Work Tracking](../../WORK-TRACKING.md) before claiming, resuming or closing an issue.

**Status:** proposed cross-system baseline. Avuny already has a Chart of Accounts, Customer/Vendor Payments, Payment Account table/service and the `feature.payment_accounts` direction. The unified settlement boundary, broader payment-method model, general Treasury workflows and reconciliation/reporting are not complete.
