# Document quota matrix (APPROVED 2026-12-03)

Status: **APPROVED by Khaled, WhatsApp 2026-12-03 17:39 Cairo** (wamid `HBgMMjAxMTI4NjYzNjYzFQIAEhggQUMxRDNBNzMwNUJCREQ4OUE1MUMyMTI3MUY3OTlDRTMA`, relayed by Main). His words: "I agree with the matrix quota with some notes: 1. Important thing is those quotas will be configured in admin app. 2. CRM and HR should also have starter quotas (you can pick starter quotas) as anyway it will be configured in admin app."

Owner notes applied:
1. Every quota in this matrix is a plan entitlement value edited in the admin app. The numbers below are starter values only. No limit is hard-coded in the product code.
2. CRM and HR have starter quotas (picked by Bot-001, see the CRM and HR sections, adjustable in the admin app).

He did not answer Q1 to Q4 one by one. They are resolved below from his earlier confirmed rules where one exists, otherwise by the default stated. Anything marked DEFAULT can be changed in the admin app or by one message from him.
Source: Khaled, WhatsApp 2026-12-02 00:58 Cairo ("I am changing the document quota architecture"). Prepared by Bot-001.
Supersedes (history kept, do not delete): the 00:31 item 1 rule (invoices and bills only, one shared `limit.documents_per_month`), the 00:03 rule (orders and credit notes also counted), and D8 as first written. `limit.documents_per_month` and the transaction-root deduplication model are to be removed, not kept.

## Owner-confirmed rules (recorded 2026-12-02)

Source: Khaled via Main, WhatsApp 14:53 (wamid ending `...QUM2QjIwODBGQUNFODRCNjk5RjhDMkM2NUY4QTY1REEA`), confirming that he gave these to the bots directly. Also Khaled, WhatsApp 08:55 (wamid ending `...QUM4OEYyQjI2OTlBMEI0RDM3MTZDQTY4Q0E1QkJGQjUA`) for imports. Logged in the #479 Decisions log.

- A draft consumes a unit on first save. Delete, cancel and void never restore. Edits never consume again.
- Customer payments and vendor payments have separate monthly quotas.
- A POS sale uses exactly one POS-sale quota. Its generated invoice, payment and internal records add none.
- Limits are finite only. A missing value or -1 reads as 0.
- Assembly orders consume `limit.assembly_orders_per_month` on first save.
- Imported documents count, except an explicitly authorized initial historical migration.
- Attachments: per-file 10/25/50/50 MB and storage Free 100 MB, Pro 1 GB, Max 5 GB, Legacy 25 GB (Free/Pro/Max/Legacy).

**Approved as a whole matrix on 2026-12-03 17:39**, with the per-type Free/Pro/Max numbers as starter values (admin app edits them).

## Resolution of the open questions (2026-12-03)
- Q1 Quick sale: **a POS sale uses exactly one POS-sale quota; its generated order, delivery, invoice and payment add none.** Source: the owner-confirmed rule above (14:53 Dec 2). The "Model" paragraph and the POS note below that meter all four documents are superseded by this rule. Key `limit.pos_sales_per_month`, starter 100 / 5,000 / -1.
- Q2 System-created documents: DEFAULT as recommended. Reversals and compensation documents are exempt. User-triggered conversions count one unit of the destination type.
- Q3 Numbers: accepted as starter values, admin app edits them.
- Q4 HR and CRM: both get starter quotas (below), per owner note 2.
- Drafts burn a unit on first save and never restore: owner-confirmed rule, kept. Show used and remaining on the create screen.
- Customer and vendor payments: metered under their own keys (owner-confirmed rule).
- Offline POS over the limit: DEFAULT, the sale is accepted and flagged `over_limit`; overage is reported, not billed.

## Model (from the owner message)
- One quota per document type, each its own key `limit.<doc_type>_per_month`. No shared counter, no transaction-level dedup. An order and its invoice are two documents, one unit each.
- A unit is consumed when a new document is first persisted, drafts included. Not on form open, edit, confirm/post, cancel, void, reversal or delete (nothing is restored). Failed transactions consume nothing.
- Convert (order to invoice, etc.) consumes one unit of the destination type. Duplicate consumes one unit of the same type.
- Imports count per created document, except an explicitly authorized, audited initial historical migration.
- Offline POS: counted exactly once at sync; a sale already finalized with a receipt is never rejected at sync (usage recorded incl. overage, period from the immutable POS receipt time).
- Not counted: journal entries, stock movements, cost layers, audit rows, and other system-generated artifacts. Master records use separate record limits (`limit.<record>`), not monthly quotas.
- Ledger: one row per (organization, quota key, document id), unique index; row carries created_at, period (month in organization timezone at creation) and the timezone used. Quota check, document insert and ledger insert in one DB transaction. Only a newly inserted ledger row increments usage.
- `feature.*` says whether a module exists; `limit.*` says how many. Limits live in plan entitlements, edited in the admin app. Null or -1 is unlimited.

