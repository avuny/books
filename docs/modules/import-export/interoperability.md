# Interoperability: QuickBooks, Zoho, Odoo and round trips

Research date: 2026-11-28. **Verified** = read in the vendor's official help on that date (URL listed). **Unverified** = from general knowledge, must be checked against a real sample file before a profile claims support (R33). The implementing agent downloads the vendor sample files for fixtures; none are checked in yet.

## 1. Verified facts per platform

### QuickBooks Online (US help)
Sources: [common import questions](https://quickbooks.intuit.com/learn-support/en-us/help-article/import-export-data-files/common-questions-importing-data-quickbooks-online/L4OYJRFdj_US_en_US), [products and services](https://quickbooks.intuit.com/learn-support/en-us/help-article/list-management/import-products-services-quickbooks-online/L4o3mXx2u_US_en_US), [chart of accounts (global)](https://quickbooks.intuit.com/learn-support/en-global/help-article/import-export-files/import-chart-accounts-quickbooks-online/L9Res1eb1_ROW_en), [export data](https://quickbooks.intuit.com/learn-support/en-us/help-article/list-management/export-reports-lists-data-quickbooks-online/L1xleDrLp_US_en_US).
- Importable: bank data, customers, vendors, chart of accounts, products and services, invoices, bills (Advanced and higher tiers in the US), checks, class, deposits, employee, estimates, expenses, journal entries, locations, purchase orders, sales receipts, time activities.
- Formats: CSV, Google Sheets, XLS/XLSX. The first row is used for mapping and is not imported. Imports can be limited to 1,000 rows (and 2 MB for contact imports); larger files must be split.
- Order: lists first (chart of accounts, customers, vendors, employee, class, locations, products and services), then transactions in any order.
- An existing contact cannot be re-imported (rename duplicates). No bulk undo of imported contacts. Currency is not imported from a contact list; multicurrency must be on before import.
- Products: name limit 512 (new batch import) or 100 (old); SKU 100; description 4,000; categories written `Parent:Child` up to four levels; "quantity as of" date `MM/DD/YYYY` (old import also `DD/MM/YYYY`); income and expense accounts cannot be subaccounts; an overwrite option replaces values of products with the same name and cannot be undone. Product variants were removed from June 1, 2026.
- Chart of accounts columns: Account Name, Type, Detail Type, Number (optional), Currency (multicurrency only); subaccounts are expressed in the Account Name column; accounts can be imported locked.
- Export: Settings, Export data gives reports and lists as Excel files in one ZIP; non-posting transactions (estimates, purchase orders) export from their own lists. Third-party apps are suggested for full backups.

### QuickBooks Desktop (IIF)
Source: [IIF help](https://quickbooks.intuit.com/learn-support/en-us/help-article/import-export-data-files/export-import-edit-iif-files/L56LT9Z0Q_US_en_US).
- IIF can import lists and transactions, but only lists can be exported (transactions cannot). Import does not link transactions (a payment is not linked to its invoice). Leading zeros need text formatting. IIF does not move between country versions. Intuit does not support IIF problems. Price levels set per item are not exchanged.
- The "Move your lists from Desktop to Online" article says lists move by Excel or CSV and transactions are not moved by that route (source: [move lists](https://quickbooks.intuit.com/learn-support/en-us/help-article/migrate-services/move-lists-quickbooks-online/L6v7AmS9l_US_en_US), search excerpt; not fully read).

### Zoho Books
Sources: [import](https://www.zoho.com/in/books/help/import-export/import.html), [invoice import](https://www.zoho.com/us/books/kb/invoices/imp-inv.md), [export](https://www.zoho.com/us/books/help/import-export/export.html), [backup](https://www.zoho.com/us/books/help/import-export/backup-your-data.html).
- Import per module (More, Import): CSV, TSV, XLS; user picks character encoding and field delimiter; field mapping page with a "save selections for future imports" option; preview then import. Invoice import: file up to 10 MB; option to link invoices to sales orders by sales order number; default date format "select at field level" and decimal format `1234567.89`, both editable.
- Export per module: choose status and date range, optional export template (choose fields), format CSV, XLS or XLSX, optional PII inclusion, optional file password. Only the first 25,000 rows can be exported; more requires a backup.
- Data backup: one compressed file of CSV files for the modules; the download link is emailed (about 30 minutes), expires after 30 days; a new backup cannot be started for 15 days after one is initiated.

### Odoo (19.0 documentation; 17 and 18 behave the same for these points per the docs read, not checked separately)
Source: [export and import data](https://www.odoo.com/documentation/19.0/applications/essentials/export_import_data.html).
- Import on any business object: XLSX or CSV (contacts, products, bank statements, journal entries, orders). A Test button validates before import. Imports are permanent.
- External ID (`id`) column: gives each record an identifier; importing a file with External ID or Database ID updates existing records instead of creating duplicates. Conflicts if two records share an External ID.
- Relations: `Field/External ID` columns reference records by external id; relation by name works but picks the first match when names repeat (ambiguity risk); many2many values go in one cell separated by commas without spaces; one2many (order lines) uses one row per line, the first line on the order row and extra lines on following rows with the order columns empty.
- Dates: Odoo guesses the format; ISO 8601 `YYYY-MM-DD` is recommended; use date cells in XLSX. CSV formatting options include thousands separator, delimiter, quote and encoding.
- Export: "import-compatible export" option shows only importable fields; formats CSV and XLSX; large exports can time out and should be split.
- Fields not set in the file get defaults; fields set empty are written empty.

## 2. Not verified (must be checked with sample files)

- Exact column headers for QuickBooks customers, vendors, invoices, bills, journal entries and the Desktop IIF record layouts (`!TRNS`, `!SPL`, `!ACCNT`, `!CUST`, `!VEND`, `!INVITEM` header rows).
- Zoho column names per module (contacts, items, chart of accounts, invoices, bills, payments, credit notes) and which fields are required per edition. Zoho Books editions and country versions differ; the help links above are regional pages.
- Odoo model and field names (`res.partner`, `product.template`, `account.account`, `account.move`, `sale.order`, `purchase.order`, `stock.quant`) and Odoo accounting import requirements (journal, company, fiscal localization). Required fields depend on the installed apps and version.
- Whether each product accepts Arabic text, right-to-left headers and Arabic-Indic digits in import files.
Profiles ship as `PARTIAL` or `BEST_EFFORT` until fixtures prove a real import into the product (R33).

## 3. Approach

| Choice | Decision |
|---|---|
| Source profiles | Yes. Per system and version: header names, value maps, date and number format, entity layout, support level. Data in contracts, tested against fixtures. |
| Mapping templates | Yes. User layer on top (saved mappings, value maps, reference maps). |
| Dedicated adapters | Three only: QuickBooks IIF (multi-line records to rows), Odoo (one2many continuation rows and `/id` columns), Zoho backup ZIP (many CSV files). Everything else is profile data plus the shared pipeline. |
| Transformation pipeline | Shared (field-mapping.md). |
| Direct API | Not in scope. File based first. API integration (OAuth, rate limits, webhooks, sync) needs its own spec after phase 14. |

Profile shape:

```ts
type CompatibilityProfile = {
  system: "quickbooks" | "zoho" | "odoo"; edition: string; version: string; verifiedOn: string  // date
  entities: Record<EntityKey, {
    supportLevel: "FULL" | "PARTIAL" | "BEST_EFFORT" | "UNSUPPORTED"
    importLayout?: { files: string[]; headerRow: number; columns: ExternalColumn[] }
    exportLayout?: { files: string[]; columns: ExternalColumn[] }
    valueMaps: Record<string, Record<string, string>>
    requiredRefs: EntityKey[]; limits: string[]; notes: string[]
  }>
}
```
`ExternalColumn = { name, target (our field path), transform steps, required, direction }`.

## 4. Entity compatibility (to be filled with fixtures, initial expectation)

Level = the maximum claimable once fixtures exist. "Initial" is what the first release of that phase may claim.

| Our entity | QuickBooks (target model) | Zoho (module) | Odoo (model) | Notes |
|---|---|---|---|---|
| Chart of accounts | Account (Name, Type, Detail Type, Number): FULL import and export. Type mapping table ASSET, LIABILITY, EQUITY, REVENUE, EXPENSE to QB types and detail types (detail type needs a default per type, unverified list). | Chart of Accounts: PARTIAL (account type names and required fields unverified) | `account.account`: BEST_EFFORT (code, name, account type; company and chart template dependent) | Parent to `Parent:Child` in QB name. |
| Customers, vendors | Customer, Vendor lists: FULL for name, email, phone, address; currency not imported (verified) | Contacts: PARTIAL | `res.partner` (`customer_rank`, `supplier_rank` or equivalent by version, unverified): PARTIAL | One of our parties with two roles becomes two rows in QB (separate customer and vendor lists, same display name allowed across lists, unverified). Tax number mapping unverified. |
| Items | Products and Services (name, SKU, category path, prices, income and expense accounts, quantity as-of): PARTIAL (we have no SKU, G1; cost method not exported; accounts need mapping) | Items: PARTIAL | `product.template` / `product.product`: PARTIAL (variants, routes and costing method differ) | Batch and expiry flags have no equivalent in QB. |
| Opening stock | QB quantity on hand plus as-of date in the item row: BEST_EFFORT (no per-location in standard QB) | Item opening stock fields: BEST_EFFORT | `stock.quant` inventory adjustments: BEST_EFFORT | Valuation methods not equivalent (FIFO vs average vs standard cost). Report per item. |
| Opening balances | Journal entry or account beginning balance: PARTIAL | Opening balances module: BEST_EFFORT | `account.move` opening entry: BEST_EFFORT | Balanced journal lines only. |
| Sales orders, purchase orders | Estimates and Purchase Orders import (QB has PO): BEST_EFFORT | Sales Orders and Purchase Orders: BEST_EFFORT | `sale.order`, `purchase.order` with one2many lines: PARTIAL | Draft only on our side. |
| Invoices, bills, payments, credit notes | QB Invoices, Bills, Payments: export only from us (BEST_EFFORT); import to us is UNSUPPORTED until the historical documents decision (G6) | Invoices (import verified to exist): export BEST_EFFORT; import to us UNSUPPORTED | `account.move`: export BEST_EFFORT; import UNSUPPORTED | Posted accounting transactions do not transfer losslessly (tax, numbering, lifecycle differ). |
| Stock movements, cost layers | UNSUPPORTED | UNSUPPORTED | UNSUPPORTED | Calculated and not equivalent. |

## 5. Round trips

| Scenario | What works | What is lost or changed | Phase |
|---|---|---|---|
| QuickBooks to us | Lists: accounts, customers, vendors, products. Transactions only as opening balances (trial balance at the cut-over date). | SKU (no field), classes and locations, price levels, variants, sub-item hierarchy (flattened with category path), invoice-payment links, multicurrency, tax codes (mapped to bps by user), item inventory valuation. | 11 |
| Us to QuickBooks | Accounts, parties, items, open drafts as estimates or POs (best effort). | Batch and expiry, per-location stock, costing method, document numbers lifecycle, party with two roles splits. | 11 |
| Zoho to us | Contacts, items, chart of accounts; transactions only through opening balances. Backup ZIP gives all modules as CSV for analysis and selective import. | Zoho custom fields, taxes setup, project and time modules, multi-warehouse details. | 12 |
| Us to Zoho | Contacts, items, accounts, drafts as sales and purchase orders (best effort). | Same as above. | 12 |
| Odoo to us | Partners, products, accounts via External ID columns; relations via `/id`. | Variants, routes, manufacturing, analytic accounts, multi-company, tax groups, fiscal positions. | 13 |
| Us to Odoo | Partners, products, categories, accounts, stock via inventory adjustment file (best effort), sale and purchase orders (one2many rows). Our export writes External IDs (`id` = stable `avuny:` ids) so re-import updates, never duplicates (verified behavior). | Cost layers, batch details, our statuses mapped by value map, tax calculation differences. | 13 |
| Us to CSV/XLSX to us | Full for master data (AC9): same descriptors and our own `id` and `externalId` columns; documents come back as drafts only. | Anything not in `updatable`. Formula-protection apostrophe (R28) removed by the "unescape" option. | 5 to 7 |
| Full company migration | Master data plus opening balances plus open drafts. Historical posted transactions are not migrated in the first release. | Posted history, stock valuation history, costing, system generated records. Provide trial balance and stock on hand reconciliation reports in the package. | 14 |

Scopes for migration packages (export.md section 5, phase 14):
1. Master data only: accounts, parties, items, categories, units, warehouses, locations. Lossless for the supported fields.
2. Master data plus opening balances: adds a balanced opening journal (from our trial balance) and opening stock per item and location with cost. Valuation methods may differ in the target, so the package lists per item method and unit cost.
3. Historical transactions: documents exported for reference (CSV or JSON) with posted status and links; the target imports them only if it supports it (QuickBooks Desktop IIF can; others vary). Not loss free: numbering, tax rounding, linkage and stock valuation differ. Flagged PARTIAL or BEST_EFFORT per entity.
4. Full supported company data: all of the above plus open drafts and reports. The package never includes users, roles, billing or system records.

Unsupported information handling (R32): the preview, the manifest and the final report each list dropped fields and records with a code (`COMPAT_FIELD_DROPPED`, `COMPAT_RECORD_OMITTED`, `COMPAT_VALUE_APPROXIMATED`). Dropping is never silent.
Distinct capabilities: file migration (phases 11 to 14), repeatable export and import (phases 5 to 7), incremental exchange (needs change tracking: `updatedAt` filters and external ids, phase 15), bidirectional sync and direct APIs (not planned).
