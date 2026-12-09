# Tax posting through accounting

Status: Proposed. Tax never writes accounting tables. Posting goes through `postBusinessEvent` and the existing journal services. Accounting never computes tax.

## 1. What changes in accounting
Today the templates in `packages/contracts/src/accounting/posting-templates.ts` post tax to the fixed keys `INPUT_TAX` and `OUTPUT_TAX` from one `taxMinor` number per event. Under this spec the events carry a list of tax components, and each component names its own mapping key, taken from the tax code:
- `tax_code.sales_account_key` (output side), `purchase_account_key` (input side, recoverable), `withholding_asset_key`, `withholding_liability_key`, all values from `ACCOUNT_MAPPING_KEYS`. Never a raw account id.
- Seeded VAT codes map to the existing `OUTPUT_TAX` and `INPUT_TAX` keys, so existing chart accounts 2120 and 1150 keep working and old journals stay valid.
- Event input changes from `taxMinor: string` to `taxLines: { mappingKey, minor }[]` plus the legacy `taxMinor` accepted only for documents created before adoption (T1). The template emits one line per component, zero lines are dropped, and the entry must balance. The pure template is exhaustive and tested.

## 2. New mapping keys (append only, enum migration, backfill rule: unmapped until an admin maps them, refusal `TAX_ACCOUNT_MAPPING_MISSING` naming the key)
| Key | Role | Type |
|---|---|---|
| `WITHHOLDING_TAX_RECEIVABLE` | Tax withheld from us by customers, claimable against our tax | asset |
| `WITHHOLDING_TAX_PAYABLE` | Tax we withhold from vendors, owed to the authority | liability |
| `TAX_PAYABLE_OTHER` | Other taxes collected, owed to the authority (table, stamp) | liability |
| `TAX_EXPENSE_NONRECOVERABLE` | Non-recoverable tax that is expensed, not capitalised | expense |
| `INCOME_TAX_PAYABLE_EMPLOYEES` | Payroll income tax owed, defined in HR ACCOUNTING.md and shared here | liability |

HR payroll uses the same payable key and a tax code of kind `INCOME` for the numbers.

## 3. Posting per document
1. **Sales invoice, exclusive or inclusive:** Dr receivable (gross less withheld) and Dr `WITHHOLDING_TAX_RECEIVABLE` (withheld), Cr revenue (net), Cr each output tax key.
2. **Sales credit note and sales return:** reverse each original `tax_line` using the original snapshot (T9).
3. **Vendor bill and purchase receipt invoicing:** Dr received value (GRNI) or expense, Dr each recoverable input tax key, Dr the item cost or `TAX_EXPENSE_NONRECOVERABLE` for non-recoverable tax, Cr payable (gross less withheld), Cr `WITHHOLDING_TAX_PAYABLE` (withheld).
4. **Supplier credit note and purchase return:** reverse using the original snapshot.
5. **Settlement of withholding:** a payment event Dr `WITHHOLDING_TAX_PAYABLE`, Cr cash or bank, and a customer-side certificate receipt event Dr tax asset, Cr `WITHHOLDING_TAX_RECEIVABLE`. Both through the accounting payment path.
6. **Tax return settlement (v1 manual):** a manual journal by accounting users. A guided "settle VAT" event (Dr output tax, Cr input tax, Cr or Dr tax payable) is a later phase (D-TAX-11).

## 4. Rules
- **X1** Idempotent by source type and document id, as all templates.
- **X2** Same transaction as the document status change. The `tax_line` rows and the journal id are written together.
- **X3** Closed periods refuse the post and the module shows the accounting code.
- **X4** Accounting off: `JOURNAL_NOT_POSTED_MODULE_OFF` pattern, document stays unposted, tax lines exist as DRAFT lines only.
- **X5** The journal total of each tax key for a period must equal the `tax_line` totals for posted documents. A reconciliation report proves it per code and period.
- **X6** Reversal through `reverseJournalEntry`. Tax lines are marked reversed, never deleted.

## 5. Tests
Pure template tests per event (balanced, zero lines dropped, key per component). Legacy `taxMinor` path equals the new path for the same amounts. Inclusive and withholding fixtures with TEST rates. Reconciliation test between `tax_line` and journals. Closed period and module-off refusals.

## 6. Interim settlement process (recorded for #975)