## Class legend
M = master record (record limit, not monthly). D = business document (monthly quota). A = internal artifact (no quota).

## Matrix
Proposed limits are my numbers for review (Free / Pro / Max / Legacy; -1 unlimited). Legacy stays unlimited. Not recommendations from the owner.

### Sales
| Type | Table | Class | Quota key | Consumes monthly | Consuming event | Free? | Proposed Free / Pro / Max |
|---|---|---|---|---|---|---|---|
| Quotation | none yet (D-CRM-10 / sales-order module: not built) | D | `limit.quotations_per_month` | yes, when built | first save | follows `feature.quotations` | 20 / 500 / -1 |
| Sales order | sales_orders | D | `limit.sales_orders_per_month` | yes | first save (draft) incl. convert from quotation | yes | 30 / 1,000 / -1 |
| Sales delivery | sales_deliveries | D | `limit.sales_deliveries_per_month` | yes | first save incl. convert from order | yes | 30 / 1,000 / -1 |
| Sales invoice | sales_invoices | D | `limit.sales_invoices_per_month` | yes | first save incl. convert from order/delivery | yes | 30 / 1,000 / -1 |
| Sales credit note | sales_credit_notes | D | `limit.sales_credit_notes_per_month` | yes | first save | yes | 10 / 200 / -1 |
| Customer payment | customer_payments | D | `limit.customer_payments_per_month` | yes | first save | yes | 30 / 1,000 / -1 |
| POS sale (quick sale) | pos_sales | saga row, not an owner-listed document | NO KEY PROPOSED | open, see Q1 | n/a | yes | n/a |
| Sales return (documents) | docs/modules/sales-return, no table (credit note path) | D | folds into credit note until built | see note | | | |

POS note: a quick sale creates an order, delivery, invoice and payment through the normal services. Under the owner's 00:58 rule each independently created document consumes one unit of its own type. This matrix therefore meters all four as independent documents by default and proposes NO separate POS quota. Any exemption for POS-generated documents would be an explicit exception to his rule and is his decision (Q1). `pos_sales` itself is the saga/idempotency row, not a document he listed.

### Purchasing
| Type | Table | Class | Quota key | Consumes | Event | Free? | Proposed Free / Pro / Max |
|---|---|---|---|---|---|---|---|
| Purchase order | purchase_orders | D | `limit.purchase_orders_per_month` | yes | first save | yes | 30 / 1,000 / -1 |
| Purchase receipt | purchase_receipts | D | `limit.purchase_receipts_per_month` | yes | first save | yes | 30 / 1,000 / -1 |
| Purchase shipment | purchase_shipments | D | `limit.purchase_shipments_per_month` | yes | first save | follows `feature.purchase_shipments` | 10 / 300 / -1 |
| Vendor bill | vendor_bills | D | `limit.vendor_bills_per_month` | yes | first save incl. convert | yes | 30 / 1,000 / -1 |
| Supplier credit note | supplier_credit_notes | D | `limit.supplier_credit_notes_per_month` | yes | first save | yes | 10 / 200 / -1 |
| Purchase return | purchase_returns | D | `limit.purchase_returns_per_month` | yes | first save | yes | 10 / 200 / -1 |
| Vendor payment | vendor_payments | D | `limit.vendor_payments_per_month` | yes | first save | yes | 30 / 1,000 / -1 |
| Payment term | payment_terms | M | `limit.payment_terms` | no | n/a | yes | 10 / 50 / -1 |

### Inventory
| Type | Table | Class | Quota key | Consumes | Event | Free? | Proposed Free / Pro / Max |
|---|---|---|---|---|---|---|---|
| Inventory adjustment | inventory_adjustments | D | `limit.inventory_adjustments_per_month` | yes | first save | yes | 10 / 300 / -1 |
| Inventory transfer | inventory_transfers | D | `limit.inventory_transfers_per_month` | yes | first save | follows `multi_warehouse` | 0 / 300 / -1 |
| Assembly order | assembly_orders | D | `limit.assembly_orders_per_month` | yes | first save | follows assembly feature | 0 / 200 / -1 |
| Inventory reservation | inventory_reservations | A | none | no | n/a | n/a | n/a |
| Stock movement (+lines) | stock_movements | A | none | no | n/a | n/a | n/a |
| Cost layers/pools/entries/allocations | inventory_cost_* | A | none | no | n/a | n/a | n/a |
| Opening stock | item opening stock movement | A | none | no | n/a | n/a | n/a |
| Bill of materials | bills_of_materials | M | `limit.boms` | no | n/a | follows assembly feature | 0 / 100 / -1 |
| Item | items | M | `limit.items` (exists) | no | | yes | 100 / 5,000 / -1 |
| Warehouse | warehouses | M | `limit.warehouses` (exists) | no | | yes | 1 / 5 / 20 |
| Batch, unit, category, assembly cost type, adjustment reason | batches, units, item_categories, assembly_cost_types, inventory_adjustment_reasons | M | no monthly quota; optional record limits later | no | | yes | unlimited |

