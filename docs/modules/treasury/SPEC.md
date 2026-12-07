# Financial Operations & Treasury — Product and Technical Specification

| | |
|---|---|
| Version | 1.0 · 2026-12-04 |
| Status | proposed implementation baseline |
| Owner | Avuny product / engineering |
| Depends on | Accounting, Customer Payment, Vendor Payment, Sales, Purchasing, POS, Operational Branches, HR/Payroll, Tax and Feature Entitlements |

## 0. Reading order and authority

Before implementation, read:
1. Root, contracts, db and server AGENTS.md files.
2. [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md) — authoritative cross-module ownership, branch attribution and financial integration matrix.
3. [Accounting SPEC](../../../apps/server/src/api/modules/accounting/SPEC.md) and source module specs for Sales/AR, Purchasing/AP, Returns, Expenses, Payroll, Fixed Assets and Tax.
4. [Operational Branches SPEC](../operational-branches/SPEC.md), [POS SPEC](../pos/SPEC.md) and [SaaS FEATURES-SPEC](../saas-architecture/FEATURES-SPEC.md).
5. This SPEC, then IMPLEMENTATION-PLAN.md, PROGRESS.md and TEST-PLAN.md; verify current source files in §2.7.

Financial Operations is a shared ERP foundation, not a POS-only module or an optional prerequisite for basic money settlement. Accounting and each business source-module specification remain authoritative for posting and business allocations. Treasury provides reusable account/method resolution and treasury controls. If a proposal conflicts with source ownership or posting templates, record it in PROGRESS.md before changing a contract or migration.

## 1. Problem, goals and non-goals

### 1.1 Problem

A business needs to understand both the accounting reason for a transaction and the real source/destination of the money. “Cash” and “Bank” are enough for a small business, but they cannot describe multiple cash drawers, bank accounts, petty cash funds, card-acquirer clearing, wallets, payment providers, cash transfers, bank statement matching or cash forecasts.

Every organization needs correct basic money settlement, account mapping and balanced accounting across Sales, Purchasing and other domains. Not every organization needs advanced Treasury controls such as provider integrations, petty-cash custody, automated reconciliation or forecasting. Those advanced capabilities may be separately entitled, but they must extend one shared financial model rather than create a different payment implementation per App Mode.

### 1.2 Goals

1. Preserve basic Cash/Bank settlement with no additional setup.
2. Complete and integrate the existing Cash & Bank Accounts capability, feature.payment_accounts, while preserving compatibility. Its product packaging (base versus advanced multi-account entitlement) is an explicit decision; it must not split the server-side settlement model.
3. Separate ledger accounts, payment accounts, payment methods, providers, business payment documents and external statement evidence.
4. Add optional money-in/money-out vouchers and internal transfers for movements not owned by AR/AP documents.
5. Support cashboxes, petty cash and POS cash drawers without a duplicate balance ledger.
6. Support country-aware payment method suggestions and organization-controlled enable/disable.
7. Support payment-provider clearing and settlement reconciliation.
8. Import bank statement evidence and match it to existing posted entries without duplicating payments.
9. Build cashbook, cash position and formal Statement of Cash Flows as distinct reports.
10. Provide one shared settlement boundary used by Sales/AR, Purchasing/AP, Returns, Expenses, Payroll, Fixed Assets, Tax and POS, with branch-aware account availability and source allocation.
11. Preserve idempotency, immutable posted history, reversals, audit and organization-currency invariants.

### 1.3 Non-goals

- Replacing General Ledger or storing a separately mutable cash balance.
- Replacing Customer Payment and Vendor Payment or allocating a generic Treasury Voucher to invoices/bills.
- Re-creating sales revenue, purchase expense, COGS, tax or payroll expense when cash is paid.
- Storing online banking passwords, full card PAN, CVV or payment provider secrets in ordinary transaction tables.
- Automatically treating a selected payment method as proof that a payment succeeded.
- Implementing every bank/provider connector before manual cash and statement-import workflows work.
- Foreign-currency Treasury until Avuny's multi-currency accounting feature exists.
- A provider-agnostic promise that every payment method supports online, POS, refunds, settlement and offline acceptance.
- Creating one Chart of Accounts per branch.

## 2. Repository baseline and domain model

### 2.1 Verified current implementation

The current repository already contains meaningful foundations:

