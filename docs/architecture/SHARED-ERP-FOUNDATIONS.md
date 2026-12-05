# Shared ERP Foundations — Organization, Branches and Financial Operations

| | |
|---|---|
| Version | 1.0 · 2026-12-04 |
| Status | Proposed cross-module architecture baseline |
| Scope | All Avuny business modules, not one App Mode |
| Related specifications | Operational Branches, Treasury, Accounting, Inventory, Sales, Purchasing, HR, Assets, POS |

## 1. Purpose and authority

This document defines two organization-wide foundations that must be designed once and consumed consistently by the ERP:

1. **Operational Branches** — the operating-unit dimension of an organization.
2. **Financial Operations** — the shared money, settlement-account, payment-method and treasury capabilities used by every domain that receives or pays money.

These concepts are not owned by POS. POS is one consumer alongside Sales, Purchasing, Accounts Receivable, Accounts Payable, Inventory, Accounting, HR/Expenses/Payroll, Fixed Assets and Tax.

The detailed module specifications remain authoritative for their source-document lifecycle and posting rules. This document is authoritative for cross-module ownership, attribution, integration boundaries and implementation ordering. If a narrower module document appears to limit Branches or Financial Operations to POS, that wording must be corrected.

## 2. Enterprise architecture principles

### 2.1 Organization and legal-entity boundary

For the current product architecture, one Avuny Organization is one tenant and one legal-entity accounting boundary. Its branches, warehouses, cashboxes, bank accounts, users and operating modules share that organization's books.

A branch is not a separate company, tenant, chart of accounts or independent ledger. Do not model legally separate entities as branches. Multi-company consolidation and intercompany accounting require a separate architecture.

### 2.2 Branch is a global operating dimension

Every organization is provisioned with one default operational branch (for example, MAIN), even when it has only one physical location. A business may later add stores, offices, workshops, showrooms and distribution centers without changing its legal-entity boundary.

Branch is an organization-level master and a transaction/reporting dimension. It is not a POS setting, a warehouse synonym, an HR branch, or merely a filter in the UI.

Branch attribution must be present wherever the business meaning supports it. It must be derived from authoritative source context or explicitly selected and validated. Never infer it from the current user's location, UI mode, an arbitrary client-supplied ID or a mutable default after posting.

### 2.3 Financial Operations is a cross-domain capability

Money movement is initiated by many business lifecycles. Treasury provides common financial infrastructure and fund-control workflows; it does not replace the source business documents and does not become a second General Ledger.

- **Accounting** owns the chart of accounts, journal posting, period controls, balances and financial statements.
- **Sales / AR** own invoices, customer receivables, customer-payment allocations, credit notes and customer settlement obligations.
- **Purchasing / AP** own supplier bills, payables, vendor-payment allocations and supplier settlement obligations.
- **HR / Expenses / Payroll** own employee expense claims, payroll calculations and employee liabilities.
- **Fixed Assets** own capitalization, depreciation and disposal lifecycle.
- **Tax** owns tax liabilities and filings.
- **Treasury** owns the reusable payment-account and payment-method model, account eligibility/resolution, internal fund transfers, generic money-in/out workflows where no other domain owns the transaction, cash controls, external settlement evidence and treasury reporting.
- **POS** owns the cashier workflow, register and shift context. It calls the shared settlement capabilities and canonical Sales documents.

A payment must be recognized once. The domain that owns the underlying obligation owns its business allocation; Treasury determines and controls the movement of funds; Accounting records the journal.

### 2.4 Separate dimensions and contexts

