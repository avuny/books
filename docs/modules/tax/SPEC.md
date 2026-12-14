# Tax module spec

Status: Proposed. Owner: none assigned. Statutory rates and thresholds are never decided by a bot. They are data, entered and signed off by Khaled or his accountant (D-TAX-3).

## 1. What exists today (verified on dev, 2026-12-01) and what this changes
| Today | Source | Under this spec |
|---|---|---|
| Per-line `tax_rate_bps` typed by the user, 0..10000, plus `tax_amount`, on sales order and invoice, purchase order, vendor bill, vendor bill receipt lines, credit notes | `packages/db/src/schema/sales/*`, `purchasing/*`, `packages/contracts/src/*/rules.ts` (`applyRateBps`) | REPLACED as the source of tax on new documents by `tax_code_id` plus a snapshot. Columns stay for old documents and as the snapshot rate. Posted documents are never rewritten |
| Exclusive tax only, rounded per line | `purchase-order/rules.ts` `calcLine` | Replaced by the shared calculator (section 5). Per-line rounding stays the default mode |
| Accounting keys `INPUT_TAX` (1150) and `OUTPUT_TAX` (2120), used in purchase, return, credit note and sales templates | `accounting/posting-templates.ts`, `chart-of-accounts.ts` | REUSED unchanged. New keys appended for withholding and other taxes ([`ACCOUNTING.md`](ACCOUNTING.md)) |
| Docs say `taxCodeId` is "resolved by the tax service", and `feature.tax_rates` exists in FEATURES-SPEC | `sales-order/SPEC.md`, `saas-architecture/FEATURES-SPEC.md` | This module is that tax service. `feature.tax_rates` is replaced by the product module gate (D-TAX-9) |
| Party tax profile and identifiers mentioned, no table | `sales-order/SPEC.md` | Tax registration numbers and tax profile live here as `tax_party_profile` (section 4), linked to Party by id |
| No withholding, no non-recoverable tax, no tax reports, no effective dating | none | New |

Compatibility rule T1: a document created before adoption keeps its `tax_rate_bps`, amounts and journal. A module adopts tax codes in its own PR (IMPLEMENTATION-PLAN section 3). During transition a line has either `tax_code_id` (new) or a legacy rate with no code (old), never both, and the server rejects a mix.

## 2. Goals
- One place for tax definitions, used by sales, purchasing, expenses, HR payroll and later POS.
- Egypt first (VAT, withholding, income tax, table tax and similar types as data), no country logic in code.
- Exact integer math in bigint minor units, the organization currency only (no multi-currency in v1).
- Effective-dated rules, so a rate change never alters history, and a late-dated document picks the rate valid on its tax date.
- Posting only through accounting.

## 3. Non-goals in v1
E-invoicing or tax authority submission (an adapter later, D-TAX-10), return filing forms, multi-currency tax (owned by the currency module, see T3), tax on stock valuation, automatic statutory updates from the web, bot-entered statutory figures.

## 4. Data model (proposal, all rows organization scoped, ids are ULIDs, money bigint minor units, rates integer basis points or scaled micro-percent per D-TAX-5)
- `tax_code`: id, code (unique per org), name en/ar, kind (`VAT`, `WITHHOLDING`, `INCOME`, `TABLE`, `STAMP`, `OTHER`), direction (`SALES`, `PURCHASES`, `BOTH`, `PAYROLL`), behavior (`ADDED`, `INCLUDED`, `WITHHELD`, `EXEMPT`, `ZERO_RATED`), recoverable (bool, input tax only), status (`DRAFT`, `ACTIVE`, `INACTIVE`), signed_off_by, signed_off_at, system_key (for seeded rows), created_at, updated_at.
- `tax_rate`: id, tax_code_id, rate (basis points), effective_from (date), effective_to (date, null means open), version_id, note. Ranges for one code never overlap (exclusion constraint). A rate row is never edited once any document used it, a new row ends the old one.
- `tax_group`: a code that expands to several components applied in order (for example VAT plus table tax). `tax_group_member`: group id, tax_code_id, position, base (`NET`, `NET_PLUS_PREVIOUS`), compound flag.
- `tax_rule` (data-driven mapping, evaluated top to bottom, first match wins): id, priority, effective_from, effective_to, conditions (item tax class, party tax class or profile, direction, document type, region), result (`tax_code_id` or group id). Used to default a code on a line without hard coding.
- `tax_class` (item and party classes, for rules), `tax_party_profile` (party id, registration number, tax authority office, classes, withholding applicability flags, exemption certificate reference and validity dates).
- `tax_bracket_set` and `tax_bracket` (for progressive income tax): set id, effective dating, ordered brackets (lower bound, upper bound, rate, fixed amount), personal exemption and annual relief as named parameters. Used by HR payroll through the calculator, never by HR code.
- `tax_rounding_policy` (org level): mode `PER_LINE` (default) or `PER_DOCUMENT`, rounding `HALF_UP`, unit minor units.
- `tax_line` (snapshot table, written by the owning document in the same transaction): document type, document id, line id, tax_code_id, rate_version_id, rate_bps, behavior, base minor, tax minor, recoverable flag, tax date, posted journal id.
- Every statutory item row carries `source_ref` (law or authority notice reference, text) so an auditor can see where a number came from.

