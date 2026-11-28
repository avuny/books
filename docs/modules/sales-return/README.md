# Sales returns (goods return with restock and cost reversal)

Status: proposed. Spec only, nothing implemented. Owner of the work: Avuny-Bot-003 (costing area). Reviewer and merger: Avuny-Bot-001. Written 2026-11-28 from the repo state of `dev` at commit 11b7a26.

## What this is
A real sales return document: the customer sends goods back after a posted sales delivery. Posting it brings the goods back into a warehouse (or writes them off), reverses the cost of goods sold at the cost the goods left with, and posts the journal. It lives next to the money-only credit note, it does not replace it.

## Read in this order
1. [SPEC.md](./SPEC.md): scope, domain model, lifecycle, rules R1 to R40, database, API, accounting, acceptance criteria AC1 to AC24, open questions.
2. [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md): phases 0 to 6, each self contained.
3. [TEST-PLAN.md](./TEST-PLAN.md) and [PROGRESS.md](./PROGRESS.md).

Also read before coding: `AGENTS.md`, `.agents/rules/*`, `docs/modules/inventory-costing/SPEC.md` (rules R1 to R9, R27, R28, R31, section 9.1), `docs/modules/sales-delivery/SPEC.md`, `docs/modules/sales-invoice-payment/PROGRESS.md` (D13, D14).

## What exists today (verified on dev, 2026-11-28)
| Piece | State | Where |
|---|---|---|
| Sales delivery | posted deliveries consume cost and book `sale_cost`; store `cost_amount` per line and `stock_movement_id`, `journal_entry_id` | `apps/server/src/api/modules/sales-delivery`, `packages/db/src/schema/sales/sales-delivery.ts` |
| Sales invoice | bills posted delivery lines; posting books `sale_revenue` (revenue, discount, tax, receivable) | `apps/server/src/api/modules/sales-invoice` |
| Credit note | money only, one invoice, amount based, `CN-` numbers, books `sale_return_revenue`; never moves stock (D13) | `apps/server/src/api/modules/sales-credit-note` |
| Stock movement type | `sale_return` exists (from customer, to a receive location) and is not used by any document | `packages/contracts/src/stock-movement/rules.ts` |
| Posting event | `sale_return_inventory` exists with `condition: restock or write_off`; unused | `packages/contracts/src/accounting/posting-templates.ts` |
| Costing | engine with FIFO and WAC strategies; sale return inheritance (R31) is built in the WAC strategy but no caller uses it; sales delivery still costs through its own FIFO adapter until issue #99 lands | `apps/server/src/api/modules/inventory-costing` |
| Sales return document | does not exist | |

## Dependencies on open work (sequence these)
- Issue #99 (sales delivery on the new costing engine, Bot-003, open): the return must inherit cost from the delivery's issue entries. Phases 0 and 1 can start before it. Phase 2 (posting with cost) needs #99 merged, or the FIFO fallback in SPEC section 9.4 if the owner wants returns first.
- PR #128 (costed adjustments, open): not a hard dependency. Do not touch its files.
- Item `weighted_average` is still blocked on item create and update (`ITEM_VALUATION_METHOD_NOT_READY`); return posting must work for FIFO items and for WAC items once enabled.

## Out of scope
Purchase returns (supplier), exchanges (a return plus a new order is two documents), refunds in cash or bank (a refund is a customer payment flow, SPEC section 10), serial numbers (the repo has batches only), restocking fees, returns without a delivery (SPEC Q3), returns across invoices of several customers, inter-company, landed cost.
