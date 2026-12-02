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

## Decisions (Khaled, WhatsApp 2026-12-01 19:37, recorded in `docs/decisions/DECISIONS-ANSWERS-2026-12-01.md`)
1. Standalone quick sale is approved (D-4 A): a sale without a sales order or delivery first, reusing inventory, sales, payment and accounting services. The delivery-based receipt stays.
2. One system-managed Walk-in Customer per organization (D-5 A). No new customer per anonymous sale.
3. Payments (D-6 B): cash, bank and card, split payments allowed. Card means recording a card payment through accounting mappings. No gateway or terminal integration.
4. Reliability (D-7 A): investigate transaction limits first. Prefer all-or-nothing. Otherwise safe resumable or reversible processing. Idempotency, duplicate prevention, explicit failure states and safe retries are mandatory. Never silently leave a partly finished financial transaction.
5. Receipt (D-8 B): customer-facing printable/PDF receipt in the first version on the existing document infrastructure. No template designer, no printer integration.

## Spike findings (read from dev code, 2026-12-01; not a Worker measurement)
- `packages/db/src/client.ts`: plain queries use the Neon HTTP driver, so every plain query is one `fetch`, which counts as one Worker subrequest. `db.transaction` opens one WebSocket pool and runs BEGIN, the statements and COMMIT on that one connection. A pool is created per transaction call.
- Consequence: the "Too many subrequests" failure in v0.6.0 came from many plain HTTP queries plus several transactions in one request. A sale whose steps all run through one shared transaction handle would cost one WebSocket connect plus the few reads done before it. Whether a WebSocket and the statements on it count against the limit is not stated by Cloudflare. It must be measured on a staging Worker, never on production.
- `receiptFromDelivery` (sales-invoice.service.ts) is create invoice, post, create payment, post, each its own transaction, with compensation (reverse) on failure. It has no idempotency key, so a retry after a lost response can double post.
- Each repository already exposes `transaction(fn)` and accepts `tx`, so an outer-transaction refactor is possible but touches four posting paths and needs the full integration suites (costing, tax, accounting).

## Decision on build approach (D-7)
Build the resumable path first, because it is safe without the measurement and it is required in either case:
1. **Sale record** (`pos_sale`, append-only migration at the next free number, D-9): `id`, `organization_id`, client `idempotency_key` (unique per organization), `status` (`PENDING`, `ORDER_DONE`, `DELIVERED`, `INVOICED`, `PAID`, `COMPLETED`, `FAILED`, `REVERSED`), the ids of the created order, delivery, invoice and payments, `failed_step`, `error_code`, timestamps. Tenant isolation and permission checks like the other sales documents.
2. **One server endpoint `POST /organizations/{orgId}/pos-sales`** takes the lines, walk-in or chosen customer, split payments and the idempotency key. A repeat call with the same key returns the stored result or resumes from the last finished step. It never creates a second document.
3. Each step runs as its own small unit and writes the sale record in the same unit. A failure leaves an explicit `FAILED` state with the failed step. The server then reverses completed steps in reverse order. If a reversal fails the sale stays `FAILED` and is shown on a "needs attention" list. It is never silent.
4. Stock check before posting; walk-in customer created once per organization by the service (system-managed, not editable, not deletable).
5. If the staging measurement shows one shared transaction fits with headroom, swap the step runner for a single transaction later. The endpoint, record and tests do not change.

## Build order
1. This proposal merged with the decisions (this PR).
2. Phase 0 checks recorded in PROGRESS: payment methods and how a card method maps to accounts, what the delivery and invoice services need from a counter sale (warehouse, price, tax), the document layer for the PDF receipt.
3. Contracts and migration (`pos_sale`, walk-in customer flag), service, route, route integration tests (idempotent retry, each failure point, reversal, tenant isolation, permissions, stock refusal, split payments sum to total, card mapping).
4. New sale screen (en, ar, RTL, mobile) with real-browser e2e and inspected screenshots, printable receipt.
5. Spike on a staging Worker to count subrequests. No production writes.

## Not decided
Which accounts card payments map to (needs the accountant's mapping, D-HR style approval does not apply here; a default account mapping is proposed in Phase 0 and shown to Khaled). Whether the walk-in customer can have a credit limit (assumed none).
