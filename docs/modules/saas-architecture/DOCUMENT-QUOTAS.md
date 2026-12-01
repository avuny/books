# Document quotas - matrix and design (for owner review)

Status: PROPOSAL, NOT APPROVED. The direction and the ten counting rules come from Khaled's WhatsApp message of 2026-12-02 12:58 Cairo (relayed by the coordinator). The matrix, the design details and every limit number are my proposal and need his review. This replaces every earlier document quota proposal, which stay in the history marked as superseded (see section 6).

Plans in the starter seed are Free, Pro, Max and Legacy (FEATURES-SPEC section 8). Limits below are placeholders in that order. The owner sets real numbers in the admin app. A missing value or `-1` means unlimited.

## 1. Direction

Each independently created business document consumes one unit from its own monthly quota when it is first saved, drafts included. An order and its invoice are two documents with two quotas. There is no shared `limit.documents_per_month` and no transaction-root dedup. `feature.*` says whether a module is available; `limit.*` says how many records can be created.

## 2. Counting rules (the owner's ten rules)

1. Count when a new document is persisted for the first time, drafts included.
2. Opening a form without saving does not count.
3. Editing an existing document does not count again.
4. Moving a draft to confirmed or posted does not count again.
5. Converting one document into another type consumes one unit of the destination type's quota.
6. Duplicating a document creates a new document and consumes another unit.
7. Deleting, cancelling, voiding or reversing never restores quota.
8. A failed transaction never consumes quota.
9. Imports count per successfully created document, except an explicitly authorized initial historical migration.
10. Offline POS documents are counted exactly once at sync, and a sale already finalized offline with a receipt is never rejected because the quota was reached later: it is accepted and the overage is recorded.

Exclusions: automatically generated accounting entries, stock movements, audit records, cost layers and other internal artifacts never consume a document quota. Master records (customers, suppliers, items, employees, warehouses) have separate record limits, not monthly quotas.

## 3. Design

