# F0 Audit — Cross-domain payment, account and accounting (issue #668)

Audited against `dev` at `e61b3bb754409bf151ef7b77720f361740a2f180` by reading
source in a local clone. This is an audit of what exists, not a build: no
behaviour, schema or migration change is proposed as part of this document,
and no second payment, ledger or tax engine is proposed anywhere in it.
Weighted-average costing code was not audited. Claims below are tied to a
file and a symbol; test files are labelled **test evidence** (intended
behaviour, not proof of production behaviour). Doc claims that source
contradicts are corrected explicitly (§11, defect 13).

## 1. Scope and evidence base

Issue #668 (root of the F-series #668–#680; F1 is #669) requires: audit of
the Payment Account table/service/API/defaults, `feature.payment_accounts`
setup blockers and default-adapter wiring; a source-ownership / allocation /
method / settlement-account / provider-clearing / branch / journal map for
Sales/AR, Purchasing/AP, Returns, Expenses, Payroll, Fixed Assets, Tax and
POS; all method enums, Payment Account kind assumptions, accounting mapping
keys, source uniqueness, idempotency/reversal and migration constraints;
core Cash/Bank vs advanced account administration vs optional Treasury;
`feature.payment_accounts` on/off compatibility; and an owner-decision list
(cash/clearing classification, organisation currency, closed-period
behaviour).

`AGENTS.md` places module docs in `docs/modules/<name>/` and names no
audits directory for module series work, so this audit sits beside the
treasury tracker (`docs/modules/treasury/`). Assumptions recorded:
(1) audit path `docs/modules/treasury/F0-AUDIT.md`; (2) "exists" means
server code + schema present on this head and read, not merely listed;
(3) recommendations below are not owner approvals; (4) where a template,
mapping or adapter entry exists with no caller, it is reported as dead
surface, not as a working path.

## 2. Canonical owners (code-verified)

- **Ledger/journal:** Accounting owns chart, journal posting, periods,
  balances and statements. The single business-event journal path is
  `apps/server/src/api/modules/accounting/accounting.service.ts:
  createAccountingService.postBusinessEvent`, templated by
  `packages/contracts/src/accounting/posting-templates.ts:
  buildPostingTemplate` (23 events; lines name mapping keys, never
  accounts), written through the single creation point
  `accounting.service.ts: writeEntry` under a per-org advisory lock
  (`accounting.repository.ts: lockOrg`).
- **Payment account / method resolution:** split three ways in code.
  Marks and defaults live in
  `apps/server/src/api/modules/payment-account/payment-account.service.ts`
  (`createPaymentAccount`, `setPaymentAccountDefaults`,
  `paymentAccountsSetupMissing`); default injection lives in
  `payment-account.adapter.ts: withPaymentAccountDefaults`, wired only in
  `customer-payment/deps.ts` and `vendor-payment/deps.ts`;
  explicit-account validation lives in accounting core
  (`accounting.service.ts: postBusinessEvent` +
  `accounting.repository.ts: isPaymentAccount`). Source domains own their
  documents and allocations; no generic voucher exists.
- **Tax:** calculation in `packages/contracts/src/tax/calculator.ts:
  calculateTax`; snapshot writing/reversal in
  `apps/server/src/api/modules/tax/tax.service.ts: createTaxService`
  (`writeSnapshot`, `reverseSnapshot`, `previewLineReversal`), exposed via
  `tax/tax-port.ts: TaxPort` and `tax/deps.ts: taxReversalAdapter` /
  `taxLineReversalAdapter`. Document modules own documents; accounting owns
  templates. No second tax engine was found.
- **No second payment/ledger engine:** customer/vendor payment, expenses
  and POS all post through `postBusinessEvent`; POS owns no journal at all
  (`pos-sale/pos-sale.ports.ts: createPosSalePorts` composes the ordinary
  sales-order/delivery/invoice/customer-payment services).

## 3. What exists today

### 3.1 Payment Account core

A payment account is only a *mark* on a GL account plus kind and two
default flags: `packages/db/src/schema/accounting/payment-accounts.ts:
paymentAccounts` (`orgId`, `accountId`, `kind`, `isDefaultReceipt`,
`isDefaultPayment`; no name, currency, branch, provider/clearing
classification or soft-delete). DB-enforced: one mark per (org, account)
(`ux_payment_account_org_account`), at most one default of each direction
per org (partial unique indexes `ux_payment_account_default_receipt` /
`ux_payment_account_default_payment`), composite FK to `accounts` with
`onDelete: restrict`, and `ck_payment_account_kind: kind in
('cash','bank')`. Contracts mirror this:
`packages/contracts/src/payment-account/index.ts: PAYMENT_ACCOUNT_KINDS =
["cash","bank"]`. There is no clearing/wallet/card kind and no clearing
mapping key (`packages/contracts/src/accounting/constants.ts:
ACCOUNT_MAPPING_KEYS`).