| Area | Current source | Verified behavior |
|---|---|---|
| General Ledger | packages/db/src/schema/accounting/accounts.ts; journal-entries.ts | Organization chart, account mappings, balanced immutable journal posting and reversal |
| Default mapping | packages/contracts/src/accounting/chart-of-accounts.ts | CASH and BANK roles map to one default ledger account each |
| Payment Account master | packages/db/src/schema/accounting/payment-accounts.ts | A ledger account can be marked as kind cash or bank; one default receipt and one default payment row per org |
| Payment Account service/API | apps/server/src/api/modules/payment-account/ | List, create, delete, set defaults and setup readiness |
| Optional feature | docs/modules/saas-architecture/FEATURES-SPEC.md §5.2; organization-feature module | feature.payment_accounts with opt-in and setup checks |
| Payment account boundary | apps/server/src/api/modules/payment-account/payment-account.boundary.ts | One shared resolver: explicit account validated (org, kind vs method, active postable asset), else direction default when the feature is effective and kind agrees, else legacy CASH/BANK mapping. Advance documents do not exist, so advance events have no caller. Branch-restricted availability is deferred to B1-B3 |
| Customer Payment | packages/db/src/schema/sales/customer-payment.ts; apps/server/src/api/modules/customer-payment/ | DRAFT → POSTED → REVERSED; allocates to posted invoices; current method values cash/bank |
| Vendor Payment | packages/db/src/schema/purchasing/vendor-payment.ts; apps/server/src/api/modules/vendor-payment/ | DRAFT → POSTED → REVERSED; allocations to posted bills; current method values cash/bank |
| POS card clearing | apps/server/src/api/modules/pos-sale/pos-sale.setup.ts | Creates Card Clearing asset and marks it as a bank-kind Payment Account; provider settlement is not implemented |
| Accounting templates | packages/contracts/src/accounting/posting-templates.ts | Uses mapping keys for cash/bank; journals are idempotent by source type/source ID |
| Generic reconciliation | packages/db/src/schema/accounting/reconciliation.ts | Generic reconciliation run/lines, currently used for other reconciliation subjects; it is not a bank statement ledger |

The Payment Account service/API exists today. It is not correct to describe multiple cash/bank account CRUD as wholly absent. However, the full Treasury workflows described below are not implemented.

Important current gaps:
- Payment method contracts remain fixed to cash/bank for Customer and Vendor Payments.
- POS uses a separate CASH/CARD pair and maps CARD to the Card Clearing Payment Account.
- Direct sale and sale-return accounting settlement schemas use receivable/cash/bank and need explicit account-selection integration.
- The existing feature wrapper defaults Customer/Vendor payment account. It does not make all sales, returns, vouchers, POS tenders and provider settlements account-aware.
- Payment Account kind currently allows only cash/bank.
- No generic Treasury receipt/payment voucher, internal transfer, petty cash lifecycle, bank statement import/matching, provider settlement batch, cashbook or cash forecasting workflow was found.
- Accounting reports currently include General Ledger, Trial Balance, Profit and Loss and Balance Sheet; no formal IAS 7 Statement of Cash Flows is implemented.

### 2.2 The six separate concepts

| Concept | Meaning | Example |
|---|---|---|
| Ledger Account | The GL account whose balance is authoritative | Cash on Hand, CIB Current Account |
| Payment Account | A named operational designation of a GL account used as a source/destination of money | Main Safe, Downtown Drawer, CIB Current Account |
| Payment Method | How the payer/payee transfers the money | Cash, bank transfer, card, InstaPay |
| Provider / Rail | External organization or network facilitating the method | Fawry, bank acquirer, IPN |
| Business Payment Document | Why the money moved and which business obligation it settles | Customer Payment, Vendor Payment, Expense Voucher |
| Statement / Reconciliation Evidence | External evidence used to verify recorded movements | Bank statement line, processor settlement report, drawer count |

A payment method is not a bank account. A provider is not a GL account. A bank statement line is not a payment document. A Payment Account is not a separate balance ledger.

### 2.3 Core financial foundation and advanced Treasury capabilities

**Core financial settlement — required for every organization**

- Organization CASH/BANK mappings and a safe default settlement path.
- Canonical customer and vendor settlement documents and allocations.
- Server-side validation of the receiving/paying account and balanced GL posting.
- One reusable account/method resolution boundary as the method catalogue evolves.
- Correct settlement integration for every implemented source domain, not only POS.

A single-branch, single-cash-account business must work without configuring providers, registers, bank feeds or a Treasury dashboard. That simplicity is a default configuration, not a separate money architecture.

**Advanced account administration — current feature.payment_accounts compatibility**

- Several named operational Payment Accounts mapped to eligible asset ledger accounts.
- Direction-specific default receipt/payment accounts and explicit account selection.
- Account status, branch availability and setup blockers.
- The current optional feature key remains a verified repository behavior. During implementation, decide whether multiple-account administration stays plan-gated or becomes part of the base foundation. Do not bypass current entitlement enforcement or fork payment logic while the decision is open.

**Advanced Treasury Management — optionally entitled when implemented and enforced**

- Organization-configured country-aware payment methods and provider connections.
- Generic receipts/disbursements only for events with no other owning source module.
- Internal cash/bank/wallet/clearing transfers.
- Petty cash funds, custodians and cash controls.
- Imported bank statements, provider settlement and reconciliation.
- Cashbook, cash position, forecasting and formal Statement of Cash Flows.

These are progressive product capabilities over one shared financial model. A feature key may gate an advanced workflow, but must not make an existing source payment disappear or cause POS, Sales, Purchasing, Payroll and Tax to implement separate account-selection rules.

### 2.4 Accounting invariants