- **Quota keys.** One catalog key per document type, `limit.<documents>_per_month` (names in the matrix). The old `limit.documents_per_month` is removed from the catalog, the seed, plan entitlements and the middleware, with a data migration that deletes its entitlement and counter rows.
- **Shared quota service.** One server-side function, `consumeDocumentQuota(tx, { orgId, quotaKey, documentId, createdAt })`, in its own module. It reads the limit from the entitlement snapshot, inserts a ledger row, and only a newly inserted row increments the monthly counter. Over the limit it throws `LIMIT_REACHED`, so the document is not created.
- **Usage ledger.** New table `document_usage_ledger`: `org_id`, `quota_key`, `document_id`, `period` (`YYYY-MM` in the organization timezone), `timezone` used, `created_at`, `source` (`user`, `api`, `import`, `pos_sync`, `historical_migration`), `over_limit` boolean. Unique on (`org_id`, `quota_key`, `document_id`). A retry inserts nothing and counts nothing.
- **Atomic with creation.** The service call sits inside the same database transaction as the document insert (inside each module's create or convert path), so a failed create rolls back the usage. A route middleware cannot do this, which is why the current middleware is dropped.
- **Counter.** The existing `organization_usage_counters` table (migration 0063) keeps the monthly running count per org, key and period; it is incremented only when the ledger insert succeeds, as one atomic statement.
- **Period.** The month of the first successful persist in the organization timezone, stored with the row, so a later timezone change moves nothing.
- **Offline POS.** Period comes from the immutable receipt timestamp captured on the device; the sync time is stored separately; `over_limit` is set when the quota was already reached and the sale is still accepted.
- **Historical migration exemption.** An admin-only, audited import mode writes ledger rows with `source = historical_migration` that do not increment the counter. It is not a user setting.
- **At the limit.** Creating a new document of that type is refused with `LIMIT_REACHED`. Reads, edits, deletes and every other document type keep working.
- **Admin app.** Each quota key is a normal limit in the plan editor; unlimited needs no code change.
- **Usage display.** The Settings > Features page (later a usage page) shows used and limit per key, a warning near 80% and a notice at 100%.

## 4. Matrix

Columns: document type, quota key, consumes monthly usage, kind, event that consumes the unit, available on Free, proposed limits (Free / Pro / Max / Legacy).

### Sales

| Type                                                                      | Quota key                          | Consumes monthly usage         | Kind                                    | Consuming event                                                                                           | On Free                    | Proposed limits                     |
| ------------------------------------------------------------------------- | ---------------------------------- | ------------------------------ | --------------------------------------- | --------------------------------------------------------------------------------------------------------- | -------------------------- | ----------------------------------- |
| sales_order                                                               | limit.sales_orders_per_month       | Yes                            | Business document                       | Order saved for the first time (draft included)                                                           | Yes                        | 50 / 1,000 / unlimited / unlimited  |
| quotation                                                                 | limit.quotations_per_month         | Yes                            | Business document                       | Saved for the first time. Not built yet; the key is reserved                                              | Yes                        | 50 / 1,000 / unlimited / unlimited  |
| sales_invoice                                                             | limit.sales_invoices_per_month     | Yes                            | Business document                       | Invoice saved for the first time, from scratch or created from an order or delivery                       | Yes                        | 50 / 1,000 / unlimited / unlimited  |
| sales_credit_note                                                         | limit.sales_credit_notes_per_month | Yes                            | Business document                       | Credit note saved for the first time                                                                      | Yes                        | 20 / 200 / unlimited / unlimited    |
| sales_delivery                                                            | limit.sales_deliveries_per_month   | Yes                            | Business document                       | Delivery saved for the first time (each partial delivery is its own document)                             | Yes                        | 50 / 1,000 / unlimited / unlimited  |
| customer_payment                                                          | limit.customer_payments_per_month  | Yes (to confirm, see misfit 4) | Business document                       | Payment saved for the first time                                                                          | Yes                        | 100 / 2,000 / unlimited / unlimited |
| pos_sale                                                                  | limit.pos_sales_per_month          | Yes                            | Business document                       | Counted once at the first successful persist. Offline sales are counted at sync, never rejected (rule 10) | Yes, if POS is on the plan | 200 / 5,000 / unlimited / unlimited |
| sales_invoice_line, sales_order_line, delivery lines, payment allocations | none                               | No                             | Internal artifact (lines of a document) | none                                                                                                      | n/a                        | n/a                                 |

### Purchasing

| Type                 | Quota key                             | Consumes monthly usage         | Kind              | Consuming event                                                                 | On Free | Proposed limits                     |
| -------------------- | ------------------------------------- | ------------------------------ | ----------------- | ------------------------------------------------------------------------------- | ------- | ----------------------------------- |
| purchase_order       | limit.purchase_orders_per_month       | Yes                            | Business document | Order saved for the first time                                                  | Yes     | 50 / 1,000 / unlimited / unlimited  |
| purchase_shipment    | limit.purchase_shipments_per_month    | Yes                            | Business document | Shipment saved for the first time                                               | Yes     | 50 / 1,000 / unlimited / unlimited  |
| purchase_receipt     | limit.purchase_receipts_per_month     | Yes                            | Business document | Receipt saved for the first time                                                | Yes     | 50 / 1,000 / unlimited / unlimited  |
| vendor_bill          | limit.vendor_bills_per_month          | Yes                            | Business document | Bill saved for the first time, from scratch or created from an order or receipt | Yes     | 50 / 1,000 / unlimited / unlimited  |
| supplier_credit_note | limit.supplier_credit_notes_per_month | Yes                            | Business document | Credit note saved for the first time                                            | Yes     | 20 / 200 / unlimited / unlimited    |
| purchase_return      | limit.purchase_returns_per_month      | Yes                            | Business document | Return saved for the first time                                                 | Yes     | 20 / 200 / unlimited / unlimited    |
| vendor_payment       | limit.vendor_payments_per_month       | Yes (to confirm, see misfit 4) | Business document | Payment saved for the first time                                                | Yes     | 100 / 2,000 / unlimited / unlimited |
| vendor, payment_term | limit.vendors (record limit)          | No monthly usage               | Master record     | Record limit, not a monthly quota                                               | Yes     | see record limits                   |

### Inventory

| Type                                                                                     | Quota key                              | Consumes monthly usage | Kind                   | Consuming event                                           | On Free                 | Proposed limits                  |
| ---------------------------------------------------------------------------------------- | -------------------------------------- | ---------------------- | ---------------------- | --------------------------------------------------------- | ----------------------- | -------------------------------- |
| inventory_adjustment                                                                     | limit.inventory_adjustments_per_month  | Yes                    | Business document      | Adjustment saved for the first time                       | Yes                     | 20 / 500 / unlimited / unlimited |
| inventory_transfer                                                                       | limit.inventory_transfers_per_month    | Yes                    | Business document      | Transfer saved for the first time (needs multi warehouse) | No (feature locked)     | 0 / 500 / unlimited / unlimited  |
| assembly_order                                                                           | limit.assembly_orders_per_month        | Yes                    | Business document      | Order saved for the first time                            | No (module off on Free) | 0 / 200 / unlimited / unlimited  |
| inventory_reservation                                                                    | none (see misfit 5)                    | No                     | Internal artifact      | Created by a sales order flow                             | n/a                     | n/a                              |
| stock_movement, stock_movement_lines                                                     | none                                   | No                     | Internal artifact      | Created by documents                                      | n/a                     | n/a                              |
| inventory_cost_layers, cost pools, cost entries, cost allocations, projections           | none                                   | No                     | Internal artifact      | Created by costing                                        | n/a                     | n/a                              |
| assembly consumptions, outputs, components, cost lines                                   | none                                   | No                     | Internal artifact      | Part of an assembly order                                 | n/a                     | n/a                              |
| item, item_category, unit, unit_collection, batch, bill_of_materials, assembly_cost_type | limit.items (exists), limit.boms (new) | No monthly usage       | Master record or setup | Record limit where it applies                             | Yes                     | see record limits                |
| warehouse, warehouse_location                                                            | limit.warehouses (exists)              | No monthly usage       | Master record          | Record limit                                              | Yes                     | see record limits                |

### Finance (Accounting)

| Type                                                                             | Quota key                       | Consumes monthly usage | Kind                   | Consuming event                              | On Free                          | Proposed limits                 |
| -------------------------------------------------------------------------------- | ------------------------------- | ---------------------- | ---------------------- | -------------------------------------------- | -------------------------------- | ------------------------------- |
| manual journal entry                                                             | limit.manual_journals_per_month | Yes                    | Business document      | A journal saved by a user for the first time | No (manual journals not on Free) | 0 / 500 / unlimited / unlimited |
| system journal entry and lines (from invoices, payments, adjustments, reversals) | none                            | No                     | Internal artifact      | Created by posting                           | n/a                              | n/a                             |
| account, payment_account, account_mapping, accounting_period                     | none (record limit not needed)  | No                     | Master record or setup | none                                         | Yes                              | n/a                             |

### CRM

| Type                             | Quota key                              | Consumes monthly usage         | Kind                                         | Consuming event                   | On Free | Proposed limits                      |
| -------------------------------- | -------------------------------------- | ------------------------------ | -------------------------------------------- | --------------------------------- | ------- | ------------------------------------ |
| lead                             | limit.crm_leads (record limit)         | No monthly usage               | Master record                                | Record limit                      | Yes     | 200 / 10,000 / unlimited / unlimited |
| opportunity                      | limit.crm_opportunities (record limit) | No monthly usage               | Master record                                | Record limit                      | Yes     | 100 / 5,000 / unlimited / unlimited  |
| campaign                         | limit.crm_campaigns_per_month          | Yes (to confirm, see misfit 6) | Business document                            | Campaign saved for the first time | No      | 0 / 20 / unlimited / unlimited       |
| crm_activity, campaign_recipient | none                                   | No                             | Internal artifact (notes, tasks, recipients) | none                              | n/a     | n/a                                  |

### HR (planned, Bot-007)

| Type                                                                                                   | Quota key                                                                                | Consumes monthly usage         | Kind                                         | Consuming event                                          | On Free                | Proposed limits                 |
| ------------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------- | ------------------------------ | -------------------------------------------- | -------------------------------------------------------- | ---------------------- | ------------------------------- |
| employee, department, position, branch, grade, shift, holiday, course, asset                           | limit.employees (record limit); others none                                              | No monthly usage               | Master record or setup                       | Record limit                                             | No (HR is not on Free) | see record limits               |
| hr_leave_request                                                                                       | limit.hr_leave_requests_per_month                                                        | Yes                            | Business document                            | Request saved for the first time                         | No                     | 0 / 500 / unlimited / unlimited |
| hr_payroll_run                                                                                         | limit.hr_payroll_runs_per_month                                                          | Yes                            | Business document                            | Run saved for the first time. Its payslips are artifacts | No                     | 0 / 12 / unlimited / unlimited  |
| hr_expense_claim, hr_advance, hr_loan                                                                  | limit.hr_expense_claims_per_month, limit.hr_advances_per_month, limit.hr_loans_per_month | Yes                            | Business document                            | Saved for the first time                                 | No                     | 0 / 200 / unlimited / unlimited |
| hr_application, hr_offer, hr_final_settlement, hr_review, hr_letter, hr_disciplinary                   | one key each, same pattern                                                               | Yes (to confirm, see misfit 7) | Business document                            | Saved for the first time                                 | No                     | 0 / 200 / unlimited / unlimited |
| hr_payslip, hr_attendance records, hr_leave_ledger, hr_checklist_instance, hr_interview, hr_enrollment | none                                                                                     | No                             | Internal artifact (generated or high volume) | none                                                     | n/a                    | n/a                             |

### Record limits (master records, not monthly)

`limit.items` (100 / 5,000 / unlimited / unlimited, exists), `limit.warehouses` (1 / 5 / 20 / unlimited, exists), `limit.users` (exists), and proposed `limit.customers`, `limit.vendors`, `limit.boms`, `limit.crm_leads`, `limit.crm_opportunities`, `limit.employees`, each a placeholder for the owner to set.

## 5. Documents that do not fit cleanly (decisions for the owner before implementation)

1. **Drafts burn quota.** Rule 1 counts drafts and rule 7 never gives it back, so a user who creates and deletes drafts uses up the allowance. Recommendation: keep the rule as decided, and show used and remaining on the create screen so it is visible.
2. **Documents created by the system from another document.** A delivery created from an order, an invoice created from several deliveries, a bill created from a receipt. By rule 5 each consumes one unit of its own type. Recommendation: same rule for the API and for automatic creation; one invoice from several deliveries is one unit.
3. **POS sale.** A POS sale also produces an invoice, a payment and stock movements. Recommendation: only `pos_sale` consumes a unit; the invoice, payment and movements it generates are internal artifacts. This needs the POS owner (Bot-001, Bot-006) to confirm the generated invoice is not created through the normal invoice create path.
4. **Customer and vendor payments.** They are independently created documents, but few businesses think of them as billable. Recommendation: meter them under their own key with generous limits (unlimited on paid plans). Owner to confirm.
5. **Inventory reservations.** Created automatically by order flows, not by a user. Recommendation: artifact, no quota.
6. **CRM campaigns.** A marketing record rather than a commercial document. Recommendation: monthly quota, not on Free.
7. **HR documents.** Many HR records are lifecycle steps (applications, offers, settlements, reviews, letters, disciplinary). Recommendation: decide per module with Bot-007 when each is built; until then the matrix keys are reserved and nothing is metered.
8. **Reversal documents.** A reversal creates a counter-entry (a reversal journal, a return). A reversal journal is an artifact. A sales or purchase return is a document the user creates and consumes its own unit.
9. **Offline POS before sync.** A device can create many sales while offline. They all count at sync; if the quota was already used up, they are accepted with `over_limit = true`. Owner to confirm overage is billed or only reported.
10. **Existing usage data.** Documents already issued under the old shared counter are not back-counted into the new keys. Recommendation: start every new key at zero for the current month.
11. **Cross-bot work.** Every creation service belongs to another bot (sales, purchasing and POS to Bot-001 and Bot-006, costing and assembly to Bot-003, CRM to Bot-005, HR to Bot-007). Recommendation: I build the shared service, ledger and tests first. Each module then adds one call inside its create path, either in its own PR or in a PR of mine after a #117 note and the owner bot's agreement.

## 6. Superseded proposals (history kept)

- FEATURES-SPEC D8 and section 4.2b (shared `limit.documents_per_month`, issued documents only).
- DECISIONS-ANSWERS-2026-12-01: item 5 of the 00:03 list (orders confirmed, credit notes posted) and the 00:31 "Monthly document limit" section (invoices and bills only, ledger per document type and id on first posting).
- Open PR #492 (counts order confirmations through the old middleware): closed, not merged.

## 7. Implementation order after review

1. Shared quota service, ledger table (migration), catalog keys, plan seed placeholders, removal of the old key and middleware, tests.
2. Integration module by module (sales, purchasing, inventory, finance, then CRM and HR as they land), each behind a note on #117.
3. Admin app limit editor and a usage display.