| Dimension / context | Question answered | Example |
|---|---|---|
| Organization | Which tenant/legal-entity books? | ABC Trading Ltd |
| Operational Branch | Which operating unit is responsible? | Alexandria Store |
| Warehouse / Location | Where is stock physically held or moved? | Alex Backroom / Rack A |
| HR work unit | Which HR organization/team does the employee belong to? | Retail Operations |
| GL Account | Which accounting classification is affected? | Accounts Receivable |
| Payment Account | Which operational cash/bank/clearing balance receives or pays funds? | CIB Current Account |
| Payment Method | How is the payer/payee moving the money? | Bank transfer / card |
| Provider / Rail | Which external network or service facilitates it? | Acquirer / IPN |
| App Mode | Which workspace is the user working in? | Sales / POS |
| Register / Shift | Which checkout station and cashier session performed the sale? | Store A / Till 02 |

These values are related but are not interchangeable. In particular, App Mode must never determine business authorization, a branch does not replace a warehouse, a Payment Account is not a GL account, and a payment method is not a destination account.

## 3. Canonical relationship model

```text
Avuny Organization (tenant + legal books)
|
+-- Operational Branches (global operating units)
|   |
|   +-- Physical Warehouses --> Warehouse Locations
|   |                              |
|   |                              +-- Inventory projections / batches / stock movements
|   |
|   +-- Branch-owned or branch-available operations
|   |   +-- Sales / service activity
|   |   +-- Purchasing / receiving activity
|   |   +-- Expenses / payroll allocation
|   |   +-- Asset location / responsibility
|   |   +-- POS Registers --> Shifts
|   |   +-- Branch cashboxes (where applicable)
|   |
|   +-- Member branch scope and branch reporting
|
+-- Shared organization masters
|   +-- Items, Parties, Units, Tax profiles, Chart of Accounts
|   +-- Payment Methods and Providers
|   +-- Shared bank accounts and clearing accounts
|
+-- Business subledgers and source documents
|   +-- Sales / Accounts Receivable
|   +-- Purchasing / Accounts Payable
|   +-- Inventory / Costing
|   +-- HR / Expenses / Payroll
|   +-- Fixed Assets
|   +-- POS
|   +-- Tax
|
+-- Shared Financial Operations / Treasury
|   +-- Payment Accounts and eligibility rules
|   +-- Settlement routing for domain-owned payments
|   +-- Generic receipts / disbursements where no source module owns them
|   +-- Internal transfers / cash controls
|   +-- Bank and provider statement reconciliation
|   +-- Cashbook / cash position / forecast
|
+-- Accounting General Ledger (authoritative books)
    +-- Journal entries and dimensions (including branch where known)
    +-- Trial Balance / P&L / Balance Sheet / Cash Flow
```

System virtual warehouses such as TRANSIT remain organization-wide and branch-neutral. Shared bank accounts may serve several branches. The organization-level Chart of Accounts is shared; do not fork it per branch.

## 4. Branch attribution across the ERP

### 4.1 Source-of-truth matrix