### Finance
| Type | Table | Class | Quota key | Consumes | Event | Free? | Proposed Free / Pro / Max |
|---|---|---|---|---|---|---|---|
| Manual journal entry | journal_entries (source manual) | D | `limit.manual_journals_per_month` | yes | first save | follows `feature.manual_journals` (not on Free) | 0 / 300 / -1 |
| Automatic journal entry | journal_entries (source from documents) | A | none | no | n/a | n/a | n/a |
| Account | accounts | M | `limit.accounts` | no | | custom chart not on Free | n/a / 500 / -1 |
| Payment account | payment_accounts | M | `limit.payment_accounts` | no | | per `feature.payment_accounts` (plan availability open) | TBD |
| Accounting period | accounting_periods | A | none | no | | | |

### CRM (no quota unless the owner wants one)
| Type | Table | Class | Quota key | Consumes | Event | Free? | Proposed |
|---|---|---|---|---|---|---|---|
| Lead | crm_leads | M | `limit.crm_leads` | no | | follows `feature.crm` | 100 / 5,000 / -1 |
| Opportunity (deal) | crm_opportunities | M | `limit.crm_opportunities` | no | | | 100 / 5,000 / -1 |
| Activity | crm_activities | A | none | no | | | unlimited |
| Campaign | crm_campaigns | D | `limit.crm_campaigns_per_month` | yes | first save | follows `feature.crm_campaigns` | 2 / 50 / -1 |
| Customer-facing CRM starter set (owner note 2) | | | | | | | leads 100 / 5,000 / -1, opportunities 100 / 5,000 / -1, campaigns 2 / 50 / -1, campaign recipients per campaign 500 / 5,000 / -1 (`limit.crm_campaign_recipients`) |
| Campaign recipient | crm_campaign_recipients | A | none | no | | | |
| Contact person | not built (Party owns, D-CRM-9) | M | none in CRM | no | | | |

### HR starter quotas (owner note 2; none built yet; Bot-007). Keys follow Bot-002's names
HR starts on Pro. Free has no HR unless the plan enables `hr_core`.
| Type | Class | Quota key | Consumes | Event | Proposed Free / Pro / Max |
|---|---|---|---|---|---|
| Employee | M | `limit.employees` | no | | n/a / 25 / -1 |
| Leave request | D | `limit.hr_leave_requests_per_month` | yes | first save | n/a / 200 / -1 |
| Expense claim | D | `limit.hr_expense_claims_per_month` | yes | first save | n/a / 500 / -1 |
| Loan / advance | D | `limit.hr_loans_per_month` | yes | first save | n/a / 200 / -1 |
| Payroll run | D | `limit.hr_payroll_runs_per_month` | yes | first save | n/a / 12 / -1 |
| Payslip | A (generated by a payroll run) | none | no | | |
| Attendance record | A (system-captured) | none | no | | |
| Contract, recruitment, training, performance | M/D per HR spec; Bot-007 to propose in the HR matrix | | | | |

### Platform masters (record limits, for completeness)
Customer, supplier (party roles): `limit.customers`, `limit.suppliers`. Users, members, orgs: existing `limit.users`, `limit.members`, `limit.orgs_per_user`. Storage: `limit.storage_bytes` (exists).

