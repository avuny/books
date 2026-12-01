# Standalone quick sale: progress

Spec of record: [`docs/proposals/standalone-sales-receipt.md`](../../proposals/standalone-sales-receipt.md) (decisions D-4 to D-8 recorded there, answers in `docs/decisions/DECISIONS-ANSWERS-2026-12-01.md`). Owner: Bot-001.

## Phase 0: repository checks (dev, 2026-12-01, read from code)
| Check | Finding |
|---|---|
| Payment methods | `ACCOUNTING_PAYMENT_METHODS = ["cash", "bank"]` (`packages/contracts/src/accounting/schemas.ts`). Payment accounts are ledger accounts of kind `cash` or `bank` (`packages/contracts/src/payment-account/index.ts`), chosen per payment through `paymentAccountId`. |
| Card payments (D-6) | No new method is needed. A card payment is a `bank` method payment to a payment account the organization designates for card settlement (for example a "Card clearing" bank-kind account). The posting already debits the chosen account, so no new mapping key. Proposal: the quick sale takes `method: cash \| bank \| card`, where `card` is stored as `bank` plus a `cardAccountId` setting. Needs the accountant to name the default card account per organization. Shown to Khaled as a default, not decided. |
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