1. General Ledger remains the authoritative financial record.
2. Every posted money movement creates one balanced journal entry, or a deliberate linked pair where the business lifecycle requires it.
3. Posted accounting entries are immutable; correction is reversal/replacement.
4. Business modules specify posting roles or a verified settlement account. They do not invent arbitrary account IDs.
5. Cashbook and account balances derive from posted GL lines and source documents, never from independently incremented stored balances.
6. A Customer Payment or Vendor Payment is the settlement of an existing AR/AP obligation. Treasury must not create a second copy of that payment.
7. A generic Treasury Voucher is for money movements not already owned by a specialized source document.
8. Internal transfers between company asset accounts do not create income or expense.
9. A payment method or provider reference alone is not proof of payment. Use confirmation/settlement state.
10. The current organization-currency invariant remains in force until multi-currency accounting is implemented.

### 2.5 Payment account types

Existing Payment Account kind values are cash and bank. Treasury needs a broader distinction, introduced only with explicit migration and posting tests:

| Operational kind | Typical GL classification | Meaning |
|---|---|---|
| Cash | Asset | Physical cash drawer, safe or petty cash |
| Bank | Asset | Actual bank deposit/current account |
| Wallet | Asset | Funds held in a company-controlled electronic wallet |
| Processor clearing | Asset / receivable | Amount due from card acquirer/payment provider |
| Cheque clearing | Asset / clearing | Instrument received but not yet cleared, where accounting policy requires it |
| Other settlement clearing | Asset / receivable | Money due from an intermediary under a documented agreement |

The kind describes the operational account, not the payment method. A clearing account is not automatically a bank account and must not be shown as available cash. It may not qualify as cash or cash equivalent under accounting policy.

Do not change the existing payment_accounts.kind text column or its check constraint (`ck_payment_account_kind`) casually. First trace all code paths that assume only cash/bank and define a compatibility migration. The accounting posting contract must know which account kind is eligible for a particular payment method and direction.

### 2.6 Payment methods and providers

Payment Method is an extensible identifier, not a hardcoded TypeScript or PostgreSQL enum of every country’s rails and providers.

Recommended model:
- Contracts-owned method family catalogue: cash, bank_transfer, card, mobile_wallet, cheque, payment_provider, voucher, other.
- Country method packs with stable text keys and localized labels.
- Organization configuration to enable/disable a suggested method, customize the display label, define required reference and choose eligible settlement account(s).
- Provider connections kept separately from method definitions.
- Method key stored as text with an immutable method/display snapshot on historical transactions.
- Country availability and enabled channels determine suggestions; users can add an organization-specific custom method.

Suggested configuration fields:
- stable key, country code, family, direction (in/out/both), supported channel (POS, web, back office, portal), display label en/ar, reference-required flag, confirmation policy, allowed payment account kind(s), default settlement account, provider key (optional), enabled status.

A method may be manual or provider-confirmed. Manual methods must record who confirmed the movement and the evidence/reference required by policy. Provider-backed methods must not show success until a verified provider event/terminal confirmation arrives.

Examples (illustrative, not an integration promise):
- Egypt: cash, bank transfer, InstaPay/IPN, card terminal, Fawry reference, mobile wallet, cheque.
- Other countries: show methods from that country’s configured pack and available providers; do not force Egyptian rails onto foreign tenants.
- InstaPay is a transfer rail/application, not the company's bank account. The destination is the actual receiving bank account or supported wallet.
- Fawry is a provider/collection route; depending on contract and settlement timing, proceeds may be in a Fawry clearing balance before being deposited to the business bank.
- Card terminal method and acquirer/provider are separate metadata. Card authorization, capture, provider settlement and bank reconciliation are distinct states.

The Central Bank of Egypt's official Instant Payment Network page describes transfers to bank accounts, Meeza cards and mobile wallets and identifies InstaPay as an IPN application: https://www.cbe.org.eg/en/payment-systems-and-services/instant-payment-network. Verify current country/provider onboarding and technical documents before implementing a connector.

### 2.7 Current repository files to inspect before implementation

| Area | Source |
|---|---|
| Payment accounts DB | packages/db/src/schema/accounting/payment-accounts.ts |
| Payment account API/service | apps/server/src/api/modules/payment-account/ |
| Feature facts/setup | apps/server/src/api/modules/organization-feature/feature-facts.ts |
| Feature catalog & decision | docs/modules/saas-architecture/FEATURES-SPEC.md |
| Accounting events/templates | packages/contracts/src/accounting/schemas.ts; posting-templates.ts |
| Accounting post resolver | apps/server/src/api/modules/accounting/accounting.service.ts |
| Customer Payment | packages/db/src/schema/sales/customer-payment.ts; apps/server/src/api/modules/customer-payment/ |
| Vendor Payment | packages/db/src/schema/purchasing/vendor-payment.ts; apps/server/src/api/modules/vendor-payment/ |
| POS Card Clearing | apps/server/src/api/modules/pos-sale/pos-sale.setup.ts |
| POS tender flow | apps/server/src/api/modules/pos-sale/pos-sale.ports.ts |
| GL reports | apps/server/src/api/modules/accounting/SPEC.md |
| Reconciliation framework | packages/db/src/schema/accounting/reconciliation.ts |
| Branch mapping | docs/modules/operational-branches/SPEC.md |

