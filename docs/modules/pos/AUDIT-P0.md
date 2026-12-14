# POS P0 audit: checkout flow, authorization, branch and settlement dependencies

Issue: #681 (Refs). Author: Bot-009. Date: 2026-12-05. Read-only audit, docs only: no code, schema, migration or permission change.
Evidence base: `dev` at 41646652. Every claim cites a source path from that commit. "Not verified" marks what I did not check.
Refresh 2026-12-05 (evening), `dev` at 6917c3f7: Sales Returns phase 1 has merged (#802, migration `0093_sales_return`, plus pagination follow-up #804): contracts, schema, registry and draft CRUD, nothing posting. F3 is now tracked as issue #801. The findings below still stand; no POS code has changed.
POS-08 (cashier authorization) is an owner decision. This document gives a recommendation and evidence; it does not implement either option.

## 1. What exists today

| Piece | Source | Fact |
|---|---|---|
| Engine | `apps/server/src/api/modules/pos-sale/pos-sale.engine.ts` | Four steps in order: ORDER, DELIVERY, INVOICE, PAYMENT. Each finished step stores its document id on the sale row; a retry continues at the first step without one. |
| States | same | PROCESSING, FAILED (retryable), COMPLETED, COMPENSATED. Transient codes (number-taken and projection-conflict codes, thrown errors) leave the sale FAILED and retryable. Any other failure compensates. |
| Lease | `pos-sale.repository.ts` | `claim` takes over a FAILED sale, or a PROCESSING sale whose `updated_at` is older than 60 s. |
| Idempotency | `pos-sale.repository.ts`, `pos-sale.service.ts` | Unique on (org_id, idempotency_key). Request hash covers customer, method, account and each line's item, quantity, unit, location, price, discount, tax. The key and the actor are not in the hash. |
| Ports | `pos-sale.ports.ts` | Every step calls the existing Sales Order, Delivery, Invoice and Customer Payment services with the cashier's user id as actor. Payment amount is the invoice total in full. |
| Setup | `pos-sale.setup.ts` | `ensureWalkInCustomer` and `ensureCardClearingAccount` insert the party, the CUSTOMER role, the Card Clearing ledger account and its bank-kind payment account with direct DB inserts. |
| Tender | `packages/contracts/src/pos-sale/schemas.ts` | One method per sale: CASH or CARD. CASH may name a `paymentAccountId`. CARD always uses the Card Clearing account. |
| Routes | `pos-sale/hono-routes/*.ts` | `POST /organizations/{orgId}/pos-sales` needs `create:sales-order`. History and receipt need `read:sales-invoice`. |
| Suite gate | `apps/server/src/api/module-gate.ts` | `posSale` route group is gated by the `sales` product module, when `API_MODULE_GATE` is `on` (default). |
| Tests | `pos-sale/*.test.ts`, `*.spec.ts` | Engine: 7 specs (conflict, resume, transient, compensation, in progress). Ports: 9 specs. Integration: 4 journey tests (cash, card, retry and conflict, reversal on insufficient stock), 6 route tests (auth, validation, unknown location, cross-org, history, receipt 404), 2 setup tests. |
| Web | `apps/web/src/features/pos-sale-module/`, routes `/pos-sales/new`, `/pos-sales` | Online only. Item omni-field from #572 phase 1 is on dev (#596). |
| Mobile | `apps/mobile` | No POS screen. `pos_sale` is not a sync entity (`packages/contracts/src/sync/constants.ts`). |

## 2. Permission map of one sale

Each document service checks `can(actorId, <key>, orgId)` for the actor passed in (`*.service.ts`, lines cited by the `can(` calls). The route only checks the first row.

| Step | Calls | Keys the cashier needs |
|---|---|---|
| Route | POS create | `create:sales-order` |
| ORDER | `orders.create`, `orders.confirm` | `create:sales-order`, `confirm:sales-order` |
| DELIVERY | `orders.get`, `deliveries.createForOrder`, `deliveries.post` | `read:sales-order`, `create:sales-delivery`, `post:sales-delivery` |
| INVOICE | `deliveries` result, `invoices.createFromDelivery`, `invoices.post` | `create:sales-invoice`, `post:sales-invoice` |
| PAYMENT | `invoices.get`, `payments.create`, `payments.post` | `read:sales-invoice`, `create:customer-payment`, `post:customer-payment` |
| Cleanup on a failed step | `delete` of the draft | `delete:sales-order`, `delete:sales-delivery`, `delete:sales-invoice`, `delete:customer-payment` |
| Compensation | `reverse` and `cancel` | `reverse:customer-payment`, `reverse:sales-invoice`, `reverse:sales-delivery`, `cancel:sales-order` |
| Receipt | `invoices.get`, `payments.get` | `read:sales-invoice`, `read:customer-payment` |

That is 14 keys for a sale, 4 more to undo one, and the receipt needs `read:customer-payment` that the history route does not. System roles today (`packages/contracts/src/role/system-roles.ts`): Administrator (wildcard allow), Team manager (no Sales keys), Viewer (read all). There is no cashier system role, so a real cashier needs a custom role holding all of the above.

## 3. Findings

**F1. The route check is far narrower than what the sale needs.** `create:sales-order` passes the route, then the sale fails at the first missing key in the table above. Failure mode depends on where it happens (see F4). Evidence: `create-pos-sale.route.ts`, section 2.

**F2. Setup bypasses RBAC.** Any holder of `create:sales-order` makes the engine insert the Walk-in customer, its role, the Card Clearing ledger account and a payment account, with no `create:customer`, `create:payment-account` or accounting permission check (`pos-sale.setup.ts`). These are single-row, idempotent system records, but they are writes outside the cashier's own authority.

**F3. Prices, discounts and tax come from the client.** `CreatePosSaleSchema` takes `unitPrice`, `discountAmount` and `taxRateBps` per line. I found no check against the item price or tax setup in the POS service or ports, and `sales-order.service.ts` (lines 130 to 165) computes amounts from the input as given. Any cashier can sell at any price, discount or tax rate. POS SPEC 6.3 lists price override, discount override and void as separate permissions; none exists. Tracked as #801 (raised at reviewer request after #796).

**F4. Compensation ignores failures.** `compensate` in `pos-sale.ports.ts` awaits each `reverse` and `cancel` without reading the result, and the engine then calls `markCompensated`. If the cashier lacks a reverse or cancel key, or a reversal fails, the sale is recorded COMPENSATED while the posted documents stay posted. The same applies to the draft `delete` calls on step failure. The test list has "keeps going when one is already reversed" but no test for a denied or failed reversal. This is the most important correctness gap for P1: a narrow capability must make compensation authorization and failure explicit.

**F5. Idempotency is per organization, not per cashier.** `findByKey` and the unique index use (org_id, key). The hash excludes the actor. A second user who replays a key with the same body resumes or reads the first user's sale and runs any remaining steps with their own permissions. `created_by` records only the first actor. History and receipt are not scoped to cashier, register or branch.

**F6. No branch, register or shift.** The only branch table in the schema is `hr_branches` (HR). There is no operational branch, `pos_registers`, shift, cash count or cashier assignment. The service checks that each location exists in the organization and takes its warehouse; any warehouse in the organization is allowed (`pos-sale.service.ts`, `create`). Shared branch scope is #660 (open) and is a prerequisite for #683.

**F7. Suite entitlement is enforced at the route, not in the services.** The services called by the ports do not re-check the suite; the `posSale` route group gate does. A server-only path that bypasses the document routes must keep sitting behind the `sales` gate. Internal documents use `skipQuota` so the sale counts once as `pos_sale` (`pos-sale.ports.ts`). `API_MODULE_GATE=off` disables the gate (not verified for production).

**F8. Payment is one full tender.** The payment equals the invoice total. There is no tendered amount, change, rounding, split tender or partial payment. For CASH the client may pass `paymentAccountId`; I did not verify whether `customer-payment` restricts it to cash-kind accounts.

**F9. Refunds and returns do not exist for POS.** At the audit baseline there was no sales-return module on the server; phase 1 has since merged (#802 + #804: contracts, schema, registry and draft CRUD, nothing posting, no POS integration), and there is still no customer money-out or refund workflow. The only undo is the reversal of the whole sale's documents, which the engine does on terminal failure. A completed sale cannot be returned or refunded through POS.

**F10. Receipt coupling.** The receipt is built from the actor's reads of the invoice and payment. A user with `read:sales-invoice` but not `read:customer-payment` gets `UNAVAILABLE` for a sale they could list.

**F11. Barcode and SKU.** Items have an optional barcode and SKU column. The omni-field (#572 phase 1) is on dev; `item_barcodes` (multi-barcode) is not built. P4 should reuse it, not add a lookup.

## 4. What a server-only POS capability would bypass

The owner has decided (directive on #788, comment 7465631245, 2026-12-06, confirming the 2026-12-05 10:11 EET relay recorded on #682, comment 7434702370): the shape is one narrow, server-only POS orchestration capability. Evidence on what such a path replaces:

| Check today | Where | If the document services stop checking | Must be re-checked inside the POS path |
|---|---|---|---|
| Per-document permission (the 14 and 4 keys) | each `*.service.ts` | Gone for the cashier | Replace with one POS key per action (sell, reverse) |
| Org membership | route auth and `requirePermission` | Kept at the route | Keep; the capability must not accept an org id from the body |
| Sales suite | `module-gate.ts` | Kept only if the POS route stays gated | Keep the `posSale` route group gate; add a service-level check if the capability is reachable another way |
| Branch, register, shift scope | none today (F6) | Nothing to bypass, nothing enforced | New: register assigned to the cashier, open shift, branch owns every line location |
| Price, discount, tax integrity | none today (F3) | Unchanged | New: server price and tax resolution, separate override keys |
| Audit attribution | actor id on documents | Must stay the cashier's id, not a system id | Pass the cashier id; add register and shift to the audit event |
| Compensation authority | reverse keys (F4) | Reversal would still need rights | Server-only reversal inside the capability, result checked, failure leaves the sale FAILED, not COMPENSATED |
| Quota | `skipQuota` | Already bypassed for internal documents | Keep counting one `pos_sale` |
| Idempotency scope | org + key (F5) | Unchanged | Bind the key to cashier and register, include them in the hash |
| Exposure | n/a | The capability must not be callable for arbitrary Sales APIs | Typed, non-serializable context, accepted only from the POS orchestrator, with a test that proves it |

## 5. Recommendation for POS-08 and the owner's answer

Owner decision (relayed 2026-12-05 10:11 EET, confirmed by directive on #788, 2026-12-06): the narrow, server-only POS orchestration capability, the option this audit recommended. The interim alternative below (explicit underlying keys plus F4 fix) is superseded.

The recommendation was the narrow, typed, server-only POS operation capability (POS SPEC 6.2, option 2), for these reasons from the evidence:

1. The alternative needs 14 to 18 keys per cashier (section 2), among them reverse and post keys that let the same person reverse any invoice or payment in the organization, outside POS. Every new Sales key widens the till.
2. The current design already fails silently when a key is missing (F4), so the explicit-permission option is the one that needs F4 fixed anyway.
3. The pieces a cashier must not control, price, discount, tax, register and branch, are not enforced at all today (F3, F6) and cannot be expressed by Sales permissions.

Conditions that go with the decision: all rows of section 4 re-checked inside the path; the capability never reachable from request input; a security test set (cashier without the POS key cannot sell; POS key without Sales keys can sell only through the POS route; the capability cannot create arbitrary documents; cross-tenant; compensation failure surfaces; replay by another cashier is rejected).
Nothing here is implemented. #682 implementation stays behind B0–B3 branch chain acceptance (#657 to #660).

## 6. Readiness by platform

| Platform | State |
|---|---|
| Web | Online sale, history and receipt work with a custom role holding the section 2 keys. No register, shift, branch, split tender, park or refund. |
| Mobile | None. `pos_sale` is not a sync entity, no screen. |
| Offline | None. POS SPEC decision POS-05 keeps V1 online only. |

## 7. Dependencies and next safe phase

| Need | Owner | State |
|---|---|---|
| Shared member branch scope and server enforcement | #660 (Operational Branches B3) | Open |
| POS permission boundary | #682 (P1); cashier authorization decided 2026-12-06 | Documentation and test design in progress; implementation blocked on the B0–B3 chain |
| Register master, shift lifecycle | #683, #684 | Not started |
| Shared tender and settlement | #686, Treasury | Not started |
| Returns and refunds | #687, Sales Returns #162 | Phase 1 merged (#802 + #804, migration 0093); posting/reversal and any POS refund path still absent |
| Mode shell | #622, #624 | Blocked on #736 |

Next safe phase: P1 (#682) capability-boundary documentation and test design now (the cashier authorization decision is made, 2026-12-06); implementation of the permission boundary and the F4/F3 fixes starts after the B0–B3 branch chain (#657 to #660) is accepted. P2 and P3 follow #660.

## 8. Not verified

- Whether `customer-payment` restricts the CASH `paymentAccountId` to cash-kind accounts.
- Production value of `API_MODULE_GATE`.
- Real organizations' custom roles; no production reads.
- Tax behavior beyond the client rate (tax engine owned by Bot-008; POS does not call it today).
