> **Canonical follow-up (2026-12-04):** This file preserves the original standalone quick-sale proposal and its phase notes. The backend pos-sale workflow is now present in the repository. Use [docs/modules/pos/SPEC.md](../pos/SPEC.md), [PROGRESS.md](../pos/PROGRESS.md), [IMPLEMENTATION-PLAN.md](../pos/IMPLEMENTATION-PLAN.md) and [TEST-PLAN.md](../pos/TEST-PLAN.md) as the current specification for cashier UX, register/shift, branch, payment and remaining gaps. The unchecked QS-1 to QS-5 checklist below is historical and must not be read as evidence that the current pos-sale backend is absent. No new POS implementation is implied by this notice.

## The two-line ceiling, and where it came from (2026-12-17)

A quick sale completed only for baskets of one or two lines until #1574 landed, and that ceiling was measured rather than guessed (#1573). A Worker invocation is limited to 50 subrequests, and the order step of the quick-sale flow was costing about **6 subrequests per line**: 42 at one line, 66 at five, with delivery growing about 2 per line and the invoice and payment steps flat in that range. The third line is where the flow stopped fitting.

Where it came from: `buildLines` in the sales-order service resolved the stock location and the item unit **per line**, each its own round trip, and the confirm path did per-line work of its own. #1574 resolves locations and item units for the whole document in one call per port, so that growth is gone; the per-line cost that remains is the confirm path, which is tracked in #1573.

The batching is pinned by a unit test at a 20-line basket: one call per port regardless of line count. The production-shaped 20-line measurement the issue asks for runs in the integration harness with `DB_TIMING_LOG=1`, not in the unit suite.

# Standalone quick sale: progress

Spec of record: [`docs/proposals/standalone-sales-receipt.md`](../../proposals/standalone-sales-receipt.md) (decisions D-4 to D-8 recorded there, answers in `docs/decisions/DECISIONS-ANSWERS-2026-12-01.md`). Owner: Bot-001.

## Quick sale refinements (Khaled, WhatsApp 2026-12-01 20:52, relayed by Main)
1. Reliability: idempotent, resumable processing. A temporary interruption retries or resumes the same sale and does not reverse it. Only a terminal failure compensates already posted operations. Stock and accounting history stays immutable (compensation is a reversal document, never an edit or delete). Test whether one database transaction is feasible in a staging Worker and prefer it if it safely covers the whole sale.
2. Receipt: browser print or save as PDF is enough for v1. Receipts can be reprinted from the sale history, support Arabic and RTL, and have a proper thermal receipt layout (narrow roll width, print stylesheet).
3. Card: an automatically created Card Clearing account per organization is the default, changeable in settings, kept distinct from real bank accounts. Accounting mappings are designed to allow later settlement batches, several processors, bank deposits and processing fees. The settlement workflow itself comes later.
4. Walk-in: a sale without a registered customer must work without weakening accounting or sales history (the system Walk-in Customer carries it).

## Phase 0: repository checks (dev, 2026-12-01, read from code)
| Check | Finding |
|---|---|
| Payment methods | `ACCOUNTING_PAYMENT_METHODS = ["cash", "bank"]` (`packages/contracts/src/accounting/schemas.ts`). Payment accounts are ledger accounts of kind `cash` or `bank` (`packages/contracts/src/payment-account/index.ts`), chosen per payment through `paymentAccountId`. |
| Card payments (D-6) | No new method is needed. A card payment is a `bank` method payment to the organization's Card Clearing payment account (approved default, auto-created, changeable in settings, never a real bank account). The posting already debits the chosen account, so no new mapping key. Proposal: the quick sale takes `method: cash \| bank \| card`, where `card` is stored as `bank` plus a `cardAccountId` setting. Approved 2026-12-01 20:52. Mapping keys are designed so settlement batches, processors, deposits and fees can be added without changing posted history. |
| Split payments | A customer payment already has `allocations` to invoices. A split sale creates one customer payment per tender, each allocated to the same invoice, and their sum must equal the invoice total. Checked in the service, tested. |
| Sales order input | Lines carry `warehouseId` (defaults to the header), `unitPrice` minor string, `taxRateBps`. Tax stays on the existing path until the Tax module (D-17) lands. |
| Delivery | `CreateSalesDeliverySchema` needs a warehouse per line. The quick sale takes one warehouse for the sale. |
| Existing composition | `receiptFromDelivery` in `sales-invoice.service.ts` is create invoice, post, create payment, post, with reverse on failure and no idempotency key. |
| Transactions and subrequests | See proposal "Spike findings". Needs a staging measurement, no production writes. |
| Walk-in customer | No walk-in flag exists on party. Needs a migration (`is_walk_in` style system flag) or a system role on the party record. Decided in the PR that adds it: the smallest change that stays inside the Party service. |
| Printable receipt (D-8) | No PDF library in the repo. The only printable document is `billing-module/receipt-dialog.tsx`, a dialog styled for print. The first version reuses that approach (print stylesheet and "Print / save as PDF" from the browser). A server-side PDF is not built. |

## Plan (one PR per step, D-9 for migrations)
1. QS-1 contracts and migration: `pos_sale` (idempotency key, status, step ids, error), walk-in flag.
2. QS-2 service: steps, resume, reverse, idempotent retry, failure states, stock refusal.
3. QS-3 route `POST /organizations/{orgId}/pos-sales` and route integration tests.
4. QS-4 New sale screen, en and ar, RTL, mobile, e2e, inspected screenshots, printable receipt.
5. QS-5 staging subrequest measurement, switch to one transaction only if it fits.

## Status
- [x] Proposal merged with decisions.
- [x] Phase 0 findings recorded (this file).
- [ ] QS-1 to QS-5.