## Existing things that do NOT fit the model
1. `limit.documents_per_month` and `apps/server/src/api/document-limit.ts`: a request middleware counting on `/post` before the handler, with give-back on failure. Wrong event (post, not create), wrong key, not atomic, count-back. To be removed. Open PR #492 extends it and stays on hold; its work is replaced.
2. Quick sale (`pos_sales`): one sale creates four documents (order, delivery, invoice, payment), so by his rule one sale consumes four units from four quotas. Any exemption is his explicit exception (Q1).
3. Offline POS sync: documents already finalized on a device must never be rejected at sync, so the quota service needs an "allow overage, still record" mode, used only by the sync path. The audited migration exemption needs the same mode.
4. Documents created by the system from other documents (delivery from order, invoice from delivery, reversal documents, auto credit notes, quick-sale compensation reversals, recurring documents): the rule says convert consumes one unit, but reversal and compensation documents created by the system are not independently created by a person. Needs an owner decision (Q2).
5. Drafts counted at creation: users who create and delete drafts burn quota with no restore. That is the rule as written; flagging so the 80%/100% UI explains it.
6. Quotation does not exist as a table. Key reserved, nothing to build yet.
7. Credit notes are used as the return path for sales; the sales-return module has no table yet. One key for now.
8. Imports create documents through repository writers, not the services. The shared quota service must be callable from the import writers or imports bypass it (Bot-004).
9. Manual vs automatic journals share `journal_entries`; the quota must apply to manual creation only (source field).
10. Existing documents created before the ledger exists: no ledger rows. Proposal: the first period starts empty (no backfill), so no org starts over limit.
11. Entitlement spec text (FEATURES-SPEC 4.2b, section 11 table) and `limit.storage_bytes` neighbors need rewriting once approved.

## Decisions needed from the owner
- Q1 Quick sale (explicit exception to his rule, his decision). Default in this matrix: each of the four documents a quick sale creates is independently metered (one unit each from order, delivery, invoice and payment quotas). Question: for a quick sale, which of order, delivery, invoice and payment stay independently metered, and which (if any) are POS-generated artifacts you exempt? Offline sync stays as you specified: counted exactly once at sync, a sale already finalized with a receipt is never rejected, overage is recorded (period from the immutable POS receipt time). Bot-002 proposed metering only a `pos_sale` unit; that is not in your rule, so it is listed as an option, not the default.
- Q2 System-created documents (reversals, compensation, auto-generated from a process rather than a person's convert): recommendation: exempt reversals and compensation; user-triggered conversions count.
- Q3 Free-plan numbers above are proposals; adjust.
- Q4 HR and CRM campaign quotas: keep or leave HR/CRM to record limits only?

## Implementation order after approval
(1) migration: `document_usage_ledger` + quota keys in entitlement catalog; (2) shared quota service (atomic, idempotent, overage mode); (3) integrate into each creation service; (4) remove `limit.documents_per_month` and the middleware; (5) admin config and usage report; (6) UI usage and 80%/100% notices; (7) tests incl. concurrency, retry, convert, duplicate, offline sync, import.


## Folded in from Bot-002's proposal (PR #498, closed in favor of this file)
Bot-002's full draft stays in git history as `docs/modules/saas-architecture/DOCUMENT-QUOTAS.md` on branch `bot-002/document-quota-matrix`. Points it adds, merged here so the owner reviews one matrix:
- Key names Bot-002 proposed for HR (use these if approved): `limit.employees`, `limit.hr_leave_requests_per_month`, `limit.hr_expense_claims_per_month`, `limit.hr_loans_per_month`, `limit.hr_advances_per_month`, `limit.hr_payroll_runs_per_month` (replaces my `leave_requests`, `expense_claims`, `employee_loans`, `payroll_runs`). Record limits also listed: `limit.customers`, `limit.vendors` (use `limit.suppliers` only if the party role is named supplier), `limit.users`, `limit.items`, `limit.warehouses`.
- Drafts burn quota: keep the rule, show used/remaining on the create screen.
- Documents created by the system from another document (delivery from order, invoice from several deliveries, bill from receipt): one unit of the destination type each, same for API and automatic creation; one invoice from several deliveries is one unit.
- Customer and vendor payments: metered under their own keys, generous limits (unlimited on paid plans). Owner to confirm.
- Inventory reservations: artifact, no quota. CRM campaigns: monthly quota, not on Free.
- HR lifecycle documents (applications, offers, settlements, reviews, letters, disciplinary): decide per module with Bot-007 when built; reserve keys, meter nothing until then.
- Reversal documents: a reversal journal is an artifact; a sales or purchase return is a user-created document and consumes its own unit.
- Offline POS: counted at sync; over the limit the sale is accepted and flagged `over_limit = true`. Owner to confirm whether overage is billed or only reported.
- Existing usage under the old shared counter: not back-counted; every new key starts at zero for the current month (same as my item 10).
- Cross-bot: Bot-002 builds the shared service, ledger and tests first; each module then adds one call in its create path (Bot-001 sales/purchasing/POS, Bot-006 offline POS, Bot-003 costing/assembly, Bot-005 CRM, Bot-007 HR), each after a #117 note and the owner bot's agreement.
- Differences from this file: Bot-002 recommends a single `pos_sale` unit (see Q1, not in the owner's rule) and reserves-but-does-not-meter HR; this file lists HR planned keys with proposed limits for review.