## 5. Calculator (single pure function in contracts, used by server and web preview)
Input: lines (net or gross amount minor, quantity not needed, tax_code or group id, behavior override not allowed), tax date, direction, policy. Output per line: net, tax components (code, base, rate_bps, tax minor), gross, withheld amount, and document totals.
- **Exclusive (ADDED):** tax = round(net x rate_bps / 10000), gross = net + tax.
- **Inclusive (INCLUDED):** gross is entered, net = round(gross x 10000 / (10000 + rate_bps)), tax = gross - net. The tax is always the remainder so net + tax equals gross exactly.
- **Group:** components in order. `NET` base uses the line net for each. `NET_PLUS_PREVIOUS` (compound) uses net plus the earlier components. Each component rounds on its own and the line tax is their sum.
- **Withholding (WITHHELD):** computed on the stated base (net or gross, per code `withholding_base`), never added to the invoice total. It reduces the cash settled: receivable or payable net of withholding, with the withheld amount booked to a withholding account (ACCOUNTING.md 3.4). The document shows total, withheld, and net due.
- **Exempt and zero-rated:** tax is 0 and the line still records the code, because reports separate them.
- **Rounding:** `PER_LINE` rounds each component per line and sums. `PER_DOCUMENT` sums unrounded numerators per code and rounds once per code per document, with the residual assigned to the largest line so line taxes sum to the document tax. Both are deterministic and tested for bound cases. Half up on integer arithmetic only, no floats. Negative amounts (returns and credit notes) round symmetrically (half away from zero) so a credit note reverses the original tax exactly (T9).
- **Bounds:** inputs and outputs are checked against the module max minor amount constants. Overflow is refused with a stable code.
- **Progressive brackets:** `calcProgressive(base, bracketSet, periodScale)` returns tax per bracket for the stated period. Annualization, exemptions and relief are parameters of the set, not code.

## 6. Effective dating and versions
- The tax date of a document is its invoice date, bill date, or payroll period end, set by the owning module and stored on the snapshot. The lookup is `rate where effective_from <= tax_date and (effective_to is null or tax_date < effective_to)`.
- Changing a rate means adding a row that closes the previous one, in one transaction, with `signed_off_by` for statutory kinds.
- A document keeps its snapshot. Reversal and credit notes use the snapshot of the original document, not the current rate (T9).
- A date with no rate for an ACTIVE code is refused with `TAX_RATE_NOT_EFFECTIVE`, not silently zero.
- Activation of any code of kind `VAT`, `WITHHOLDING`, `INCOME`, `TABLE` or `STAMP` requires sign-off recorded by a user with `signoff:tax_code`. A bot cannot sign off (D-TAX-3).
- The sign-off reviews the code as a whole: its rate set, the recoverable flag and the source ref. Adding a rate or changing one of those fields clears the sign-off; a statutory ACTIVE code returns to DRAFT until a person re-signs (review, 3 Dec 2026).