### 2.8 System-wide integration scope

Financial Operations is consumed by the entire ERP. The source module owns the business event and allocation; the shared settlement boundary resolves the operational account/method and records confirmation; Accounting owns the balanced journal.

| Domain | Source owner | Shared Financial Operations role |
|---|---|---|
| Sales / Accounts Receivable | Sales Invoice and Customer Payment | Receive payment, select cash/bank/clearing account, retain invoice allocations and branch attribution |
| Purchasing / Accounts Payable | Vendor Bill and Vendor Payment | Pay bills, select paying account/method and retain bill allocations |
| Sales Returns / refunds | Sales Return and payment-refund workflow | Execute approved refund/chargeback and record money-out; never recreate or delete original payment |
| Inventory | Inventory movement/valuation modules | No cash movement for internal stock movement; connect only to separately owned supplier/customer payment event |
| Expenses / reimbursements | HR Expenses or approved expense source | Pay approved claims and petty cash expenses without duplicating expense recognition |
| Payroll | Payroll | Disburse net-pay liability, support payout batches and settlement evidence; do not debit salary expense twice |
| Fixed Assets | Purchasing / Fixed Assets | Settle acquisition/disposal flows using same account resolver; asset lifecycle owns capitalization/depreciation |
| Tax | Tax liability/filing source | Pay or receive authority settlement against the tax liability; no duplicate tax expense |
| POS | POS orchestrates cashier experience; canonical Sales/Customer Payment documents remain owners | Use the same payment method, account eligibility and provider-clearing rules as other channels |
| Treasury-only events | Treasury Voucher/Transfer | Own only non-AR/AP/payroll/expense/tax/asset movements without another source-domain owner |

Payment-account availability and branch attribution are distinct. A shared bank account may settle obligations from multiple branches; source allocations preserve the branch breakdown. See [Shared ERP Foundations](../../architecture/SHARED-ERP-FOUNDATIONS.md) for the complete attribution matrix and dependency order.

## 3. Business lifecycle and posting rules

### 3.1 Customer sale and receipt

A credit sale posts revenue/tax and a receivable through Sales Invoice. Later Customer Payment posts:

Dr selected cash/bank/clearing account
Cr Accounts Receivable.

A direct POS cash sale still uses the existing Sales Invoice + Customer Payment path. Do not debit revenue/cash twice.

For card/processor, debit the provider clearing account if settlement is not yet available in the business bank account. Later settlement clears the provider balance.

### 3.2 Supplier purchase and payment

Goods receipt and Vendor Bill recognize the inventory/expense/GRNI/AP according to Purchasing and Accounting specs. Vendor Payment posts:

Dr Accounts Payable
Cr selected paying account.

Do not create a second purchase expense in Treasury when paying a posted bill.

### 3.3 Generic money-in voucher

Used only when no specialized business document owns the receipt. Example: owner contributes capital, company receives a loan, other income or a documented non-customer receipt.

The voucher identifies the counter-account/category and selected receiving Payment Account. Posting debits the selected account and credits the category/counter-account according to a controlled posting template. The client must not submit arbitrary journal lines.

A customer invoice settlement must use Customer Payment, not a generic Treasury Receipt.

### 3.4 Generic money-out voucher

Used for a direct business cost, reimbursement, rent paid without AP bill, petty cash purchase or other supported disbursement that is not a Vendor Payment.

Example, employee buys office supplies from petty cash:

Dr Office Supplies Expense
Cr Petty Cash.

The voucher stores payee/counterparty where known, expense/category account key, branch, date, amount, reference, approval and attachment. A supplier bill already in AP must be settled through Vendor Payment.

### 3.5 Employee and payroll payments

Payroll owns employee gross-to-net calculations, salary expense, tax/withholding and salary payable. Treasury settles the payroll obligation:

Payroll posting:
Dr Salaries and Wages Expense
Cr Salaries Payable / statutory liabilities.

Disbursement:
Dr Salaries Payable
Cr Bank / cash / supported payout account.

Do not debit salaries expense again when disbursing. Employee reimbursement may use the Treasury Voucher if no dedicated HR Expenses workflow owns it; this boundary must be agreed with HR before implementation.

### 3.6 Internal transfer

An internal transfer moves funds between two company-owned accounts, for example Main Safe to Downtown Drawer or CIB Bank to NBE Bank.

Dr receiving asset account
Cr sending asset account.

No revenue, expense, AR or AP line is created. If the transfer is delayed through an intermediary, model in-transit/clearing state explicitly and complete the transfer only when evidence confirms receipt. Both endpoints belong to the same organization and currency in V1.

### 3.7 Provider/processor clearing

Illustrative Fawry gross receipt of 1,000 with provider fee 20 and net settlement 980:

On customer payment confirmation:
Dr Fawry Clearing 1,000
Cr Accounts Receivable 1,000.

On settlement:
Dr Bank 980
Dr Processing Fee Expense 20
Cr Fawry Clearing 1,000.