There is no tax remittance/refund route, event or posting template today, and
none is added by this record. Until the guided settlement event in D-TAX-11 /
treasury F3 exists, **manual journal is the interim process** for clearing tax
liability balances. This section is that explicit record, so the gap found by
the treasury F0 audit (§11, defect 12) is a documented process rather than an
undocumented workaround.

### Before posting

1. Take the amounts from the tax reports for the period (`vat-summary`,
   `withholding`, `reconciliation` under `/organizations/{orgId}/tax/reports/`),
   not from a rate or a hand calculation. Reconciliation (X5) must agree per
   mapping key before the settlement journal is posted; a difference is
   investigated, never plugged into the settlement entry.
2. Use one manual journal per tax type, period and authority payment. Do not
   net VAT, withholding and other taxes into one entry: each liability key
   keeps its own allocation line so the period can be traced key by key.
3. The journal date is the payment (or refund receipt) date and must fall in
   an open accounting period. The entry is created as a DRAFT
   (`CreateJournalEntrySchema`) and posted by the separate post call, so a
   second pair of eyes can check it while it is still a draft.

### Allocation, method and payment-account selection

A manual journal has no allocation, method or payment-account fields, so the
interim process records them explicitly:

- **Allocation:** one line per mapping key being cleared (`OUTPUT_TAX`,
  `INPUT_TAX`, `WITHHOLDING_TAX_PAYABLE`, `TAX_PAYABLE_OTHER`), each line
  naming the account the key is mapped to for the organization. The line
  description carries the tax type and period (for example
  `VAT 2026-11 output`).
- **Payment account:** the money leg is the actual cash or bank general-ledger
  account the payment leaves (or the refund enters), chosen as that line's
  `accountId`. It is never the mapped `CASH`/`BANK` default by assumption:
  the person posting selects the account that really moved.
- **Method and reference:** the entry description records the payment method
  and the authority/bank reference (for example
  `Tax settlement VAT 2026-11, bank transfer, ref <reference>`), because the
  journal schema has no method or external-reference field. A reference is
  evidence of payment; the journal alone is not.

### Entries

Amounts below are the period totals from the reports. No statutory rate,
due date or filing figure is stated here; those stay with Khaled or his
accountant (D-TAX-3).

- **VAT, net payable, paid:** Dr `OUTPUT_TAX` (period output), Cr `INPUT_TAX`
  (period recoverable input), Cr the selected cash/bank account (net paid).
  If the liability is accrued before it is paid, credit `TAX_PAYABLE_OTHER`
  instead of cash/bank, then on payment Dr `TAX_PAYABLE_OTHER`, Cr the
  selected cash/bank account.
- **VAT, net recoverable:** either carry the excess forward by offsetting only
  the output amount (Dr `OUTPUT_TAX`, Cr `INPUT_TAX` for the same amount,
  leaving the remaining input debit in place), or, when a refund is received,
  Dr `OUTPUT_TAX`, Dr the selected cash/bank account (refund received),
  Cr `INPUT_TAX`. Which of the two applies is an accounting decision for the
  organization, not a default this process chooses.
- **Withholding remittance:** Dr `WITHHOLDING_TAX_PAYABLE`, Cr the selected
  cash/bank account. This is the manual form of the withholding settlement
  event in section 3 item 5 until that event exists.
- **Other taxes:** Dr `TAX_PAYABLE_OTHER`, Cr the selected cash/bank account.

### Correction and limits

- A posted settlement journal is corrected only by reversing it
  (`reverseJournalEntry`, X6) and posting a corrected entry. Posted lines are
  never edited or deleted.
- The interim process creates no allocation record against individual tax
  lines, no certificate tracking for `WITHHOLDING_TAX_RECEIVABLE`, and no
  branch attribution (tax lines have no branch column). Those arrive with the
  guided event, whose design is: a tax-owned settlement document naming tax
  type, period, amount per mapping key, method, external reference and an
  explicitly validated payment account resolved through the shared treasury
  settlement boundary (treasury F3), posting one balanced template event
  (Dr liability keys, Cr `INPUT_TAX` where applicable, Cr/Dr the resolved
  payment account) with source idempotency and journal reversal. That work
  needs its own issue, any migration number allocated by Bot-001 at merge
  time, and no statutory figure entered by an agent.
