# PROGRESS — Sales Invoice & Customer Payment

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) · imported 2026-11-26 |
| Plan | [`IMPLEMENTATION-PLAN.md`](./IMPLEMENTATION-PLAN.md) |
| Last updated | 2026-12-05 |
| Current phase | **Shipped to `dev`** — M4 to M7 plus D-3 multi-delivery. Remaining: customer advances, the acceptance-criteria mapping, the AR invariant job and a smoke write path |
| Tasks done | see the status section below (the plan's 17 tasks are not the unit of truth for a shipped module) |
| Gates passed | G0 only. G1, G2 and G3 are open for the reasons in the status section |

## Status as of 2026-12-05 (read this first)

The module is on `dev`. The counts in the header used to say "0 / 17, Phase 0" because they were written when only M4 was under way, and they were never updated. Evidence below is the commit subject on `dev` plus the migration files, which are the two things a reader can check.

| Milestone | What shipped | Evidence on `dev` |
|---|---|---|
| M4 invoice backend | create, create-from-delivery, post, reverse, update, delete, list, get | `f8b7fd93`; `apps/server/src/api/modules/sales-invoice/`; migration `0032_sales_invoice.sql` |
| M4 invoice web | list, details, create from a delivery, edit draft, attachments panel | `f520284b`, `1149c325` (#348), `5aa3d047` (#368), `c4025441` (#514); `apps/web/src/features/sales-invoice-module/` |
| M5 customer payment | contracts, schema, server module, allocations to POSTED invoices, invoices read paid amounts back | `b954ce99`; migration `0033_customer_payment.sql` |
| M5 customer payment web | payment dialog on an invoice, payment list page, en/ar copy | `7d89a4e3` |
| M6a AR reports | AR aging, customer statement, AR reconciliation (server, contracts, web page) | `b3673d30`, `74ebab21` |
| M6b credit notes | contracts, schema, server module, web dialog and list; credits settle invoices and block invoice reversal | `5ee5fe57`; migration `0034_sales_credit_note.sql`; `082a077e` |
| M7 sales receipt (D15) | invoice, post and collect from a posted delivery in one step, reversing the invoice if the payment fails | `861f7a27`, `20e1fdbd` |
| D-3 multi-delivery (2026-12-05) | bill several posted deliveries of one order on one draft invoice; `GET /organizations/{orgId}/sales-orders/{id}/invoiceable-lines`; picker on the order's deliveries panel | `fe467c6a` (#721) |
| Tax work that landed in this module | tax codes on order and invoice, customer withholding, net due; a credit note reverses the invoice tax snapshot | `4d03287a` (#597), `a3e0ff62` (#604) |
| Plan quotas | creating an invoice or a customer payment consumes the monthly document quota | `22eb6794` (#531), `ec0c162b` (#540) |

Migration numbers in the M5 and M6b commits above are the pre-release ones; D16 renumbered them to 0033 and 0034 before the release, and the files on `dev` carry the new numbers.

What is still open:

1. **Customer advances (D11).** Deferred by decision. No stored advance and no applying one to an invoice.
2. **`TEST-PLAN.md` is still the empty template.** The acceptance-criteria table and the checklist were never filled, so "every SPEC criterion has a named test" (gate G1) cannot be checked from the docs. Tests do exist and run in CI: `sales-invoice.service.spec.ts`, the route integration suites, `apps/web/e2e/specs/sales-invoice.e2e.ts` and `sales-invoice-multi-delivery.e2e.ts`. What is missing is the written mapping from criterion to test.
3. **A permission-denied e2e journey** for the invoice screens (gate G2). `sales-invoice.e2e.ts` covers the draft edit and the over-quantity refusal only.
4. **P3-01 nightly invariant job** for AR (projections against movements, journals balanced). Not built for this module.
5. **P3-03 post-deploy smoke write path.** The `smoke` job in `.github/workflows/deploy.yml` checks API health, the web shell and CORS preflight, not a write path of this module.
6. **The registry row** in `docs/features/REGISTRY.md` said "in progress (M7 sales receipt)" and now records the shipped state with the remaining items.

## How to use this file

Resume protocol (every session): 1) read the AGENTS.md files and SPEC sections 1 to 3. 2) read this file. 3) continue at **Next action**.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts and Next action with each change. Never silently change SPEC.md; record deviations below.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action

> **Remaining work in this module, in order:** fill `TEST-PLAN.md` from the SPEC acceptance criteria and map each row to its test, then the AR invariant job (P3-01) and a post-deploy smoke write path (P3-03), then confirm the registry row. Customer advances (D11) stay deferred until the owner asks for them. D-3 multi-delivery invoicing shipped on 2026-12-05 (#721) and nothing else is queued in the invoice screens.

## Status board

| Phase | Title | Gate | Status |
|---|---|---|---|
| 0 | Discovery and decisions | G0 | done (specs read; milestone plan M4 to M7) |
| 1 | Build | G1 | built: M4 to M7 plus D-3 are on `dev`. Not signed off, because the gate needs the SPEC criterion to test mapping and `TEST-PLAN.md` has none |
| 2 | Web and copy | G2 | screens and copy done: en/ar strings, RTL, mobile and dark checked, and the D-3 picker screenshots (en/ar, light/dark, desktop/mobile) were inspected in #721. The gate also asks for a permission-denied e2e journey, and `sales-invoice.e2e.ts` has none, so G2 is not signed off |
| 3 | Hardening and acceptance | G3 | open: AR invariant job, post-deploy smoke write path, registry row |

## Decision log

| ID | Decision | Status | Owner response · date |
|---|---|---|---|
| D1 | Transaction-capable DB driver is available before posting use cases are built | open | see `../SAAS-SPEC-FIXES-PLAN.md` D1 |
| D2 | Invoice lines name a delivery line and a quantity. Price, discount and tax rate come from the sales order line, pro-rated by base quantity (`prorateAmount`, half up). Tiny rounding dust across partial invoices is accepted | decided | agent, M4 |
| D3 | One sales order per invoice; several partial invoices per order. The party is the order's party | decided | agent, M4 |
| D4 | Post books Dr AR, Cr Revenue, Cr Output VAT through `sale_revenue` (settlement receivable). Stock and COGS stay with the delivery | decided | agent, M4 |
| D5 | Invoice stores a customer name snapshot and payment-term snapshots. An address snapshot is deferred until print/PDF needs it | decided | agent, M4 |
| D6 | Reversing a delivery that a posted invoice bills is refused (`SALES_DELIVERY_ALREADY_INVOICED`); reversing an invoice with posted payments is refused (`SALES_INVOICE_HAS_PAYMENTS`, wired in M5) | decided | agent, M4 |
| D10 | Customer payment cloned from vendor-payment: DRAFT -> POSTED -> REVERSED, prefix `CP-`, cash or bank, fully allocated to POSTED invoices of one customer (no unapplied part yet), Dr Cash/Bank Cr AR via `customer_payment` event. Invoice `paidAmount`/payment status read POSTED allocations | decided | agent, M5 |
| D11 | Customer advances and applying a stored advance to an invoice (needs a Dr Customer Advances / Cr AR event) are a later sub-step; the explicit advance amount is not in M5 | deferred | agent, M5 |
| D12 | AR reports (M6a) live in the sales-invoice module under `/organizations/{orgId}/ar-reports/{aging,customer-statement,reconciliation}`, read permission `read:sales-invoice`. Aging buckets by days past due date (same function as AP). Statement = posted invoices (charge) and posted payments (received) with running balance; reconciliation = AR ledger debit balance vs open posted invoices. Credit notes will add a statement line kind when M6b lands | decided | agent, M6 |
| D13 | Credit notes (M6b) are single-invoice and amount-based: gross amount split into net and tax pro rata to the invoice (half-up), posted via `sale_return_revenue` against receivable, `CN-` numbers. Financial only, no stock effect; returns and restocking are a separate workflow | decided | agent, M6 |
| D14 | An invoice is settled by payments plus posted credit notes. A posted invoice with posted credit notes cannot be reversed (`SALES_INVOICE_HAS_CREDIT_NOTES`). Aging, reconciliation, statements and payable-invoice lookups all count credits | decided | agent, M6 |
| D15 | Sales receipt (M7, POS style): `POST /organizations/{orgId}/sales-deliveries/{id}/sales-receipt` invoices what a posted delivery has not billed, posts the invoice (due on invoice date) and records a posted customer payment (cash or bank) for the full total. It composes the invoice and customer payment services; each step is its own transaction, so a payment failure reverses the posted invoice (`SALES_INVOICE_RECEIPT_PAYMENT_FAILED`). Needs `create`/`post` on sales-invoice plus the payment permissions | decided | agent, M7 |
| D16 | Release v0.6.0 renumbered the unreleased sales migrations because main shipped `0029_item_unit_prices` first: sales_order 0029 to 0030, sales_delivery 0031, sales_invoice 0032, customer_payment 0033, sales_credit_note 0034, with fresh increasing `when` values after main 0029. SQL bodies are unchanged; the 0034 snapshot carries item_unit_prices too. Done under the pre-release migration check in AGENTS.md | decided | agent, release |
| D7 | Pre-delivery (advance) invoices are deferred; invoices need a posted delivery | decided | agent, M4 |
| D8 | Costing coordination: weighted average costing (PRs #55, #56) is built by another agent. The sales chain does not touch costing engine code. Settled W decisions: WAC pool per item org-wide; one average per item, not per batch; negative stock blocked for WAC and FIFO (needs a prod below-zero data check first); supplier price differences go to a purchase price variance account; one inventory account for now, per-category accounts later as a small module before assembly | decided | owner via parent, 2026-11-27 |
| D9 | When the costing engine merges: plan a task to move sales-delivery's `salesCostingAdapter` onto it with identical COGS journals. Before any release, rerun the AGENTS.md pre-release migration check against fresh main (migration numbers and stock-engine collisions) | planned | agent |

## Deviations

None.

## Verification log

| Date | Task | Command | Result |
|---|---|---|---|
| 2026-12-05 | D-3 multi-delivery invoicing (#721) | CI on the PR: typecheck, unit, API integration, platform API integration, both Web e2e shards | pass. Picker and invoice screenshots inspected for en/ar, light/dark, desktop/mobile; quantities render trimmed |
| 2026-12-05 | Tracker refresh | read `dev` history for this module and the migrations `0032` to `0034` | the module is shipped; the open items are listed above |
