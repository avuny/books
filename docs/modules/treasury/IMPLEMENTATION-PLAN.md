# Financial Operations & Treasury — Implementation Plan

Companion to SPEC.md v1.0 and [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md). Build one reusable financial capability for the whole ERP. POS is one consumer, not the anchor for the plan. Do not create a second ledger or a generic replacement for AR/AP, expense, payroll, tax or asset source documents.

## 1. Execution rules

- Start with a source audit across every domain that receives, holds, transfers, pays or reconciles money; no migrations before T0.
- Follow root/package AGENTS.md, Accounting posting conventions and module registry rules.
- General Ledger remains authoritative; every posted money movement must be source-unique, balanced and reversible through the owning lifecycle.
- Use integer minor units, organization timezone and organization currency under current repository constraints.
- Preserve source-domain ownership: Sales/AR, Purchasing/AP, Sales Return, Expenses, Payroll, Fixed Assets, Tax and POS own their business events and allocations.
- Financial Operations owns shared Payment Account and Payment Method resolution, fund controls, generic non-domain vouchers, transfers and external settlement evidence.
- Branch is an organization-wide attribution and access dimension. Account availability/scope is not the same as the branch that owns the source transaction.
- Add feature catalog keys only with actual API/service enforcement and tests. Explicitly decide how the existing feature.payment_accounts compatibility behavior evolves; never silently bypass it.
- Update PROGRESS, tests, module specs and package TODO files in every PR.

## 2. Dependency graph

```text
F0 Cross-domain source / payment / accounting audit
 |
 v
F1 Shared settlement contracts + Payment Account compatibility strategy
 |
 +--> F2 Country-aware Payment Method catalogue (all channels, not POS only)
 |      |
 |      v
 |    F3 Integrate every existing source-domain settlement path
 |      |   Sales Invoice / Customer Payment / AR
 |      |   Vendor Bill / Vendor Payment / AP
 |      |   Sales Return / refunds
 |      |   Expenses / reimbursements
 |      |   Payroll disbursements
 |      |   Fixed Assets / Tax payments where source workflows exist
 |      |   POS (same shared service)
 |      |
 |      v
 |    F4 Generic Treasury Vouchers + Internal Transfers
 |      |
 |      v
 |    F5 Petty Cash / cash funds / drawer controls
 |      |
 |      v
 |    F6 Bank statement + provider settlement reconciliation
 |      |
 |      v
 |    F7 Cashbook / position / IAS 7
 |      |
 |      v
 |    F8 Forecast, verified connectors and release hardening
 |
 +--> Operational Branches B1-B3 provide branch/account scope before
      branch-restricted cashboxes, branch allocations and scoped reports
```

Basic cash/bank settlement and correct payment accounting remain foundational even when advanced Treasury is not enabled. Branch B1-B3 are required for branch-restricted accounts, but do not block organization-wide basic settlement.

## 3. Phases

### F0 — Cross-domain repository and accounting audit

- F0-01: inspect Payment Account schema/service/API, feature setup and defaults.
- F0-02: map every money-in/money-out source across Sales, AR, Purchasing, AP, Sales Return, Expenses, Payroll, Fixed Assets, Tax and POS.
- F0-03: map source-document ownership, settlement allocations, journal templates, account mapping, idempotency and reversal for every path.
- F0-04: audit all method enums, Payment Account kind assumptions and DB migration constraints.
- F0-05: map shared, branch-bound and clearing-account use cases; include account selection/access scope.
- F0-06: confirm organization currency, accounting periods, source uniqueness and cash-equivalent/clearing policy with the accounting owner.
- F0-07: define a compatibility matrix for legacy feature.payment_accounts on/off organizations.
**Gate F0:** owner-reviewed source-to-account-to-journal matrix for the whole ERP, with no domain ownership gaps or duplicate payment paths.

### F1 — Shared financial contracts and Payment Account foundation

- Define one domain-neutral contract for resolving eligible receiving/paying accounts from method, direction, channel, organization and optional branch context.
- Preserve CASH/BANK legacy defaults and current default adapter behavior during rollout.
- Verify one Payment Account per eligible GL account and explicit account kind/asset eligibility.
- Model account availability as organization-wide, one-branch or selected-branches; allow a shared bank account to serve several branches.
- Validate account selection in the server, never trust client account IDs or UI filtering.
- Decide whether feature.payment_accounts remains an advanced multi-account entitlement or is moved into the base financial foundation. Preserve existing customers until a reviewed migration and rollout exist.
- Provide backward-compatible adapters for Customer/Vendor Payments and all existing settlement paths.
**Gate F1:** all supported source modules resolve the same account contract; current feature on/off behavior is covered and no posted document changes.