The first event records a claim against the provider, not bank cash. The settlement voucher/batch clears that receivable. For direct InstaPay into a business bank account, debit the actual bank account when receipt is confirmed; no artificial InstaPay balance is necessary unless the actual settlement contract requires one.

Provider amount, fee, refund, chargeback and net settlement totals must reconcile. No provider integration should be claimed until the provider's current technical/onboarding contract has been verified.

## 4. Cash and Treasury features

### 4.1 Basic payments

Always available and backward compatible:
- Existing CASH and BANK account mappings.
- Existing Customer Payment and Vendor Payment with method cash/bank.
- Existing invoice settlement behavior.
- No additional payment account setup required.

### 4.2 Cash & Bank Accounts (feature.payment_accounts)

This existing feature direction is preserved. Its behavior from docs/modules/saas-architecture/FEATURES-SPEC.md §5.2 remains the product baseline:
- multiple cash/bank Payment Accounts;
- default receipt and default payment accounts;
- money-in uses receipt default, money-out uses payment default;
- explicit account selection overrides default;
- feature off uses legacy CASH/BANK mappings;
- enabling requires at least one account plus both defaults;
- disabling is blocked by dependent unresolved drafts as feature policy requires;
- posted documents are never rewritten.

Repository reality: payment account table, management API/service, feature setup facts and a default adapter already exist. However, every payment source must be audited for adapter wiring. In particular, direct sale settlement and sales return/refund paths need account selection. Do not claim Level 2 complete until these paths and UI are integrated.

### 4.3 Treasury Management (new optional capability)

Proposed optional feature, exact key and plan mapping require owner approval:
- generic money-in/money-out vouchers;
- internal transfers;
- cashbook and cash position;
- petty cash;
- bank statement imports/reconciliation;
- payment-provider clearing and settlement;
- cash forecast and advanced reports.

Candidates such as feature.treasury_management, feature.bank_reconciliation and feature.cash_registers must not be added to the catalog until each key has a concrete enforcement location and tests. User interface visibility alone is not enforcement.

### 4.4 Safe disable/freeze

- Turning off payment_accounts must keep all posted transactions and references intact.
- Do not delete or rewrite historical Payment Accounts referenced by posted journal lines.
- If a method is disabled, it cannot be selected for new transactions but remains visible as historical snapshot.
- If Treasury feature is downgraded/frozen, keep statements, transfers and posted vouchers readable; stop new writes according to the existing feature freeze policy.
- Do not disable a feature while drafts or open shifts/settlements depend on it; return blockers.

## 5. Database design proposal

Names are conceptual until P0 audits existing migrations and current db schema.

| Entity | Responsibility |
|---|---|
| accounts | Existing General Ledger account tree; source of balances |
| payment_accounts | Existing functional designation linked to one ledger account; extend carefully for clearing/wallet classifications |
| organization_payment_methods | Per-organization enabled method configuration and overrides |
| payment method templates | Contracts-owned country packs and supported family/direction/channel metadata |
| payment_provider_connections | Provider account/config and secure credential references, kept outside ordinary payment docs |
| treasury_vouchers | Generic incoming/outgoing money document for events not owned by AR/AP/payroll modules |
| treasury_transfers | Internal transfer between company Payment Accounts |
| bank_statement_imports | Import metadata, account, period, source file hash and importer |
| bank_statement_lines | External bank statement evidence with stable source/deduplication key |
| bank_transaction_matches | Allocation/match between imported lines and existing posted GL/source transactions; support partial/multiple matching safely |
| provider_settlement_batches | Provider-reported gross, fees, refunds, net settlement and bank deposit link |
| POS shifts | Defined in POS spec; linked to register, cash Payment Account and Treasury cash movements |

All organization-owned rows carry org_id and use composite tenant FKs. Every money amount uses bigint minor units and API strings; never float. Every query filters by org. Posted docs are immutable and reversals create new records.

### 5.1 Payment Account extension

Existing payment_accounts links one row to one ledger account, has kind cash/bank, isDefaultReceipt and isDefaultPayment. Keep this 1:1 link; it is not an independent balance.

A future extended kind model may distinguish cash, bank, wallet, processor_clearing, cheque_clearing and other_clearing. This must be designed with Accounting so:
- only eligible ASSET accounts are selected;
- method/direction determines eligible account kinds;
- clearing accounts are not accidentally presented as available cash;
- default receipt/payment constraints remain unambiguous;
- a provider method can point to a clearing account without pretending it is a bank deposit.

The current accounting posting service derives CASH or BANK mapping from method cash/bank. This must be generalized by an explicitly validated settlement-account resolution; do not simply map every non-cash method to BANK.

### 5.2 Organization payment methods

Suggested fields:
- org_id, stable method_key (text), enabled;
- country code, family, direction, supported channels;
- localized display name override and optional icon/receipt label;
- reference requirement and confirmation policy;
- default/eligible Payment Account IDs;
- provider key (nullable);
- created/updated audit data.

Method key is a string, not a PostgreSQL enum. Country pack additions must not require a DB enum migration. A historical payment stores method key + display snapshot so deactivation/renaming does not alter old entries.