`payment-account.service.ts: createPaymentAccount` requires the account to
be an active, postable `ASSET` at marking time, and nothing more: any
active postable asset (inventory, AR, a clearing or system account) may be
marked `cash` or `bank`; kind is caller-asserted, never derived or
cross-checked. `setPaymentAccountDefaults` takes payment-account **row**
ids, while `paymentAccountId` in the accounting event contract is a
**ledger account** id (`packages/contracts/src/accounting/schemas.ts:
paymentAccountLedgerId`) — same name, two id spaces (seam 6, defect 11).
Routes (`payment-account/hono-routes/index.ts:
createPaymentAccountRoutes`) require `read:accounting` /
`update:accounting`, have **no `feature.payment_accounts` gate**, and write
no audit log. There is no update operation; kind change is delete +
recreate, and a default mark cannot be deleted
(`deletePaymentAccount` → `PAYMENT_ACCOUNT_IS_DEFAULT`).

Setup blockers: `paymentAccountsSetupMissing` returns
`PAYMENT_ACCOUNT_REQUIRED` when there are no marks, else
`DEFAULT_RECEIPT_ACCOUNT` / `DEFAULT_PAYMENT_ACCOUNT` for a missing
default. It checks existence of flags only, not continuing eligibility
(defect 7). It is registered as
`apps/server/src/api/modules/organization-feature/feature-facts.ts:
FEATURE_SETUP["feature.payment_accounts"]`; the same file's
`FEATURE_FACTS` entry reports no disable blockers.

### 3.2 Feature definition and adapter

`feature.payment_accounts` is catalogued default-off and opt-in
(`packages/contracts/src/entitlement/catalog.ts:
ENTITLEMENT_FEATURE_CATALOG`, `OPT_IN_FEATURES`); effective means snapshot
value true and not frozen/off, missing means locked
(`packages/entitlements/src/port.ts: isFeatureEffective`).