First slice (#669, branch bot-012/669-f1-payment-account-boundary): organisation-wide Cash/Bank resolution only — one shared boundary (`payment-account.boundary.ts`) replacing the per-module adapter, folding F0 defects 3, 6, 7, 8, 11 and doc drift 13. Branch-restricted availability (one-branch / selected-branches) is deferred until Branches B1-B3 (#658-#660) merge; accounts resolved in this slice are organisation-wide/shared.

### F2 — Payment Method catalogue and country packs

- Define contracts-owned method families and stable string keys (cash, bank transfer, card, wallet, cheque, provider, etc.).
- Define country method packs, localized labels, direction, supported channel and confirmation policy.
- Support all relevant channels: web/back office, portal/API, POS and future mobile workflows.
- Add organization-level enable/disable/custom labels and eligible account mapping.
- Keep provider connections separate from payment method definitions and store credentials through approved secrets infrastructure.
- Migrate legacy cash/bank values to stable keys without changing historical documents.
**Gate F2:** any source domain can query the same method catalogue and server eligibility resolver without a country-specific enum migration.

### F3 — Integrate all source-domain settlement paths

- Customer Payment and Vendor Payment use stable method keys and validated settlement accounts.
- Direct/instant-paid Sales Invoice settlement uses the shared resolver and canonical payment posting.
- Purchasing/AP vendor settlements use the same resolver; do not pay bills through generic vouchers.
- Sales Return creates credit/return documents first; refund payout follows the approved payment-refund workflow.
- HR Expenses/reimbursements use shared accounts/methods while retaining expense approval and accounting ownership.
- Payroll may use batch payout/provider evidence while Payroll retains net-pay calculation and liability ownership.
- Fixed Asset acquisition/disposal and Tax payments use the shared settlement boundary when their source workflows exist.
- POS uses the same method/account resolver; retain CASH/CARD compatibility only during a tested migration.
- Card/provider methods use clearing accounts when funds are due from a provider rather than already in the bank.
- For multi-branch settlement, preserve source allocation branches; do not force a shared-bank payment into one branch.
**Gate F3:** cross-module source/account/journal matrix passes for every implemented path, including multi-document and multi-branch allocations.

### F4 — Treasury Vouchers and Internal Transfers

- Add contracts/resources/errors/locales and Treasury Voucher/Transfer persistence.
- Permit generic receipts/payments only for events with no owning source module.
- Support controlled accounting category/purpose; client never submits arbitrary journal lines.
- Add same-organization internal transfers between eligible Payment Accounts.
- Create/post/reverse, numbering, approval, audit and attachment references.
- Enforce no duplicate AR/AP, expense, payroll, asset or tax source document.
- Model in-transit state only where delayed settlement requires it.
**Gate F4:** each source posts once, reverses safely and balances to GL; transfers are asset-to-asset, not income/expense.

### F5 — Petty Cash and operational cash controls

- Define petty cash funds, custodians, permitted Payment Accounts, branch scope and replenishment policy.
- Integrate expense claims/reimbursements where HR Expenses owns the lifecycle.
- Link POS shift drawer movements to Treasury movements; shift counts remain a cashier control, not a second ledger.
- Support safe drops, top-ups, cash deposits/withdrawals, cash advances and approval thresholds.
- Support central cash funds and branch-specific drawers without making every bank account branch-owned.
**Gate F5:** petty cash, employee reimbursement and POS drawer expected/count balances reconcile to GL and their owning source documents.

### F6 — Bank statement and provider reconciliation

- Import CSV/OFX or explicitly supported bank formats with preview, validation and stable dedupe keys.
- Store immutable external statement evidence separately from payment source documents and journals.
- Match exact, partial, one-to-many and many-to-one cases where valid.
- Reconcile provider gross, fees, refunds/chargebacks, net settlement and bank deposit.
- Book confirmed fees, interest, failed/returned transfers or unknown movements through controlled source workflows.
- Never create a duplicate payment because a statement line is unmatched.
**Gate F6:** bank and provider balances reconcile to books without duplicate documents/journals; import and webhook replay are idempotent.

### F7 — Cashbook, cash position, branch dimensions and formal cash flow

- Derive cashbook and running account balance from posted GL lines and source metadata.
- Separate physical cash, demand deposits, confirmed cash equivalents, provider clearing, restricted and in-transit balances.
- Add branch filters only where source journal/subledger attribution is reliable; surface shared-account and unassigned amounts explicitly.
- Implement IAS 7 operating/investing/financing categories with accountant-approved policy.
- Reconcile opening/closing cash and cash equivalents to the Balance Sheet; exclude transfers between cash-equivalent accounts from cash flow.
**Gate F7:** account and organization reports reconcile to GL; branch views disclose incomplete attribution and never fabricate precision.

### F8 — Forecast, provider connectors and hardening

- Forecast from AR/AP due dates, approved payroll, scheduled expenses, commitments, budgets and supported business assumptions.
- Verify each provider's current API, legal/onboarding availability, fees, settlement, refund, chargeback, credential and webhook semantics before implementation.
- Secure credential storage and webhook signature verification.
- Failure/retry/replay runbook, background reconciliation jobs, audit and monitoring.
- Plan/feature and role regression, EN/AR, RTL, performance and production smoke.
**Gate F8:** provider failure, duplicate webhook, manual statement recovery and forecast-source traceability drills pass.

## 4. Suggested PR boundaries

1. F0 docs/audit and source-to-account matrix.
2. F1 shared settlement/account contract and compatibility adapters.
3. F2 payment method catalogue and settings.
4. F3 source-domain integrations, split by bounded source modules (Sales/AR, Purchasing/AP, Returns, HR/Expenses/Payroll, Assets/Tax, POS).
5. F4 generic vouchers and transfers.
6. F5 petty cash and operational cash controls.
7. F6 statement/provider reconciliation.
8. F7 financial reports.
9. F8 forecasts and verified provider connectors.

Do not change journal templates and several source-domain contracts in one UI rewrite. Keep each integration slice independently reviewable and reconcile the source-document + Payment Account + GL effect in tests.

## 5. Done definition

Each phase must have explicit acceptance-criteria-to-test mapping, balanced journals and source reconciliation, immutable posted history, no duplicate source postings, RBAC/entitlement/branch/account-scope checks, en/ar parity, clean codegen/typecheck/lint and evidence in PROGRESS. POS completion alone never marks Financial Operations complete.