### 5.3 Treasury Voucher lifecycle

DRAFT → POSTED → REVERSED.

Voucher header: type RECEIPT/PAYMENT, date, Payment Account, method key, amount, currency, counterparty/employee (optional), category/accounting purpose, branch, external reference, notes, attachment and journal link.

Posting uses server-side category-to-account mapping or an approved controlled account selector, validates organization currency and open period, writes exactly one balanced journal, marks posted in the same transaction and audits after commit.

A voucher cannot allocate an AR invoice or AP bill. Use Customer Payment / Vendor Payment. A posted voucher is never edited or deleted.

### 5.4 Bank statement evidence and matching

Imported bank statement line is not itself a journal entry and must not increase the GL balance.

Deduplicate using bank/provider transaction identifier when available; otherwise use a stable source-file/statement/line identity plus normalized transaction data with an owner-reviewed duplicate policy.

Matching should support:
- one bank line to one GL/source transaction;
- one bank line to multiple transactions;
- multiple bank lines to one transaction where bank batching requires it;
- partial amounts and explicit unmatched residuals.

Do not create a duplicate payment because a bank line has no suggested match. If a real bank fee or unknown cash movement is confirmed, create one authorized Treasury Voucher/journal and then match it.

Do not overload accounting.reconciliation_runs/reconciliation_lines: those are generic reconciliation records and current lines are designed around inventory/item/warehouse/location facts. Bank statements need their own durable domain.

## 6. API, permissions and idempotency

Proposed resource families:
- payment_method configuration actions (read/configure).
- treasury_voucher (CRUD, post, reverse, read).
- treasury_transfer (create, update, post, receive/complete, cancel/reverse as lifecycle requires).
- bank_statement/import/reconciliation actions.
- provider settlement actions.
- shift cash movements owned by POS or a dedicated treasury resource.

Use the module registry as the source of permission keys/events/sidebar ownership. Enforce:
- org membership and tenant isolation;
- RBAC action;
- module/feature entitlement;
- branch/cash-account access scope;
- payment-account eligibility;
- accounting period and currency;
- approval limits where configured.

External imports, provider webhooks and manual requests need idempotency keys/source uniqueness. Duplicate imports or webhook retries must not produce duplicate journals or payment documents.

## 7. UI and workflows

### 7.1 Settings

Accounting/Settings → Cash & Bank Accounts:
- existing list of ledger accounts marked as Payment Accounts;
- account kind, default receipt and default payment;
- account status and where it is available (branch/register);
- setup blockers and feature on/off status.

Treasury → Payment Methods:
- suggested country methods;
- enabled/disabled toggle;
- family, direction and supported channel;
- required reference/confirmation behavior;
- assigned settlement account;
- provider integration state;
- organization custom method.

Do not force configuration of all suggested methods. A business can enable only the methods it actually accepts.

### 7.2 Treasury home

Show:
- cash/bank account balances derived from GL;
- clearing balances separately from available cash;
- recent receipts/payments/transfers;
- bank statements needing reconciliation;
- open petty cash funds and cash drawer shifts;
- upcoming expected collections/payments (forecast only when source data is supported).

### 7.3 Money in / money out

Generic voucher form:
- Receive or Pay.
- Date and amount.
- Payment Account.
- Payment Method (filtered by direction/channel/account eligibility).
- Counterparty / employee optional.
- Category/accounting purpose.
- Branch if applicable.
- External reference and attachment.
- Review the proposed accounting effect before posting if the policy requires it.

For invoice or bill settlement, route user to Customer Payment or Vendor Payment and prefill source document. Never duplicate their allocations.

### 7.4 Bank reconciliation

1. Import CSV/OFX or supported format with preview and validation.
2. Select the actual Payment Account.
3. Deduplicate and display imported lines.
4. Suggest matches by amount, date, reference and counterparty.
5. Allow user-confirmed match/partial match.
6. Show unmatched bank transactions and unmatched books transactions.
7. Create missing bank fee/interest/other movement only through a controlled voucher.
8. Complete reconciliation with closing balance and immutable reconciliation report.

### 7.5 Cash flow screens

Three separate destinations/report views:
- Cashbook: chronological money-in/out and running GL-derived balance by payment account.
- Cash Position: cash, demand bank and other account categories; clearing balances shown separately.
- Statement of Cash Flows: formal accounting report with operating, investing and financing activity.

Cash Forecast is not the same report as historical cash flow. Forecast expected invoices, bills, payroll, commitments and budgets with dates and assumptions; clearly label estimates.

## 8. Accounting and reporting rules

### 8.1 Account balance and cash position

Payment Account balance is derived from its mapped GL account's posted journal lines. Do not store and increment a separate current balance.

Cash position must distinguish:
- physical cash and demand deposits;
- cash equivalents if accounting policy confirms they meet the applicable definition;
- provider/processor receivables and other clearing balances;
- restricted or unavailable funds.

A clearing balance is not automatically available cash or a cash equivalent.

### 8.2 Cashbook

