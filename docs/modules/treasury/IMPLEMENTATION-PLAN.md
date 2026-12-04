# Treasury, Cash & Cash Flow — Implementation Plan

Companion to SPEC.md v1.0. Build around the current Accounting and Payment Account foundation. Do not create a second ledger or a generic replacement for AR/AP payments.

## 1. Execution rules

- Start with a source audit; no migrations before P0.
- Follow root/package AGENTS.md, Accounting posting conventions and module registry rules.
- All posted money movements use Accounting service with mapping keys/resolved eligible accounts.
- Use integer minor units, organization timezone and organization currency.
- Keep Customer Payment, Vendor Payment, POS, Payroll and Sales Return as source-domain owners.
- Add feature catalog keys only with actual API/service enforcement and tests.
- Update PROGRESS and tests in every PR.

## 2. Dependency graph

    T0 Repository/payment-flow audit
       |
       v
    T1 Complete feature.payment_accounts (existing feature)
       |
       v
    T2 Payment method country catalogue
       |
       v
    T3 Existing Sales/AP/POS settlement integration
       |
       v
    T4 Treasury Vouchers + Internal Transfers
       |
       +---------------------+
       |                     |
       v                     v
    T5 Petty cash / POS     T6 Bank & provider
       |                     reconciliation
       +----------+----------+
                  |
                  v
        T7 Cashbook, position, IAS 7
                  |
                  v
        T8 Forecast, provider integrations and release hardening

Operational Branches B1-B3 are required before branch-specific payment account/register scope is enabled.

## 3. Phases

### T0 — Repository and accounting audit
- T0-01: inspect Payment Account schema/service/API and feature gate.
- T0-02: map default adapter wiring for all money-in/out events.
- T0-03: audit method enums, PostgreSQL enum constraints and all UI/API use of cash/bank.
- T0-04: map Sales direct settlement, Sales Returns/refunds, POS card clearing, Vendor Payments and future Payroll.
- T0-05: confirm organization currency, accounting period, journal source uniqueness and reversal invariants.
- T0-06: define accountant-approved cash/cash-equivalent/clearing policy.
Gate T0: code map, gap list, accounting matrix and migration proposal reviewed.

### T1 — Finish Cash & Bank Accounts
- Complete Payment Account setup and defaults UX.
- Verify one Payment Account per ledger account and eligibility rules.
- Ensure default receipt/payment adapter is wired in every supported customer/supplier payment path.
- Add direct Sales Invoice settlement account support and appropriate sales-return/refund support when return workflow exists.
- Add robust tests for feature on/off, defaults, explicit selection, kind mismatch, legacy drafts and posted immutability.
- Branch availability is deferred until Operational Branches B3.
Gate T1: feature off remains exact legacy behavior; feature on resolves correct account in every implemented supported flow.

### T2 — Payment Method catalogue and country packs
- Define contracts-owned method family registry and stable string keys.
- Define country method packs, localized label data and supported channel/direction.
- Add organization_payment_methods configuration and Settings UI.
- Add per-method reference, confirmation and settlement-account requirements.
- Separate method and provider connection records.
- Migrate old cash/bank rows/enum values to stable legacy keys without altering historical documents.
Gate T2: organization may enable custom/suggested methods without a DB enum migration; disabled methods cannot be used for new transactions.

### T3 — Integrate existing money flows
- Customer Payment and Vendor Payment accept stable method key and validated settlement account.
- Direct Sales Invoice settlements use a resolved receipt account and method.
- Sales Return refund waits for approved Sales Return and payment refund workflow.
- POS uses the same Treasury method resolver; keep current CASH/CARD compatibility during migration.
- Map card/processor tender to clearing account when settlement is not immediately in a bank.
- Preserve service transaction, idempotency, source uniqueness and reversal behavior.
Gate T3: all current Customer/Vendor/Sales/POS accounting journal tests reconcile to the selected accounts.

### T4 — Treasury Vouchers and Internal Transfers
- Add contracts/resources/errors/locales and Treasury Voucher/Transfer tables.
- Receipt/Payment voucher for non-AR/AP movement with controlled category/accounting purpose.
- Internal transfer between eligible Payment Accounts.
- Create/post/reverse, numbering, audit and attachment references.
- Enforce no duplicate AR/AP or payroll source document.
- Add cash top-up, cash deposit/withdrawal and petty cash movements.
Gate T4: each source type posts once, reverses safely, and balances to GL.

### T5 — Petty Cash and POS drawer integration
- Cash fund configuration with responsible custodian/branch and permitted accounts.
- Cash advance/replenishment and expense voucher workflow as agreed with HR Expenses.
- Link POS shift movements to Treasury transfers/vouchers.
- Expected cash vs count and variance approval.
Gate T5: cash drawer/petty cash balances reconcile to GL and source documents by branch.

### T6 — Bank statement and provider reconciliation
- Import CSV/OFX or explicitly supported bank format with preview and validation.
- Create statement import/line tables with stable dedupe key and file hash.
- Matching engine for exact, partial and one-to-many matches.
- Bank fees, interest, failed/returned transfers and unknown movements use controlled vouchers.
- Provider settlement batch: gross, fees, refunds/chargebacks, net deposit, bank linkage.
- Do not overload generic inventory reconciliation tables.
Gate T6: statement and provider batch balances reconcile with GL and no duplicate documents/journals.

### T7 — Cashbook, cash position and formal cash flow
- Cashbook and running balance derived from posted journal lines.
- Cash position separates physical cash/demand deposits, confirmed cash equivalents, clearing and restricted balances.
- IAS 7 Statement of Cash Flows with explicit cash-equivalent policy and operating/investing/financing mapping.
- Start direct/indirect operating presentation only when source mapping is accountant-approved.
- Reconcile opening/closing cash with Balance Sheet; exclude internal cash-equivalent transfers.
Gate T7: formal report balances to Balance Sheet and unmapped movements are surfaced.

### T8 — Forecast, providers and hardening
- Cash forecasting with AR/AP, payroll, scheduled expense, commitments and budgets.
- Provider-specific connectors only after current API, onboarding, credentials, country availability, fees and refund semantics are verified.
- Secure credential storage and webhook signature verification.
- Failure/retry/replay runbook, background reconciliation jobs, audit and monitoring.
- Plan/feature and role regression, EN/AR, RTL, performance and production smoke.
Gate T8: provider failure and manual statement recovery drills pass.

## 4. Suggested PR boundaries

1. T0 docs/audit only.
2. T1 existing Payment Account completion.
3. T2 payment method catalogue and settings.
4. T3 source payment integration.
5. T4 voucher and transfer backend.
6. T5 petty cash/POS shift integration.
7. T6 bank/provider reconciliation.
8. T7 financial reports.
9. T8 forecast and verified provider connectors.

Do not change journal templates and customer/vendor payment contracts in the same PR as a broad UI rewrite. Rebase each migration on current dev and verify the migration journal.

## 5. Done definition

Each phase must have explicit AC-to-test mapping, balanced journal and source reconciliation, immutable posted history, no duplicate source postings, RBAC/branch checks, en/ar parity, clean codegen/typecheck/lint and evidence in PROGRESS.