| Domain / record | Branch attribution rule | Important distinction |
|---|---|---|
| Physical Warehouse | Exactly one operational branch | Location and stock branch are derived through the warehouse |
| Warehouse Location, inventory balance, batch-location quantity | Derived through physical warehouse | Avoid duplicate branch IDs on every stock projection |
| Stock movement | Derived from its physical source/destination endpoints | A cross-branch movement has two branch endpoints |
| Inventory Transfer | Retain source branch and destination branch from source/destination warehouses | TRANSIT itself is branch-neutral |
| Sales Order / quotation | Originating/owning sales branch, selected by the business workflow | Not automatically the POS branch; service/non-stock sales still need attribution |
| Sales Delivery | Fulfillment branch derived from the issuing warehouse | May differ from the originating sales branch only through an explicit supported cross-branch fulfillment model |
| Sales Invoice / credit note | Branch on the document header, inherited by every line | A second branch means a second document (section 9.1); no line-level attribution |
| Customer Payment | Payment allocations inherit branch from settled invoices; the fund movement may use a shared account | A payment settling invoices from several branches must not be forced into one false branch |
| Purchase Order | Buying/responsible branch on the header, or an explicit organization-level procurement owner | Organization-wide procurement splits into per-branch documents, not per-line allocation |
| Purchase Receipt | Receiving branch derived from receiving warehouse | One receipt may not silently mix branches unless the document model supports it |
| Vendor Bill | Branch follows the source receipt/PO/expense allocation, on the header | A bill covering several branches is several bills (section 9.1) |
| Vendor Payment | AP allocations inherit the branches of bills; paying account may be shared | Do not assign the whole payment to one branch when it settles multiple branches |
| Sales Return / supplier return | Original document branch for commercial correction; physical restock/dispatch branch from warehouse | Credit and stock disposition are related but distinct |
| Expense / reimbursement | Responsible branch on each expense allocation | A central expense may be explicitly organization-level/unassigned |
| Payroll | Employee's effective work allocation for the payroll period | HR branch and operational branch are distinct; use an explicit mapping/allocation |
| Fixed Asset | Responsible branch/location; depreciation/disposal follows approved allocation | Asset can be centrally owned with a branch location |
| Tax payment / filing | Taxpayer/legal-entity responsibility; branch only where the tax regime or source transaction requires it | External tax branch identifiers are not Avuny branch IDs |
| POS sale / shift | Register's immutable branch snapshot | POS is a consumer and must not define the branch model |
| GL journal line | Branch dimension from the source business allocation, when known | Keep historical unknown attribution explicitly unassigned |

### 4.2 Header versus line attribution

Every commercial document belongs to exactly one branch, carried on the header and inherited by all of its lines (settled 2026-12-05, section 9.1). A second branch means a second document; a cross-branch movement is two documents, out of one branch and into the other. There is no per-line branch attribution and no per-line allocation on a single document.

For payments that settle multiple invoices/bills, the source allocations determine the branch breakdown. A shared bank account does not make all payments belong to one branch. Account ownership/availability and transaction attribution are separate questions.

Branch attribution is immutable after posting. Corrections use the source document's reversal/amendment workflow. Never backfill a historical branch unless source evidence proves it.

### 4.3 Inventory rules

Preserve the existing location-level stock model:
- physical warehouse owns the branch;
- location inherits branch from its warehouse;
- stock projections and batch quantities derive branch through location/warehouse;
- batch master remains organization + item scoped;
- stock movement endpoints remain authoritative;
- TRANSIT is branch-neutral;
- FIFO location/batch lineage remains engine-owned;
- existing organization-wide WAC pool remains unchanged unless a separately approved costing decision changes it.

Branch reports aggregate existing inventory projections and costing output. They must not create branch-specific shadow stock balances.

### 4.4 Branch access and UX

Branch member scope is organization-member scoped and enforced server-side for every branch-owned list, detail, create, update, post, reverse, report and export. RBAC action permissions, entitlements, App Mode visibility, branch scope, warehouse scope and register assignment are separate checks.

The global branch selector is operating context/filter, not authorization. It should appear wherever a workflow is branch-contextual, including Sales, Purchasing, Inventory, Accounting reports, Expenses, Assets and POS—not only in the POS shell. A page may select All authorized branches or one branch; server queries must still enforce member scope.

Shared masters such as Items and Parties remain organization-wide by default. Branch-specific pricing, assortment, reorder policy or party access require explicit extension models rather than duplicating master records.

## 5. Financial Operations across the ERP

### 5.1 Money model

Keep these separate:

1. **GL Account** — accounting classification and authoritative ledger balance.
2. **Payment Account** — an operational cash, bank, wallet or clearing destination linked to an eligible GL account.
3. **Payment Method** — how funds move (cash, transfer, card, cheque, wallet, provider rail).
4. **Provider / Rail** — external party or network involved.
5. **Source Business Document** — why the movement occurs and which invoice, bill, expense, payroll or other obligation it settles.
6. **Settlement / Reconciliation Evidence** — terminal confirmation, provider settlement batch, bank statement line, cash count or other evidence.

Never create a second mutable cash balance ledger. Account balances and cashbook derive from posted GL entries, reconciled source documents and the explicitly defined account lifecycle.