Cashbook rows are derived from posted and reversed GL lines plus linked source metadata. Each row should show the source document, counterparty, method, Payment Account, reference, branch and running balance. Drafts are excluded. Reversals remain visible and net their original.

### 8.3 Statement of Cash Flows

IAS 7 distinguishes operating, investing and financing cash flows. V1 formal report should:
- use cash and cash-equivalent account classification;
- classify transactions using controlled cash-flow categories or mapping rules;
- support direct or indirect operating presentation only when the required source data is reliable;
- reconcile closing cash and cash equivalents to Balance Sheet;
- exclude transfers between components of cash/cash equivalents from cash flow totals;
- state the accounting policy and classification of restricted/processor funds;
- disclose unmapped/unclassified cash movements rather than silently guessing.

The report must not merely total Customer Payment + Vendor Payment documents. It must derive from posted accounting flows and classify the counter-entry/economic activity.

Official standard reference: [IFRS IAS 7 — Statement of Cash Flows](https://www.ifrs.org/issued-standards/list-of-standards/ias-7-statement-of-cash-flows/). Its scope includes cash/cash equivalents, operating/investing/financing classification, direct/indirect operating presentation and reconciliation to the Balance Sheet. Validate current standard text and accounting policy with the owner's accountant before release.

### 8.4 Cash forecast

Forecast is a planning projection, not a posted GL report. Candidate inputs:
- outstanding AR invoices and expected customer collection dates;
- outstanding AP bills and due dates;
- approved payroll liabilities;
- recurring rent/utilities and other scheduled costs;
- purchase commitments and budgets;
- expected POS trading and seasonal assumptions.

Every forecast row must show its origin and confidence/status. Do not include purchase-order totals as committed cash outflow if receipt/bill/payment state does not support it.

## 9. Branch and cross-ERP integration

- Physical cashboxes and petty cash funds may be restricted to one operational branch or selected branches; central bank accounts may be shared.
- Account availability is checked server-side for Sales, Purchasing, AR/AP payments, Returns, Expenses, Payroll, Assets, Tax and POS; it is not a UI-only filter.
- Preserve source-document allocations when a shared account settles obligations from multiple branches. Do not assign the entire payment to the branch of the selected bank account.
- POS register chooses a permitted drawer default and shift tracks expected/count cash; Treasury owns shared cash movement and settlement rules.
- A warehouse/location is never a cash account.
- Inventory receipt, issue, return and transfer do not automatically create cash movements. Procurement payments are owned by Vendor Payment.
- Branch P&L/cash reports use source allocation and journal branch dimensions where reliable; account availability is not financial-statement branch attribution.
- HR work branches do not automatically grant operational branch access; Payroll/Expenses must use explicit operational-branch mapping/allocation.

## 10. Country packs and provider integrations

### 10.1 Configuration model

- The country pack suggests supported method definitions using organization country and applicable channel.
- Organization admin enables only the methods the business accepts.
- A user may add a custom method with localized display name and reference policy.
- Provider connections are configured separately; a method may exist as manual before a provider integration is available.
- Country codes are standardized and stored independently from UI locale.
- Unsupported/unverified methods are not selectable by default.
- Historical method keys/snapshots remain readable after disable or provider retirement.

### 10.2 Egypt-first examples

- Cash: direct physical cash into a cashbox.
- Bank transfer: user records transfer and receiving bank account; imported statement can later match.
- InstaPay/IPN: transfer rail; destination is the actual bank account or supported wallet. Manual confirmation is not a live IPN API integration.
- Card terminal: card tender/terminal state; if funds are due from an acquirer, use a clearing account until settled.
- Fawry: provider/payment route; use a clearing account if the settlement contract places a receivable with provider before bank deposit.
- Mobile wallet: wallet settlement account only where the organization actually receives funds there.
- Cheque: pending/clearing process only when the local accounting policy requires it.

Do not ship an Egypt method just because the label is known. Verify legal, banking, provider onboarding, reference format, confirmation, fee, settlement and refund mechanics before connector implementation.

## 11. Acceptance criteria

- AC1: existing customers with feature.payment_accounts off retain legacy Cash/Bank posting behavior.
- AC2: feature.payment_accounts on supports several cash/bank accounts, one default receipt and one default payment, with setup blockers.
- AC3: a payment with no explicit account uses the direction-specific default only when the feature is effective.
- AC4: changing defaults affects new drafts/posts only; posted documents and journals are unchanged.
- AC5: invalid account kind, inactive/non-postable/non-asset account and cross-organization account are rejected.
- AC6: direct sales settlement and approved sales returns use explicit eligible settlement account resolution, not arbitrary client GL account.
- AC7: country method catalogue supports localized labels, families, direction, channels and custom org methods without enum migrations.
- AC8: disabling method prevents new use but preserves historical method snapshot.
- AC9: provider confirmation/settlement states are not conflated; pending method does not post a falsely confirmed receipt.
- AC10: Customer Payment and Vendor Payment continue to own AR/AP allocations; Treasury does not duplicate them.
- AC11: generic Receipt/Payment Voucher supports only sources not owned by specialized modules and posts one balanced journal.
- AC12: internal transfer debits one asset account and credits another; no revenue/expense/AR/AP or cash-flow category is added.
- AC13: petty cash and register drawer balances derive from posted GL lines and linked transactions.
- AC14: cashbook and cash position reconcile to GL; clearing funds are separately shown.
- AC15: duplicate import/webhook/payment retry cannot create duplicate journals or matches.
- AC16: bank reconciliation matches existing transactions before suggesting creation of a new voucher.
- AC17: statement closing balance, matched, unmatched and book balances reconcile.
- AC18: provider settlement batch reconciles gross, fees, refunds and net deposit to clearing and bank.
- AC19: formal cash flow statement classifies operating/investing/financing, excludes internal cash-equivalent transfers and reconciles to Balance Sheet.
- AC20: branch and register restrictions apply to cash accounts/vouchers and cannot be bypassed through query/body IDs.
- AC21: legacy organizations retain basic settlement without forced advanced Treasury setup; any existing feature.payment_accounts packaging is preserved until an explicit compatibility/entitlement decision and migration are approved.
- AC22: English/Arabic and RTL support across forms, methods, reports and reconciliation.

## 12. Implementation phases

See IMPLEMENTATION-PLAN.md. Treasury feature keys must be introduced only in the phase where server behavior and tests ship. No migration or UI-only feature flag without enforcement.

## 13. Repository checks before implementation

- Read Accounting, Customer Payment, Vendor Payment, Sales Invoice, Sales Return, POS, HR Payroll and operational branch specs.
- Audit paymentAccount adapter wiring for every posting event and route.
- Enumerate all code that assumes method enum cash/bank or Payment Account kind cash/bank.
- Inspect pgEnum migration limitations; dynamic method IDs must use text/string keys rather than an ever-growing DB enum.
- Verify current accounting posting schema for sale_revenue, sale_return_revenue, customer/supplier advances and paymentAccountId.
- Verify feature entitlement resolver, setup blockers, freeze/downgrade and legacy behavior.
- Confirm Worker subrequest budget for any composed Treasury workflow.
- Verify bank statement import formats and duplicate rules using actual bank samples before release.
- Accounting policy owner must approve cash-equivalent classification, clearing accounts, cash flow mapping and provider fees.
- Test every posting under open/closed periods, reversal, retries, concurrent duplicate requests and org currency constraints.

## 14. Decisions to preserve

| ID | Decision | Default |
|---|---|---|
| TR-01 | General Ledger is source of truth | No second balance ledger |
| TR-02 | Basic Cash/Bank stays available | No forced Treasury setup |
| TR-03 | Existing feature.payment_accounts is preserved | Optional multiple Cash & Bank accounts |
| TR-04 | Payment Method differs from Payment Account | Never use method name as account identity |
| TR-05 | Provider differs from method | Integration is optional and provider-specific |
| TR-06 | Customer/Vendor Payment own AR/AP | Treasury must not duplicate invoice allocation |
| TR-07 | Generic vouchers are for other money movements | One journal per posted voucher |
| TR-08 | Internal transfers are balance-sheet movements | No revenue or expense |
| TR-09 | Clearing balance is not assumed cash available | Separate from bank/cash position |
| TR-10 | Bank statements are external evidence | Match first, do not duplicate posting |
| TR-11 | Cashbook, cash position, IAS 7 statement and forecast differ | Separate destinations |
| TR-12 | Country methods are configurable suggestions | User enables only what is used |
| TR-13 | V1 stays in organization currency | Multi-currency is separate feature |
| TR-14 | Branch and POS drawer scope is enforced server-side | Shared bank account allowed where assigned |
| TR-15 | POS/Payroll/Sales returns remain domain owners | Treasury handles settlement, not re-recognition |

## 15. External accounting and ERP references

These sources are design references, not an assertion that Avuny has an integration or the same feature coverage.

- [IFRS IAS 7 — Statement of Cash Flows](https://www.ifrs.org/issued-standards/list-of-standards/ias-7-statement-of-cash-flows/) — cash/cash equivalents, operating/investing/financing classification, direct/indirect operating presentation and balance-sheet reconciliation.
- [Central Bank of Egypt — Instant Payment Network](https://www.cbe.org.eg/en/payment-systems-and-services/instant-payment-network) — IPN destinations and InstaPay context; this does not define an Avuny API integration.
- [ERPNext — Mode of Payment](https://docs.frappe.io/erpnext/mode-of-payment) — payment method configuration and its separate default ledger account.
- [ERPNext — Bank Reconciliation](https://docs.frappe.io/erpnext/bank-reconciliation) — matching imported bank statement lines to existing payment/journal entries before creating missing postings.
- [Dynamics 365 — Cash flow forecasting](https://learn.microsoft.com/en-us/dynamics365/finance/cash-bank-management/cash-flow-forecasting) — forecast inputs from AR, AP, GL, budgets and other expected cash events.

Before release, the owner's accountant must approve the cash-equivalent policy, clearing accounts, fees, branch attribution and IAS 7 classification. Provider-specific API/settlement claims require current technical documentation and onboarding evidence.
