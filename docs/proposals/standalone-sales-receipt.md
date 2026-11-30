# Proposal: standalone sales receipt (cash sale)

Status: proposal, no code. Needs Khaled's decision on the open questions at the end.
Author: Avuny-Bot-001. Related: S3 in the sales and dashboard backlog, decision D15 in `docs/modules/sales-invoice-payment/PROGRESS.md`.

## What exists today

`POST /organizations/{orgId}/sales-deliveries/{id}/sales-receipt` (M7, D15). It takes a posted delivery, invoices what is not billed yet, posts the invoice (due on the invoice date) and records a posted, fully allocated customer payment (cash or bank) for the total. It composes the invoice and customer payment services. Each step is its own transaction, so a payment failure reverses the posted invoice (`SALES_INVOICE_RECEIPT_PAYMENT_FAILED`).

The web has this as a button on each posted delivery (`SalesReceiptDialog`). It is not atomic across steps. Do not claim more than that.

## The gap

Every sale today starts as a sales order, then a delivery, then the receipt. A shop counter sale has none of that up front: customer walks in, items are picked, money is taken. The user has to create and confirm an order, create and post a delivery, then press the receipt button: four screens for one sale.

"Standalone" means one request that takes the sale details and ends with a posted delivery, posted invoice and posted payment, with the normal documents behind it so stock, COGS, AR and cash all stay correct.

## Options

### A. Orchestrate the existing services (recommended)

New route `POST /organizations/{orgId}/sales-receipts`:

```
{ partyId | walkIn: true, date, warehouseId, method, referenceNumber?, notes?,
  lines: [{ itemId, locationId, unitId, quantity, unitPrice?, discountRateBps?, taxRateBps? }] }
```

Steps, in order, each through the existing service (no new accounting code):
1. create sales order, confirm (reserves stock)
2. create delivery for all lines, post (stock out, COGS)
3. invoice from delivery, post
4. customer payment, post, allocate in full

Unit price defaults to the item's selling price per unit, as the order form does. The response returns the order, delivery, invoice and payment ids and numbers.

Pros: reuses everything that is tested (costing, tax, numbering, audit). Reversal uses the existing reversals. No new tables.
Cons: not atomic. A failure at step N must undo steps 1 to N-1. Needs a compensation order: reverse payment, reverse invoice, reverse delivery, cancel order. Compensation can itself fail, so the endpoint needs an explicit partial-failure result that names what is left posted.

### B. A first-class sales receipt document

New table and posting service that writes stock and journal entries directly in one transaction. Atomic, fewer documents. But it duplicates delivery, invoice and payment posting logic, adds a third path to keep in step with COGS and tax rules, and needs its own reversal, reports and dashboard wiring. Not recommended until there is a reason option A cannot meet.

### C. Do nothing in the API, make the UI faster

One web form that calls the four existing endpoints in sequence. No backend change, but compensation then lives in the browser, which can be closed mid-sale. Worse than A.

## Recommendation

Option A, in this order:
1. Service `SalesReceiptService.createStandalone` that calls the four services, with an idempotency key (client supplied) so a retry after a timeout does not sell twice.
2. Compensation with a typed result: `{ status: "COMPLETE" | "ROLLED_BACK" | "PARTIAL", posted: [...] }`. PARTIAL is surfaced to the user with the document numbers.
3. Permissions: the caller needs create and post on sales order (confirm), delivery, invoice and customer payment. One new composite permission is not needed.
4. Web: a "New sale" form (customer or walk-in, item rows, payment method) with real-browser e2e on the real API, using the seeding helpers in `apps/web/e2e/support/sales.ts`.
5. Tests: int tests for each failure point (stock short, payment rejected, period closed) proving the compensation result and that the books and stock end where they started.

## Risks and checks before building

- Stock: the order reserves stock, the delivery then consumes it. Negative stock stays governed by the item setting. A shortage fails at step 1 or 2, before any invoice exists.
- Closed accounting period: fails at step 2 or 3. Same compensation.
- Walk-in customer: needs a decision (below). Customer-less AR is not possible, so a per organization "Walk-in" customer party is the likely answer.
- Tax and rounding: unchanged, they come from the order lines. COGS rounding stays half-up as decided for #164.
- Dashboard and AR reports see four normal documents, so no widget change.
- Numbering: four numbers per sale. Acceptable for a shop that wants an audit trail, noisy for a high volume counter.

## Open questions for Khaled

1. Is "standalone" the shop counter sale described above, or something else (for example a payment received with no order at all)?
2. Walk-in customer: one shared "Walk-in" party per organization, or require a customer on every sale?
3. Payment: cash and bank only (as today), or also card and split payments?
4. Is a PARTIAL outcome acceptable (documents left posted, user told), or must a failed sale always roll back fully? Full rollback is what option B would give.
5. Printed or PDF receipt: in scope now, or later?