### 5.2 Cross-module settlement ownership matrix

| Business event | Source-domain owner | Shared Financial Operations responsibility | Accounting responsibility |
|---|---|---|---|
| Customer pays invoice | Customer Payment / AR | Resolve method and receiving Payment Account; capture confirmation/reference | Dr cash/bank/clearing, Cr AR |
| Direct/instant-paid sale | Sales Invoice + Customer Payment (or approved source workflow) | Resolve settlement account/method | Record sale and settlement once |
| Supplier bill paid | Vendor Payment / AP | Resolve paying account/method and disbursement evidence | Dr AP, Cr cash/bank |
| POS tender | POS coordinates; Sales Invoice + Customer Payment remain canonical | Same method/account resolution as other channels | Same canonical sales/payment journals |
| Customer refund | Sales Return + payment-refund workflow | Execute/refuse payout through eligible account and track refund/chargeback | Credit/receivable and cash/bank reversal according to approved templates |
| Supplier refund/credit | Purchasing/AP credit/refund workflow | Receive or pay funds through account controls | Settle supplier credit without re-expensing |
| Employee expense/reimbursement | HR Expenses or approved expense source | Pay claimant from approved account; support petty cash if appropriate | Expense/liability recognition stays with expense workflow |
| Payroll disbursement | Payroll | Bulk payment execution, bank file/provider integration and settlement status | Debit payroll liability, not payroll expense again |
| Asset acquisition/disposal | Purchasing / Fixed Assets | Pay vendor or receive proceeds through shared accounts | Capitalization/disposal journals owned by Accounting/Assets |
| Tax remittance/refund | Tax module / statutory liability source | Pay authority or receive refund through approved account | Settle tax liability/receivable; no duplicate tax expense |
| Petty cash purchase | HR Expenses or Treasury Voucher if no expense module owns it | Custodian, fund, receipt, approval and replenishment | Debit approved expense/asset category, credit petty cash |
| Capital, loan or other non-AR/AP funding | Treasury Voucher or dedicated financing source | Receipt/disbursement, approvals and account evidence | Post through approved financing/equity mappings |
| Cashbox/bank/wallet transfer | Treasury Transfer | Transfer state, dual-account control and evidence | Asset-to-asset entry; no income/expense |
| Inventory movement without payment | Inventory | No cash settlement unless there is a separate payment event | Stock valuation/COGS follows Inventory + Accounting |

Treasury must not replace specialized customer/vendor payments, payroll, expense or asset documents. A generic Treasury receipt/payment is allowed only when no specialized source domain owns the underlying event. Do not pay an AP bill through a generic disbursement or recognize a customer receipt twice.

### 5.3 Shared settlement service contract

Every source module that receives or pays money should call the same server-side Financial Operations boundary (exact package/service names are decided during P0). Its responsibilities include:
- resolve enabled payment method for country, direction, channel and organization policy;
- validate the selected Payment Account and its operational kind against method/direction;
- validate whether the account is shared or restricted to one or more branches;
- resolve provider/clearing account where the funds are not yet in the bank;
- record external reference/confirmation state without treating a reference as proof of payment;
- create or request the domain-owned payment posting using the existing idempotency and journal-source uniqueness rules;
- preserve organization, branch allocation, source document, audit actor and reversal linkage.

Do not let each module build its own incompatible tender/account catalogue. Do not make this service a generic authorization bypass; each source endpoint retains domain RBAC, entitlement and branch checks.

### 5.4 Payment-account scope and shared funds

A Payment Account may be:
- organization-wide/shared (for example, central bank account);
- restricted to one branch (for example, a cash drawer or petty cash fund);
- explicitly available to a selected set of branches.

Availability is not accounting attribution. A payment from the shared bank may settle liabilities belonging to multiple branches. Preserve allocations from the source documents and show the shared account separately in account reporting.

