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