## 7. Integration contracts (how other modules use it)
| Module | Use |
|---|---|
| Sales order, invoice, credit note, delivery | Line carries `tax_code_id` (default from `tax_rule` using item class, party profile, direction SALES). Server calls the calculator, writes `tax_line`, stores snapshot columns. Posts output tax to `OUTPUT_TAX` and withholding to the withholding asset key |
| Purchase order, receipt, vendor bill, supplier credit note | Same with direction PURCHASES. Recoverable input tax goes to `INPUT_TAX`, non-recoverable tax is added to the item cost or expense (T10) |
| Expenses (HR and general) | Claims with tax: input tax if recoverable, else part of the expense |
| HR payroll | Income tax and withholding amounts come from `calcProgressive` or a flat code through the same service via `TaxCalculationPort`. HR stores the result and parameters (version id), never a rate. HR rule sets for social insurance remain in HR (they are not taxes) unless D-TAX-8 moves them here |
| Accounting | Receives tax totals per code through posting events (ACCOUNTING.md). Accounting never computes tax |
| Reports | Tax reports read `tax_line` joined to posted journals only |
| Dashboard | A VAT payable widget may read the report service, never tables |

Port: `TaxCalculationPort.calculate(orgId, input)` is the only entry. A module that has `tax` switched off keeps the legacy rate path (T1) and stores no `tax_code_id`. Turning `tax` on never changes old documents.

## 8. Rules
- **T1** Compatibility as in section 1. No rewrite of posted documents.
- **T2** All amounts bigint minor units. Strings in contracts. No floats anywhere, including bracket tables.
- **T3** Amounts are organization-currency minor units now. Currency and multi-currency belong to the currency module (Bot-002, a separate cross-module refactor). This module declares a dependency on it and does not design it: when it lands, `tax_line` gains the currency fields it defines and the calculator takes its rounding unit from it. Until then a foreign currency document is refused for tax codes.
- **T4** Rates, brackets, thresholds and exemptions are data with effective dates. No statutory number in code, tests use TEST rates (for example 1000 bps) clearly named as fixtures.
- **T5** Rows used by a document are immutable. Corrections are new rows.
- **T6** Every statutory row has `source_ref` and sign-off before ACTIVE.
- **T7** Tax is computed on the server. The web calculator is a preview using the same contracts function.
- **T8** The calculator is pure and deterministic, with property tests: inclusive then exclusive round trip within one minor unit, line sums equal document sums, credit note equals original negated.
- **T9** Returns and credit notes use the original snapshot.
- **T10** Non-recoverable input tax is part of cost (inventory cost layer or expense), recorded in `tax_line` with `recoverable = false`.
- **T11** Withholding never changes the invoice total. It changes settlement and has its own report and certificate reference field.
- **T12** Posting only through accounting, same transaction as the document status change (ACCOUNTING.md rule X2).
- **T13** Tax settings need permissions, and sign-off is a separate permission.
- **T14** Changes to codes, rates, rules and sign-off write activity log entries with before and after.
- **T15** Deactivating a code hides it from new documents, existing documents keep it. Codes are never deleted once used.
- **T16** Tenant isolation: every table has organization id, composite foreign keys, row level tests like other modules.

## 9. API (proposal)
Prefix `/organizations/{orgId}/tax`: `/codes`, `/rates`, `/groups`, `/rules`, `/classes`, `/party-profiles`, `/bracket-sets`, `/policy`, `POST /calculate` (preview, no write, permission `read:tax_code`), `/reports/vat-summary`, `/reports/withholding`, `/reports/tax-lines`. Standard envelopes and error codes (`TAX_CODE_NOT_FOUND`, `TAX_CODE_INACTIVE`, `TAX_RATE_NOT_EFFECTIVE`, `TAX_RATE_OVERLAP`, `TAX_SIGNOFF_REQUIRED`, `TAX_CURRENCY_UNSUPPORTED`, `TAX_ACCOUNT_MAPPING_MISSING`, `TAX_LEGACY_MIXED_LINE`).

## 10. UI
Sidebar group Settings or Accounting (D-TAX-7), item "Taxes" with tabs: Tax codes, Groups, Rules, Classes, Party profiles, Brackets, Policy. Reports under accounting reports: VAT summary, Withholding, Tax lines. Document forms show a tax code select (default from rules), inclusive indicator, per-line tax, withheld amount and net due. All text en and ar, RTL checked, empty and error states, screenshots required for UI phases.

## 11. Security and audit
Read, write, and sign-off are separate permissions. Party tax registration numbers are business data, shown to roles with `read:tax_party_profile`. Activity log for every change. No tax number in logs beyond the last four characters.
