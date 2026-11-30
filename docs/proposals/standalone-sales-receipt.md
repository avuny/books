# Proposal: standalone sales receipt (cash sale)

Status: proposal, no code. Needs Khaled's decision on the open questions at the end.
Author: Avuny-Bot-001. Related: S3 in the sales and dashboard backlog, decision D15 in `docs/modules/sales-invoice-payment/PROGRESS.md`.

## What exists today

`POST /organizations/{orgId}/sales-deliveries/{id}/sales-receipt` (M7, D15). It takes a posted delivery, invoices what is not billed yet, posts the invoice (due on the invoice date) and records a posted, fully allocated customer payment (cash or bank) for the total. It composes the invoice and customer payment services. Each step is its own transaction, so a payment failure reverses the posted invoice (`SALES_INVOICE_RECEIPT_PAYMENT_FAILED`).

The web has this as a button on each posted delivery (`SalesReceiptDialog`). It is not atomic across steps. Do not claim more than that.

## The gap

Every sale today starts as a sales order, then a delivery, then the receipt. A shop counter sale has none of that up front: customer walks in, items are picked, money is taken. The user has to create and confirm an order, create and post a delivery, then press the receipt button: four screens for one sale.

"Standalone" means one request that takes the sale details and ends with a posted delivery, posted invoice and posted payment, with the normal documents behind it so stock, COGS, AR and cash all stay correct.

## What is already live on dev (reconciled)

- Sales receipt from a posted delivery (D15, 0.6.0 changelog "POS style sales receipt"): one request, 4 internal steps, with a web dialog on each posted delivery. Live.
- Quick purchase receipt ("Receive and pay"): live, but runs step by step from the browser with client-side undo (D14, 0.6.1).
- Not present: any way to start a sale without first creating and confirming an order and posting a delivery. No POS screen, no walk-in customer, no cashier flow. Search of code and docs finds no "quick sale" feature beyond the two above.

So the missing capability is only the front half: order, confirm and deliver in the same flow as the receipt. Not a second receipt engine. If Khaled's context says a POS quick sale is already live, it most likely means the delivery-based receipt above. That is the one thing to confirm with him.

## Atomicity: can the services share one transaction?

Facts from dev:
- Each posting service opens its own transaction (`repo.transaction` wraps `db.transaction`) and takes no outer transaction. Repository methods do accept a `tx`, and `batch` and `item` services already accept an optional outer `tx`. So a shared transaction is feasible by refactoring each `post` into an inner function that takes `tx` (no duplicated posting logic).
- The blocker is not atomicity but Cloudflare Workers. D14 (vendor-bill-payment PROGRESS) records that a single request composing receipt, bill and payment hit "Too many subrequests" on prod in 0.6.0 and left half-done results, so it moved to browser orchestration. The same note says the existing 4-step sales receipt works but is "closer to the limit". A full sale (order, confirm, delivery, invoice, payment) with N lines is more calls than that. One transaction does not reduce the number of database calls, so sharing it does not fix the limit.
- Browser orchestration (the D14 answer) is not atomic and has a known gap: closing the tab mid-way leaves documents posted with no automatic undo.

Unknown, needs measuring: the actual database call count of the 5 steps for a typical sale, against the Workers limit. I cannot measure that in CI. It needs a spike on a staging Worker, no prod writes.

## Options (revised)

### A. One server endpoint composing the services in one shared transaction
Refactor order confirm, delivery post, invoice post and payment post to take an outer `tx`. All or nothing, no compensation, no partial state. Risk: subrequest limit, as above. Viable only if the spike shows a typical sale fits with headroom, and it would need a cap on line count. Largest refactor, touches four posting paths, so regression risk to costing and tax needs the full int suite.

### B. Server endpoint composing the services with compensation
Rejected as a default. A failed undo leaves posted stock movement, COGS, AR and cash entries that someone must reverse by hand, and it is the same call-count risk as A.

### C. Browser orchestration like D14, plus server-side recovery (recommended now)
New "New sale" screen that calls the existing endpoints step by step (create and confirm order, create and post delivery, then the existing receipt endpoint). Each request stays small. Add what D14 listed as the follow-up: a client-supplied idempotency key per sale and a server record of sale progress, so a closed tab or lost response resumes or reverses on reopen instead of leaving silent partial state. The ledger stays correct at every step because each step is a normal posted document.

### D. First-class receipt document with its own posting
Rejected for now. It duplicates delivery, invoice and payment posting.

## Revised recommendation

1. Do not build a new endpoint yet. Run a spike to count database calls for a typical sale.
2. If the sale fits the limit with headroom, choose A (shared transaction, true atomic sale). If not, choose C (browser steps plus a server progress record).
3. Either way the first deliverable is the same: the New sale screen, walk-in customer, and real-browser e2e.

## Open questions for Khaled

1. Confirm that "POS quick sale is live" means the delivery-based receipt, and the missing part is starting a sale from scratch.
2. Walk-in customer: one shared Walk-in party per organization (recommended) or a customer on every sale.
3. Cash and bank only now (recommended), or card and split payments too.
4. Is a sale that can be resumed or reversed after a failure acceptable, or must it be all-or-nothing? All-or-nothing is only possible if the spike shows it fits the Workers limit.
5. Printed or PDF receipt: later (recommended) or now.