A POS drawer is normally branch-bound, but a bank account is not automatically branch-owned. Register shift cash counts are a control over a drawer, not a second GL balance.

### 5.5 Basic capability versus advanced Treasury products

Core financial settlement is not an optional POS add-on. The ERP must support basic Cash/Bank receipts and payments, account mapping, correct source-document allocation and balanced accounting regardless of whether an organization enables advanced Treasury.

Advanced capabilities may be separately entitled when they exist and are enforced:
- multiple operational accounts and advanced account administration;
- configurable country/payment-method packs and organization custom methods;
- internal transfers and generic non-AR/AP vouchers;
- petty cash funds and custodians;
- statement import, bank/provider matching and settlement batches;
- payment-provider integrations;
- cash position, cash forecast and advanced treasury dashboards.

The existing `feature.payment_accounts` key and current behavior are repository facts. Settled 2026-12-05 (section 9.1): it stays plan-gated as an advanced-account capability until pricing and packaging are decided, so do not remove it, do not bypass it and do not migrate it into the base financial foundation on your own. Source modules must use one shared account-resolution contract, preserve legacy behavior during rollout and must not duplicate payment logic.

### 5.6 Reporting

Financial reports are organization-wide by default and may be filtered by authorized branch where attribution is reliable:
- Payment Account ledger and cashbook;
- cash position, separating available cash, cash equivalents, provider clearing, restricted and in-transit balances;
- AR/AP aging and settlement by branch allocation;
- expense, payroll and asset analysis by responsible branch;
- P&L and other GL statements using branch dimensions where journal lines are attributed;
- formal Statement of Cash Flows under IAS 7 policy;
- forecast from AR/AP, payroll, commitments, budgets and other expected cash events.

Do not promise branch Balance Sheets or branch cash balances where the subledger/GL attribution is incomplete. Surface unassigned/legacy amounts explicitly. Internal transfers between cash/cash-equivalent accounts are not cash flows in the IAS 7 statement, subject to the approved cash-equivalent policy.

## 6. Global security invariants

1. Tenant/org isolation applies to every master, branch, account, source document, payment, statement and report.
2. Branch scope is checked by the server for every branch-owned record; client branch context is never trusted.
3. Source-domain RBAC, product entitlements, branch scope, warehouse scope, Payment Account availability and App Mode access are independent controls.
4. A user who can see a POS workspace is not automatically allowed to post Sales, settle money or access all branches.
5. A user who can post a payment must not thereby gain read access to unrelated invoices, payroll, bank statements or other branches.
6. Shared-bank transactions that span branches require allocation-aware access and reporting; do not leak restricted branch details through aggregate totals.
7. All posted financial documents are immutable and corrected by approved reversal/correction workflows.
8. Idempotency and unique source posting prevent retries, webhooks, imports and batch jobs from duplicating money movements.
9. Provider credentials and sensitive payment data use dedicated secrets/security boundaries; never store full card PAN/CVV or bank passwords in ordinary tables.
10. Audit actor, organization, source document, branch allocation, payment account, method, external reference, posting/reversal and approval state.

## 7. Implementation sequence — build foundations, then consumers

Do not implement the three areas as a POS feature bundle. The dependency order is:

| Wave | Deliverable | Consumers enabled |
|---|---|---|
| F0 | Cross-module source/branch/payment attribution audit and decisions | All domain owners agree who owns each fact |
| F1 | Operational Branch master, MAIN initialization, member scope and branch-aware context | All branch-aware modules |
| F2 | Warehouse-to-branch ownership and Inventory / transfer / costing integration | Inventory, Purchasing receipt, Sales delivery |
| F3 | Branch attribution contracts for Sales, Purchasing, AR/AP allocations, Expenses, Payroll, Assets, Tax and GL lines | Whole ERP transactions and reports |
| F4 | Shared Payment Account / Payment Method / settlement resolver contract and migration of existing payment paths | Sales, AR, Purchasing, AP, returns, expenses, payroll, tax, assets and POS |
| F5 | Treasury vouchers, transfers, petty cash and cash controls | Non-AR/AP cash events and branch cash operations |
| F6 | Bank statements, provider settlement and reconciliation | Finance operations across all payment channels |
| F7 | Cashbook, cash position, branch reports, IAS 7 statement and forecasting | Finance, owners and branch managers |
| F8 | POS register/shift/cashier and specialized terminal integration | POS consumes all shared capabilities |

