# Egypt seed data (structure only, every rate is a draft)

Status: Proposed. A bot does not decide statutory figures. Seed rows are created as `DRAFT` with `signed_off_by` empty. Khaled or his accountant enters or confirms each rate, sets `source_ref` (law or authority notice) and signs off before a code can be ACTIVE (T4, T6, D-TAX-3). Tests use TEST fixtures, not these rows.

## 1. Seed tax codes
| system_key | kind | behavior | direction | Rate | Status |
|---|---|---|---|---|---|
| `EG_VAT_STANDARD_OUT` | VAT | ADDED | SALES | to confirm (the usual standard rate is believed to be 14 percent, unverified, enter with source) | DRAFT |
| `EG_VAT_STANDARD_IN` | VAT | ADDED, recoverable | PURCHASES | same as above | DRAFT |
| `EG_VAT_ZERO` | VAT | ZERO_RATED | BOTH | 0 | DRAFT |
| `EG_VAT_EXEMPT` | VAT | EXEMPT | BOTH | 0 | DRAFT |
| `EG_VAT_NONRECOVERABLE_IN` | VAT | ADDED, not recoverable | PURCHASES | same as standard | DRAFT |
| `EG_WHT_*` | WITHHOLDING | WITHHELD | SALES and PURCHASES | by category (goods, services, contracting, professional fees and others), rates to confirm | DRAFT, no rate |
| `EG_TABLE_TAX` | TABLE | ADDED | SALES | to confirm, applies to listed categories only | DRAFT, no rate |
| `EG_STAMP_*` | STAMP | ADDED or fixed | per case | to confirm | DRAFT, no rate |
| `EG_PAYROLL_INCOME` | INCOME | bracket set | PAYROLL | brackets, exemption and relief to confirm | DRAFT, no brackets |

Mapping keys of the seeded VAT codes: output `OUTPUT_TAX`, input `INPUT_TAX`. Withholding codes use `WITHHOLDING_TAX_RECEIVABLE` and `WITHHOLDING_TAX_PAYABLE` ([`ACCOUNTING.md`](ACCOUNTING.md)).

## 2. Seed rules and classes
Item classes: standard, zero rated, exempt, table-tax category. Party classes: registered, unregistered, withholding agent, exempt with certificate. Default `tax_rule` rows map class to code per direction, all DRAFT until the codes they point to are ACTIVE.

## 3. Rules for the seed
- Seeding runs when the organization enables `tax` and is idempotent by `system_key`. It never changes a row an organization has edited or signed off.
- Organizations outside Egypt get an empty set. A country pack is a data file, not code.
- Updating a pack adds new effective-dated rows as DRAFT for review and never touches signed-off rows.
- Statutory figures in this repo's docs and tests are fixtures only.