`withPaymentAccountDefaults` is a `Proxy` intercepting only
`postBusinessEvent`. Direction sets are
`MONEY_IN = {customer_payment, customer_advance}` and
`MONEY_OUT = {supplier_payment, supplier_advance}` — direction by event
name only, method and kind ignored. Explicit `paymentAccountId` passes
through untouched (feature state not even read); feature not effective, or
effective with no default row, silently passes through to legacy CASH/BANK
mapping; otherwise the direction default's ledger id is injected. The
resolved default is **not written back** to the payment document. Adapter
reads happen before accounting takes its org lock, so a concurrent default
change or toggle is not excluded. **Test evidence:**
`payment-account.adapter.int.test.ts` ("uses the mapped account while the
feature is off, then the defaults once it is on").

### 3.3 Accounting core invariants in code

- **Balanced:** `packages/contracts/src/accounting/rules.ts:
  checkJournalLines` (2–500 lines, one positive side per line, BigInt
  debit = credit) plus DB line checks in
  `packages/db/src/schema/accounting/journal-entries.ts:
  journalEntryLines`. Balance is not DB-enforceable; `writeEntry` trusts
  its caller to have checked.
- **Source uniqueness:** partial unique index
  `ux_journal_entry_org_source` on `(orgId, sourceType, sourceId)` where
  `sourceId IS NOT NULL AND reversalOfId IS NULL`; service pre-check in
  `writeEntry` via `accounting.repository.ts: findEntryBySource`. A
  duplicate is an **error** (`JOURNAL_ENTRY_DUPLICATE_SOURCE`) creating
  nothing, not a replayed success. Template/mapping/period validation runs
  before the duplicate check, so a retry after mappings changed or the
  period closed fails with that other error; there is no payload
  fingerprint. Reposting a source after reversal is still blocked by the
  original row.
- **Immutable / reversal-only:** `updateJournalEntry` /
  `deleteJournalEntry` reject non-`DRAFT`; `reverseJournalEntry` writes a
  swapped `POSTED` entry, marks the original `REVERSED` by compare-and-set,
  and DB partial unique `ux_journal_entry_org_reversal` enforces one
  reversal. Reversal skips account-postability re-checks. No DB trigger
  prevents direct mutation of posted rows.
- **Closed period:** `assertPeriodOpen` blocks any `POSTED` entry dated in
  a `CLOSED` period (business events, manual posts, opening balances,
  reversals); a date in no period is open by default
  (`packages/db/src/schema/accounting/periods.ts: accountingPeriods`).
  Commerce callers pass no reversal date, so reversals are dated the
  original entry date and a closed period blocks reversal too.
  `closePeriod` is one-way; there is no reopen.
- **Currency:** the business-event contract has no currency field
  (`packages/contracts/src/accounting/schemas.ts: eventBase`); entries are
  stamped with org `defaultCurrency` unconditionally in
  `postBusinessEvent`. Amounts are *assumed* org-currency minor units;
  nothing validates the source document's currency. Payment accounts carry
  no currency, so a foreign-currency bank account is indistinguishable.
- **Branch:** absent. No branch column on journal header/lines, payment
  accounts, accounts/mappings, the event contract, or any commerce/expense
  document or allocation audited. Branch attribution exists only by
  joining back to the source document — and the source documents audited
  have no branch field either (warehouse/location on delivery/return/POS
  lines is the only dimension).
- **Mapping keys:** `ACCOUNT_MAPPING_KEYS` includes `CASH`, `BANK`,
  `ACCOUNTS_RECEIVABLE`, `ACCOUNTS_PAYABLE`, `CUSTOMER_ADVANCES`,
  `SUPPLIER_ADVANCES`, `INPUT_TAX`, `OUTPUT_TAX`,
  `WITHHOLDING_TAX_RECEIVABLE`, `WITHHOLDING_TAX_PAYABLE`,
  `TAX_PAYABLE_OTHER`, `TAX_EXPENSE_NONRECOVERABLE`,
  `INCOME_TAX_PAYABLE_EMPLOYEES`, `EMPLOYEE_ADVANCES`, `EMPLOYEE_LOANS`,
  `EXPENSE_CLAIMS_PAYABLE`, `GENERAL_EXPENSES`, `BANK_FEES` and
  inventory/revenue/equity keys. `TAX_PAYABLE_OTHER` and
  `INCOME_TAX_PAYABLE_EMPLOYEES` are used by no template or service path.
  Mapping targets are re-validated on every posting
  (`accounting.service.ts: resolveMapped` +
  `accounting.rules.ts: checkMappingTarget`).
- **Transactions:** production `db.transaction` is a real Neon WebSocket
  transaction (`packages/db/src/client.ts: createDbClient`,
  `createPoolTransactionRunner`); only the local test proxy without
  `LOCAL_NEON_WS_PORT` falls back to pass-through. The `AGENTS.md` D1
  statement that the driver has no rollback is stale for production
  (defect 13). Atomicity is available; §5 seam 5 and defect 1 are about
  code that does not use it for the status+journal pair.

## 4. Source-to-account-to-journal matrix (source-verified)

Method enums: `packages/contracts/src/accounting/schemas.ts:
ACCOUNTING_PAYMENT_METHODS = ["cash","bank"]` and
`ACCOUNTING_SALE_SETTLEMENTS = ["receivable","cash","bank"]`; POS has a
second vocabulary `packages/contracts/src/pos-sale/constants.ts:
POS_SALE_PAYMENT_METHODS = ["CASH","CARD"]` (CASH→cash, CARD→bank);
expenses has a third, uppercase (`packages/contracts/src/expenses/
constants.ts: EXPENSE_REIMBURSEMENT_METHODS = PAYROLL|CASH|BANK`,
`EXPENSE_PAYOUT_METHODS = CASH|BANK`). Explicit `paymentAccountId`
(ledger id) exists only on the eight money events in
`PostBusinessEventSchema`; `sale_revenue` / `sale_return_revenue` have no
such field and always settle to the mapped account. In
`postBusinessEvent` an explicit account replaces the mapped CASH/BANK
account after `isPaymentAccount` (mark exists; kind not returned) and
`checkMappingTarget` (ASSET + active + postable). **Kind is never checked
against method, and the feature flag is never checked in core** — an
explicit account is honoured with the feature on or off (**test
evidence:** `accounting.payment-accounts.int.test.ts`, which never enables
the feature).

| Path | Owner document | Method | Account selection | Clearing | Branch | Journal event | Idempotency / reversal |
|---|---|---|---|---|---|---|---|
| Sales invoice (credit) | `sales-invoice.service.ts: createSalesInvoiceService.post` | none | none | GRNI n/a; receivable | none | `sale_revenue`, settlement hardcoded `"receivable"` (cash/bank template branches are dead code) | status guard + source uniqueness; reversal blocked by posted payments/credit notes |
| Instant-paid sale (sales receipt) | `sales-invoice.service.ts: receiptFromDelivery` = invoice + fully-allocated customer payment | cash/bank on receipt input | **no `paymentAccountId` field on input**; adapter default receipt (feature on) or mapped CASH/BANK (off) | none | none | `sale_revenue` then `customer_payment` | three separate calls, no idempotency key; rollback best-effort (defect 10) |
| Customer payment | `customer-payment.service.ts: createCustomerPaymentService`, `buildAllocations` (≥1 allocation, cap = total − withheld − paid − credits, re-checked under lock) | cash/bank | explicit ledger id, else adapter default receipt (on), else mapped | none | none; allocations have no branch | `customer_payment`: Dr CASH/BANK/override, Cr `ACCOUNTS_RECEIVABLE` | DRAFT→POSTED→REVERSED; allocations stop counting when reversed |
| Customer advance | **does not exist as a document**; min-1 allocation + outstanding cap make unallocated payment impossible | — | `customer_advance` template/adapter/mapping exist with **no caller** | — | — | dead template Dr CASH/BANK, Cr `CUSTOMER_ADVANCES` | — |
| Sales credit note | `sales-credit-note.service.ts: createSalesCreditNoteService`, `checkAgainstInvoice` (cap = outstanding; paid invoice cannot be credited) | none | none; no money moves | none | none | `sale_return_revenue` settlement `"receivable"`: Dr `SALES_RETURNS` + Dr `OUTPUT_TAX`, Cr receivable; tax snapshot share via `taxReversalAdapter` | journal reversal; snapshot rows remain, reports filter POSTED |
| Sales return / refund | `sales-return.service.ts: createSalesReturnService.post` (lines vs posted delivery, `RESTOCK`/`WRITE_OFF`) | none | none; **no refund path exists anywhere** (grep `refund`: zero hits in commerce server/contracts/schema) | none | warehouse/location per line only | inventory cost only: `sale_return_inventory` (synthetic `writeOffSourceId` for write-offs); posts no revenue, tax or receivable | stock + journal reversal; credit-note guard dead (defect 4) |
| Vendor bill | `vendor-bill.service.ts: createVendorBillService.post` | none | none; no money moves | GRNI is the clearing-like account | none | `supplier_invoice`: Dr GRNI, Dr/Cr `PURCHASE_PRICE_VARIANCE`, Dr `INPUT_TAX`, Dr `TAX_EXPENSE_NONRECOVERABLE`, Cr AP (total − withheld), Cr `WITHHOLDING_TAX_PAYABLE` | reversal blocked by payments/credit allocations/returns |
| Vendor payment | `vendor-payment.service.ts: createVendorPaymentService`, mirror of customer payment | cash/bank | explicit, else adapter default payment (on), else mapped | none | none | `supplier_payment`: Dr AP, Cr CASH/BANK/override | DRAFT→POSTED→REVERSED |
| Supplier advance | **does not exist** (as customer advance) | — | `supplier_advance` template/adapter/mapping, no caller | — | — | dead template | — |
| Supplier credit note | `supplier-credit-note.service.ts: createSupplierCreditNoteService` (`priceLines`, `post`); allocations computed at post up to bill outstanding, excess = `unappliedAmount` | none | none; no money moves | GRNI | none | `supplier_credit_note`: Dr AP in full (incl. unapplied), Cr GRNI/PPV/`INPUT_TAX`/`TAX_EXPENSE_NONRECOVERABLE` | journal reversal + allocations cleared; unapplied credit trapped (defect 5) |
| Purchase return | `purchase-return.service.ts: createPurchaseReturnService.post` (`against: UNBILLED\|BILLED`) | none | none | GRNI debited again until credit note posts | location per line | `supplier_return_goods` only: Dr GRNI, Cr `INVENTORY_ASSET`; no AP, tax or money; `supplier_return` AP+tax template is dead | reversal blocked by posted credit notes (real FK link) |
| Expenses: claim | `expenses.service.ts: createExpensesService` (`decideExpenseClaim`, `reimburseExpenseClaim`); DRAFT→SUBMITTED→APPROVED\|REJECTED→REIMBURSED | `PAYROLL\|CASH\|BANK`; PAYROLL refused cleanly (`HR_EXPENSE_CLAIM_PAYROLL_REIMBURSEMENT_REFUSED`) | explicit `paymentAccountId` accepted; **feature defaults not wired** (expenses deps unwrapped), so feature-on unnamed payouts use mapped CASH/BANK | none | none anywhere | `expense_claim_approved` per category key (Dr `expenseMappingKey`, Cr `EXPENSE_CLAIMS_PAYABLE`), then `expense_reimbursement` (Dr payable, Cr cash/bank) | per-key UUIDv5 source ids; no reversal path; status-first defect 1 |
| Expenses: advance / loan | `giveExpenseAdvance`, `settleExpenseAdvance`, `recoverExpenseAdvance`, `disburseExpenseLoan` | `CASH\|BANK` | explicit accepted, defaults not wired; chosen account/method not persisted on advance/loan documents | none | none | `employee_advance_given/settled/recovered`, `employee_loan_disbursed` with keys `EMPLOYEE_ADVANCES` / `EMPLOYEE_LOANS` | settlement UUIDv5 source ids; no reversal; unrouted payroll seams `markAdvanceRecovered`, `markLoanInstallmentPaid` post nothing |
| Payroll disbursement | **not merged**: no module/contracts/schema; only `hr_payroll` planned modules, quota and soft-deps (`packages/contracts/src/modules/product-modules.ts: PRODUCT_MODULES.hr_payroll`) | planned | planned | planned | planned | no payroll event in `PostBusinessEventSchema`; `SALARIES` / `INCOME_TAX_PAYABLE_EMPLOYEES` keys unused | — |
| Fixed assets acquire/dispose | **absent**: no module/document/event; only chart scaffolding keys `FIXED_ASSETS`, `ACCUMULATED_DEPRECIATION`, `DEPRECIATION_EXPENSE` | — | manual journal only | — | — | none | — |
| Tax remittance / refund | **absent**: no route, event or template debits `OUTPUT_TAX`/`WITHHOLDING_TAX_PAYABLE` or credits `INPUT_TAX` against cash/bank; liabilities settle only by manual journal | — | none | — | none (tax lines have no branch column) | none | — |
| POS tender / card / refund | `pos-sale.service.ts: createPosSaleService.create` → `pos-sale.engine.ts: createPosSaleEngine.run` (ORDER→DELIVERY→INVOICE→PAYMENT) | `CASH\|CARD` only; no split tender, tendered/change absent | CASH: explicit or adapter default receipt/mapped CASH. CARD: explicit Card Clearing ledger id, adapter bypassed | `pos-sale.setup.ts: ensureCardClearingAccount` find-or-creates system account `CARD_CLEARING` (code 1190+) marked kind `bank`, **regardless of feature flag**; no settlement/processor/fee code exists | no shift/drawer/register/cashier field; per-line location only | invoice `sale_revenue` + payment `customer_payment`; POS allocates invoice `total`, sales receipt allocates `netDue` | strongest idempotency in commerce (client key + SHA-256 request hash + step resume); no refund/return route, sale stays COMPLETED; compensation ignores reversal outcomes |

Tax posting detail: templates support per-component `taxLines`
(`posting-templates.ts: taxComponents`) but **no caller passes them**, so
every component collapses to `INPUT_TAX` / `OUTPUT_TAX`.
`taxLines[].mappingKey` and `expenseMappingKey` accept any
`ACCOUNT_MAPPING_KEYS` value (caller-trusted). Withheld and
non-recoverable splits are wired on originals
(`vendor-bill.service.ts: post`, `sales-invoice.service.ts: post`).
Withholding is **never reversed on credits**:
`packages/contracts/src/tax/reversal.ts: reverseTaxSnapshot` /
`reverseLineTax` filter out `WITHHELD` rows and neither credit template
has a withheld leg (defect 12). Legacy documents without snapshot rows
write no tax rows (`tax.service.ts: reverseSnapshot` returns
`written: 0`) while the journal still posts legacy tax, so snapshot-based
tax reports and the GL disagree on legacy documents.

## 5. Seams and disagreement risks

1. **Method vs account vs kind are three vocabularies with no agreement
   check.** Method `cash|bank`, settlement `receivable|cash|bank`, POS
   `CASH|CARD`, expenses `CASH|BANK|PAYROLL`, and mark kind `cash|bank`
   coexist. `withPaymentAccountDefaults` ignores method;
   `isPaymentAccount` returns boolean only; `postBusinessEvent` checks
   ASSET-ness, not kind. A `cash` payment can debit a bank-kind (or Card
   Clearing) account while the document still reports cash, so
   method-based cash/bank reporting will not reconcile to account
   balances (defect 3).
2. **Clearing is marked bank.** `ensureCardClearingAccount` marks Card
   Clearing kind `bank`; it appears in `listPaymentAccounts`, counts in
   `paymentAccountsSetupMissing`, and can be set as a default
   (`setPaymentAccountDefaults` does not exclude system accounts), which
   would route ordinary customer payments into clearing. Clearing is not
   available cash, but nothing in kind, mapping keys or reporting
   distinguishes it, and no provider settlement ever drains it (defect 6).
3. **Feature on/off fork is per-path, and leaks both ways.** Adapter
   defaults apply only to customer/vendor payments (and the dead advance
   events). Expenses accept explicit accounts but receive no default, so
   feature-on expense payouts settle to mapped CASH/BANK while customer
   payments settle to the default receipt account in the same org.
   Conversely, explicit `paymentAccountId` is honoured with the feature
   off, and POS creates Card Clearing with the feature off. Direct sale
   and POS cash *do* reach the adapter (via customer payment); what lacks
   selection is the sales-receipt input field, and refunds lack a path
   entirely.
4. **Branch attribution does not exist in code** for any audited document,
   allocation or journal line (§3.3). A shared bank account settling many
   branches leaves no branch trace; a payment allocating many
   invoices/bills cannot split by branch. Header-branch attribution in
   the foundations docs is aspirational for these paths, and the
   multi-branch settlement rule is still open.
5. **Status-first expense posting commits on failure.** All six expense
   transitions write status first and return posting failure as a value
   inside the transaction callback, so the transaction commits the status
   (and any earlier per-key claim journals) with no journal for the
   failed event. Real transactions exist (§3.3); the failure is swallowed,
   not thrown. There is no repost/repair path (defect 1).
6. **Two id spaces, one name.** Defaults API takes payment-account row
   ids; payment documents, POS and the accounting event take ledger ids,
   both named `paymentAccountId`. Draft payments store the value with no
   FK and no create/update validation, so a row id or random UUID saves
   and fails only at post with a generic posting-failed error
   (defect 11). The resolved adapter default is likewise not persisted on
   the payment, and expense advance/loan documents persist neither method
   nor account — only the journal shows where money went.
7. **Dead surface overstates what exists.** `sale_revenue` /
   `sale_return_revenue` cash/bank settlement, `customer_advance`,
   `supplier_advance` and `supplier_return` templates (advances also have
   adapter entries, mappings and chart accounts) have no server caller.
   Advances and refunds are not merely unmoduled: min-1 allocation plus
   the outstanding cap make unallocated payment impossible, sales credit
   is capped at outstanding, and supplier credit excess is trapped as
   `unappliedAmount` with no apply/refund API (defect 5).
8. **Return↔credit unlinking.** Purchase return → supplier credit is a
   real FK line link with a reversal guard; sales return → sales credit
   link column `sales_credit_notes.sales_return_id` exists but is never
   written, so `sales-return.repository.ts: hasLiveCreditNote` always
   answers false (defect 4). Goods/cost reversal and revenue/tax reversal
   can drift apart in both directions. A BILLED purchase return without a
   following credit note likewise leaves AP and input tax standing while
   GRNI is debited again.
9. **Tax report vs journal.** Per-component `taxLines` are never passed
   (§4), legacy documents write no snapshot rows, partial-credit rounding
   drifts (defect 2), and withholding is not reversed on credits
   (defect 12). Each makes snapshot-based tax reports disagree with the
   GL in a different direction.
10. **Retry semantics.** Duplicate source is an error checked after
    mapping/period validation with no payload fingerprint (§3.3); repost
    after reversal is permanently blocked for that source id; document
    create/post has no client idempotency key except POS, so duplicate
    creates make duplicate drafts. Sales-receipt and POS compensation
    ignore reversal outcomes (defect 10).

## 6. Invariants: enforced vs assumed

Enforced in code/DB:

- One mark per (org, ledger account); ≤1 default receipt and ≤1 default
  payment per org; kind ∈ {cash, bank}; marked account same-org and
  undeletable while marked (`paymentAccounts` indexes/FK/check); default
  mark undeletable (`deletePaymentAccount`).
- Marked account active postable ASSET at marking time
  (`createPaymentAccount`); chosen/default account re-validated ASSET +
  active + postable at posting (`checkMappingTarget`).
- Balanced, ≥2-line, one-sided journals before posting
  (`checkJournalLines` + DB line checks); source uniqueness per
  (org, sourceType, sourceId) with reversals excluded; posted entries
  immutable through the service, correction by single reversal only.
- No POSTED entry dated in a CLOSED period, including reversals dated the
  original date (`assertPeriodOpen`); periods non-overlapping under lock;
  close is one-way.
- Mapping target type/active/postable re-checked on every posting
  (`resolveMapped`); setup blockers require ≥1 mark and both defaults
  before switch-on (`paymentAccountsSetupMissing`).
- Allocation caps re-checked under row locks at post (customer/vendor
  payments, sales credit, supplier credit cumulative quantity/value,
  returns); header amount = sum of allocations; POS idempotency key +
  request hash; expense status guards, self-approval refusal, settlement
  ≤ balance (`ck_hr_advance_settled_amount`); tax snapshot insert-only
  with unique index `ux_tax_line_doc_line_component`; payroll
  reimbursement refusal is side-effect-free.

Assumed / not enforced:

- Kind ↔ method agreement; kind ↔ account nature (any asset markable as
  cash/bank); default direction ↔ method; continuing eligibility of a
  marked/default account after marking (defect 7).
- Amounts are org-currency minor units: no currency on the event or
  payment account, journal stamped not checked, expense document currency
  stored unchecked (`expenses.service.ts: createExpenseClaim` etc.),
  payment allocation currency taken from the first allocated document and
  never compared (`buildAllocations`).
- Caller correctness of `taxLines[].mappingKey`, `expenseMappingKey`
  (any mapping key accepted, including non-expense keys), `taxMinor` vs
  `taxLines` consistency, and source-id stability per document.
- Branch attribution (absent, §3.3); provider confirmation/settlement for
  card (absent); cash-equivalent classification of clearing (kind `bank`);
  advance and refund lifecycles (absent); tax liabilities ever settled
  (no remittance path); sum of partial tax credits = original tax;
  withholding reversed on credit; posted expense documents correctable
  (no reversal path; manual journal leaves document inconsistent).
- Feature-off = legacy behaviour, only if no caller passes explicit
  `paymentAccountId` and only for adapter-wired modules.
- Immutability against direct DB writes (no DB trigger).

## 7. Compatibility: `feature.payment_accounts` on/off

Settled owner decision (foundations docs, 2026-12-05): the feature stays
plan-gated as an advanced-account capability until pricing/packaging is
decided; do not remove, bypass, or migrate it into base. In code it is
default-off and opt-in (§3.2), setup requires marks + both defaults
before switch-on, and toggling rewrites nothing posted; marks/defaults
persist while off and are reused on re-enable.

The compatibility path as actually implemented needs three qualifications:
(1) on = adapter defaults + explicit selection **for customer/vendor
payments only**; expenses get explicit selection but no default, and
sale/return settlement templates cannot name an account at all;
(2) off = legacy CASH/BANK mapping **except** explicit
`paymentAccountId` is still honoured in core, payment-account
CRUD/defaults remain fully available, and POS still creates/uses Card
Clearing; (3) effective-but-no-default silently falls back to legacy
mapping instead of failing, masking a lost default (defects 6–8).
Core Cash/Bank (mapped accounts, method enums, templates) is therefore
the regression baseline; advanced account administration (marks, defaults,
explicit selection) exists but is only partially wired; optional Treasury
(vouchers, transfers, petty cash, bank statements, provider settlement,
cashbook, forecast) does not exist in code.

## 8. Owner-decision list (recommendations are not approvals)

Already settled: feature stays plan-gated; one GL, no parallel chart.
Still needed before/within F1:

1. Cash / cash-equivalent / clearing classification policy — blocks kind
   extension and cash reporting; Card Clearing is currently kind `bank`
   and default-eligible.
2. Organisation-currency confirmation and closed-period behaviour per
   posting path, including reversal dating (original date vs open date).
3. Multi-branch settlement: one payment across branches vs split per
   branch, and whether branch is stored on documents/allocations/journal
   lines at all (currently nowhere).
4. Eligible account kinds in V1, which accounts may be marked/defaulted
   (system/clearing exclusion), and provider-clearing lifecycle per
   country.
5. Advance and refund lifecycles: whether unallocated payments, unapplied
   credits and money-out refunds are in F-series scope or explicitly out.
6. Which modules may initiate generic treasury vouchers, and advanced
   Treasury packaging/entitlement beyond `feature.payment_accounts`.

## 9. What F1 (#669) can safely build on

1. One GL and the Accounting-owned posting seam
   (`accounting.service.ts: postBusinessEvent` +
   `posting-templates.ts: buildPostingTemplate`) — build the resolver in
   front of it, not a second journal path.
2. The existing Payment Account mark/defaults model
   (`payment-accounts.ts: paymentAccounts`,
   `payment-account.service.ts`) and the adapter seam
   (`payment-account.adapter.ts: withPaymentAccountDefaults`) as the
   compatibility surface to generalise to the remaining money events.
3. The legacy CASH/BANK mapping fallback for feature-off organisations as
   the regression baseline, with the §7 qualifications made explicit in
   tests.
4. Settled decisions: feature stays plan-gated and opt-in; setup blockers
   require marks + both defaults; toggling rewrites nothing posted.
5. Source-document ownership as implemented: sales/purchasing own
   documents and allocations, expenses own claim/advance/loan, tax owns
   calculation/snapshots, POS composes ordinary sales documents — F1
   resolves accounts/methods only.

## 10. Blockers, in fix order (each with risk if not fixed)

1. **Fix status-first expense posting and add a repost/repair path
   (defect 1) before F1 routes more money through expenses.** Risk:
   silent GL/subledger divergence on every mapping/period/account failure,
   unrecoverable through the API.
2. **Extend default resolution to all money events or explicitly scope it
   out** (expense reimbursement, advance given/recovered, loan disbursed
   in `buildPostingTemplate`; expenses deps unwrapped). Risk: same org
   settles to different accounts by path; balances disagree silently.
3. **Decide clearing classification/kind and default eligibility before
   extending enums** (Card Clearing kind `bank`, default-eligible,
   created feature-off). Risk: provider receivables reported as available
   cash; ordinary receipts routed into clearing; migration churn.
4. **Enforce method↔kind agreement and explicit-account validity at
   document create/post, and resolve the `paymentAccountId` id-space
   collision.** Risk: cash/bank reporting irreconcilable to account
   balances; bogus accounts fail late with generic errors.
5. **Confirm period/currency/source-uniqueness semantics in the resolver
   contract**: reversal dating into closed periods, currency stamped not
   validated, duplicate-source as error after other validation, repost
   after reversal blocked. Risk: partial postings, duplicate journals on
   retry, foreign-currency amounts posted as org currency.
6. **Resolve the multi-branch payment rule and where branch is stored.**
   Risk: false branch attribution baked into allocations and reports, or
   branch reporting impossible from the journal.
7. **Decide advance/refund/unapplied-credit lifecycles** (dead templates
   vs real documents). Risk: F1 resolver contract misses money-in/out
   paths that users simulate by reversing payments backdated into closed
   periods.
8. **Reconcile doc drift** (defect 13) so F1 is not built on a stale
   baseline: sales-return existence, transaction-driver D1, adapter
   coverage claims.

## 11. Defects confirmed from source

Each defect below is reproduction reasoning from source read at this head;
none was executed. Each should become its own issue labelled
`agent:avuny-agent-012`, not a paragraph fix inside this audit PR.

1. **Expenses: status-first partial posting, no repair path.**
   `expenses.service.ts: decideExpenseClaim`, `reimburseExpenseClaim`,
   `giveExpenseAdvance`, `settleExpenseAdvance`, `recoverExpenseAdvance`,
   `disburseExpenseLoan` write status first and return
   `{ok: true, value: {postingFailure}}` inside the transaction callback,
   so it commits. Repro: approve a claim (or give an advance) with the
   category/HR mapping key unmapped → caller sees
   `HR_ACCOUNT_MAPPING_MISSING` (409) while the document is APPROVED/GIVEN
   with no (or partial per-key) journal; re-calling is blocked by status
   guards, settle retry would double-settle under a new UUIDv5 source id.
   Applies to any posting failure (mapping missing, accounting off,
   closed period, invalid payment account). Test-enshrined for claims in
   `expenses/__tests__/expenses.service.spec.ts`.
2. **Partial supplier-credit tax rounding drift.**
   `packages/contracts/src/tax/reversal.ts: reverseLineTax` rounds each
   credit independently (`divRoundHalfUp(r.taxMinor * creditNetMinor,
   originalNetMinor)`) with no cumulative tax cap;
   `supplier-credit-note.repository.ts: creditedSoFar` tracks quantity and
   net value only, while engine cost in the same `priceLines` function
   does use cumulative-difference rounding. Repro: bill line net 100,
   tax 14; credits of net 33/33/34 → tax 5+5+5 = 15 > 14; AP debited 115
   against an original credit of 114. Mirror case under-credits. Documented
   as a known limitation in tax PROGRESS; still violates
   sum-of-partials = original.
3. **Method/kind mismatch posts silently.** Customer payment
   `method: "cash"` with `paymentAccountId` = bank-kind or Card Clearing
   ledger account (or feature-on bank-kind default receipt + cash payment)
   posts and debits the bank account while the document reports cash:
   adapter ignores method, `isPaymentAccount` ignores kind,
   `postBusinessEvent` checks ASSET only.
4. **Dead sales-return↔credit-note guard.**
   `sales_credit_notes.sales_return_id` (FK + index) and
   `sales-return.repository.ts: hasLiveCreditNote` exist, but no contract
   field or service writes `salesReturnId`; the guard always answers
   false, so a return can be reversed while its credit note stays posted.
5. **Trapped unapplied supplier credit; impossible sales refund.** Pay a
   bill in full, return goods, post supplier credit → full AP debit,
   `unappliedAmount > 0`, no API to apply or refund it
   (`vendor-bill.service.ts: apReconciliation` only subtracts it). Mirror:
   paid sales invoice + return → credit note rejected
   (`SALES_CREDIT_NOTE_EXCEEDS_OUTSTANDING`), no refund document; only
   payment reversal dated the original payment date, blocked if that
   period is closed.
6. **Card Clearing pollutes payment accounts.**
   `pos-sale.setup.ts: ensureCardClearingAccount` creates it kind `bank`
   on any CARD sale even with the feature off; it appears in
   `listPaymentAccounts`, counts in `paymentAccountsSetupMissing`, and is
   eligible as default receipt/payment. Setting it as default receipt
   routes ordinary customer payments into clearing, which no settlement
   process ever drains.
7. **Default/setup eligibility decay.** `paymentAccountsSetupMissing`
   checks flags only; `accounting.rules.ts: checkUpdate` blocks
   deactivation only for mapped accounts and `allowPosting=false` only
   when lines exist — marks/defaults are not in `AccountUsage`
   (`accounting.repository.ts: getAccountUsage`). Repro: mark an account,
   set both defaults, deactivate it (allowed if unmapped), switch the
   feature on (setup passes), post a customer payment → adapter injects
   the default, core fails inactive. Setup says ready; every
   default-routed posting fails.
8. **Legacy CASH/BANK mapping still required when an account is chosen.**
   `postBusinessEvent` runs `resolveMapped` on all template keys before
   applying the `paymentAccountId` override. An org with a valid default
   receipt account but a missing/invalid CASH mapping fails feature-on
   customer payments despite the mapped account never being used.
   Related: payment-account writes take no org lock
   (`createPaymentAccount` / `deletePaymentAccount` /
   `setPaymentAccountDefaults` select-then-write), so concurrent create
   surfaces an unhandled unique violation instead of
   `PAYMENT_ACCOUNT_ALREADY_MARKED`, and a delete-vs-set-defaults race can
   silently lose a default, masked by adapter fallback.
9. **Withholding not reversed on credits.** `reverseTaxSnapshot` /
   `reverseLineTax` filter out `WITHHELD` rows; neither
   `supplier_credit_note` nor `sale_return_revenue` template has a
   withheld leg. Crediting a bill/invoice with withholding leaves the
   withholding payable/receivable at the original amount while AP/AR
   moves for goods+tax in full — the withheld share is double-counted.
10. **Sales-receipt / POS compensation ignores reversal failures.**
    `sales-invoice.service.ts: receiptFromDelivery` rollback ignores the
    invoice-reverse result; if reversal fails (e.g. closed period) the
    caller gets `SALES_INVOICE_RECEIPT_PAYMENT_FAILED` while a POSTED
    unpaid invoice remains. POS `compensate` in
    `pos-sale.engine.ts` likewise ignores reversal outcomes before marking
    COMPENSATED.
11. **Draft payment stores unvalidated account UUID; id-space collision.**
    No FK on `customer_payments.payment_account_id` /
    `vendor_payments.payment_account_id` and no create/update validation:
    a random UUID or the payment-account row id (the natural reading of
    the DTO) saves, then post fails generic. See seam 6.
12. **Tax liabilities have no settlement path.** No remittance/refund
    route, event or template (§4); `OUTPUT_TAX` /
    `WITHHOLDING_TAX_PAYABLE` balances can only be cleared by manual
    journal with no allocation, method or payment-account selection.
    Recorded as a defect/gap for F-series scoping, not a hidden bug.
    Resolution (#975): manual journal is explicitly recorded as the interim
    settlement process in `docs/modules/tax/ACCOUNTING.md` section 6, with
    allocation, method/reference and payment-account guidance; the guided
    settlement event remains D-TAX-11 / F3.
13. **Doc drift.** (a) `docs/modules/tax/PROGRESS.md` line 78: "A sales
    return document does not exist in the code" — literally stale
    (`sales-return` module/contracts/schema exist), substantively correct
    for tax: `sales-return.service.ts: post` posts inventory cost only and
    states nothing posts "revenue, tax or a receivable"; output-tax
    reversal lives in the unlinked sales credit note. (b) `AGENTS.md` D1
    transaction statement is stale for production (§3.3). (c) Treasury
    baseline claims of adapter coverage for "payments and advances" need
    the §3.2/§4 qualifications: advances have no document, expenses get
    no default, explicit selection bypasses the feature gate.

## 12. Method note and limits

Evidence was gathered by reading source, contracts, schema and docs in a
local clone at the head above; no repo code, tests or scripts were run, no
database was touched, and no GitHub writes were made for this audit
document itself. Behaviour claims are therefore source-reasoning, with
test files cited only as intended-behaviour evidence. Anything requiring
runtime confirmation (concurrent-write races in defect 8, exact error
surfacing in defects 1/10/11) is stated as reproduction reasoning for the
owning issue to verify with tests.