Waves may overlap only when contracts and ownership are stable. POS UI can be developed against stable contracts, but production POS cash controls must not invent substitutes for branch scope or Financial Operations.

## 8. Required cross-module acceptance matrix

Before production release, automated tests must show at least:

- Sales: credit invoice, direct/instant-paid sale, customer payment, multi-invoice receipt and refund all choose the correct account and branch attribution.
- Purchasing: receipt, vendor bill, partial/multi-bill vendor payment and supplier credit/refund preserve branch allocation and payment account.
- Inventory: same-branch movement, inter-branch transfer, transit, adjustment, delivery and return preserve branch derivation and stock-cost invariants.
- Accounting: journals remain balanced, source-unique and immutable; branch dimensions reconcile to source modules; unassigned historical lines remain visible.
- Expenses/Payroll: branch allocations are explicit; reimbursement/payroll settlement does not duplicate expense.
- Assets/Tax: acquisition, depreciation/disposal and statutory payment settle their own liabilities through shared financial services.
- POS: register branch, shift and drawer controls use the same branch/account/method rules as the rest of the ERP.
- Security: selected-branch users cannot infer hidden records through list counts, aggregates, exports, reports, payment allocations or shared-account activity.
- Localization: English/Arabic labels, RTL and country method configuration remain consistent.

## 9. Open architectural decisions

These must be recorded as explicit owner decisions before implementation, not buried as defaults in an agent's code.

### 9.1 Settled: Branches and Treasury, 2026-12-05

Owner decision, 2026-12-05 11:47 EET (WhatsApp `wamid.HBgMMjAxMTI4NjYzNjYzFQIAEhggQUMxNTA4MTdGMzg2QzAwNDA3QUVCRTRBQUE0NzE0MDgA`, relayed by Main, answering the options as written in #773):

- **Branch hierarchy in V1: one flat list.** Operating branches are a flat list with a nullable `parent_id` that V1 does not use. A parent/region tree can arrive later as a UI and reporting change, with no data migration, because the column and its index already exist.
- **Lines in different branches on one document: not allowed.** The branch lives on the document header and every line inherits it. A second branch means a second document; a cross-branch movement is two documents, out of one branch and into the other. No per-line branch UI, no per-line allocation, and no inter-branch settlement rule is needed for a single document.
- **`feature.payment_accounts`: stays plan-gated.** It remains an advanced-account capability until pricing and packaging are decided. It is not migrated into base financial capability, and the existing entitlement is neither removed nor bypassed.

The standing constraint recorded with them: one general ledger. The operating branch is a journal dimension, the warehouse is a stock location that belongs to a branch, the HR work unit is HR data that does not post, and a Treasury financial account maps to a GL cash or bank account and settles through the same journal. No second ledger and no parallel chart of accounts.

### 9.2 Still open

- Whether a payment allocation table stores per-invoice branch breakdown or derives it from existing settlement allocations.
- Whether a single customer or vendor payment may settle invoices attributed to several branches under the header-only rule above, or must be split into one payment per branch. The settlement service must not silently pick one branch for a multi-branch settlement.
- Which modules are authorized to initiate generic treasury vouchers.
- Which account kinds and provider-clearing lifecycles are supported in each country.
- The completeness threshold for branch P&L, balance sheet and cash flow reporting.
- The minimum member scope behavior when a user has no explicit branch assignment.

No open decision permits POS-only ownership of Branches or Financial Operations.

---
End of architecture baseline.
