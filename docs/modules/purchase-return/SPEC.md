# Purchase return: implementation specification (DRAFT for review)

Status: proposal, nothing here is built, and the owner has NOT given the build go-ahead. Refs #97. Written by Bot-003 for Bot-001 and owner review before any code. Revision 2 (Nov 29) applies the owner's answers to the five decisions of revision 1 (section 9) and adds the vendor bill and GRNI fixes (section 4.6).

## 1. Goals and non-goals

Goals: return accepted goods to a supplier against a posted purchase receipt; take the goods out of stock at the method cost (costing R32); post the accounting; keep a traceable document; make a receipt reversal that is blocked because stock was used (purchase-receipt SPEC section 12) have a proper path.

Non-goals: supplier credit note document and AP settlement (vendor-bill-payment owns it, see 6), landed cost, rejected-at-dock disposition (a rejected line is returned with this same document), exchange of goods.

## 2. Existing facts the design relies on (verified on dev, Nov 29)

- Movement type `purchase_return` exists: from an issue location to a supplier role location (`packages/contracts/src/stock-movement/rules.ts`).
- Template `supplier_return` already accepts `inventoryCostMinor` apart from `goodsMinor`: Dr AP (goods plus tax), Cr Inventory (engine cost), difference to Purchase Price Variance (credit note above cost is a gain, below is a loss), Cr Input Tax. So the template change in costing R32 is already done; no template change is needed for the post-bill case.
- No purchase return table, route, service or UI exists.
- Receipt posting and reversal go through the valuation engine. WAC reversal is blocked when the pool was used later.
- Purchase receipt posting journals Dr Inventory, Cr GRNI. A vendor bill clears GRNI, books price variance and input tax, credits AP.

## 3. Lifecycle

DRAFT, POSTED, REVERSED. Delete only DRAFT. A posted return is immutable; correct by reversal.

## 4. Business rules

### 4.1 Source and quantity
- PR1. A return is created against one purchase receipt in status POSTED. Supplier is the receipt's supplier (snapshot stored).
- PR2. Each line references a receipt line. The item comes from the receipt line.
- PR3. Quantity is a positive decimal string in the receipt line's unit, converted to base with the line's factor snapshot.
- PR4. Returnable base quantity of a receipt line = accepted base quantity minus POSTED return lines for it. Checked again at post under a row lock.
- PR5. Batch tracked items: the line names a batch the receipt created, capped per batch.
- PR6. Return date is not before the receipt date. The accounting period must be open.
- PR7. Source location: the stock must be on hand in the chosen location of the same organization. Negative stock is never created (no allow-negative override for returns). If the stock is not there, the post fails with a clear error and writes nothing.

### 4.2 Cost
- PR8. Value out is at the method cost, decided by the engine, never typed by the user (costing R32). FIFO: the quantity is taken from the layers created by the returned receipt line, and only from them. If those layers do not hold the returned quantity any more (sold or consumed), the post fails with `PURCHASE_RETURN_LAYER_UNAVAILABLE`, writes nothing, and never takes stock from an unrelated receipt. WAC: the pool average at post time (the pool is global, so the check is on-hand quantity at the source location).
- PR9. The credit value (what the supplier credits) is entered per line as a unit price, default the receipt line's unit price. It can differ from the engine cost. The line stores both `engine_cost_amount` and `credit_amount`.
- PR10. Money is integer minor units; quantities keep 6 decimals.

### 4.3 Posting and idempotency
- PR11. Post is one database transaction: lock return, receipt lines, then cost records; stock movement `purchase_return` with source `(purchase_return, return id)`; journal; any failure rolls back everything (throw after a failed `stockMovement.post` with the caller's tx).
- PR12. Posting twice returns the posted document. No second movement.
- PR13. Post stores `stock_movement_id`, `journal_entry_id`, totals.

### 4.4 Accounting (R32, W5)
Decided per return line by whether any vendor bill quantity exists for the receipt line.

- PR14. Unbilled line (no POSTED vendor bill quantity on the receipt line): the stock came in as Dr Inventory, Cr GRNI at the receipt value. The return posts Dr GRNI, Cr Inventory at the engine cost. No AP, no input tax, no price variance. New `supplier_return` condition `unbilled` (contracts template and its test). The line's credit price is informational only here, and the vendor bill must later bill only the net quantity (4.6).
- PR15. Billed line (the whole returned quantity is covered by POSTED vendor bill quantity): the stock cost leaves Inventory and the AP side is NOT posted by the return. The return posts Dr GRNI-clearing position per 4.4a below, and the AP debit comes from the supplier credit note (PR20).
- PR16. Mixed line (returned quantity partly billed, partly unbilled): refused in v1 with `PURCHASE_RETURN_LINE_PARTLY_BILLED`, asking for two lines, one per case. The API's `returnable` endpoint reports billed and unbilled returnable quantity per receipt line so the form can offer both.
- PR17. Reverse posts `reverseJournalEntry` for the stored entry and reverses the stock movement under costing R27 (see 4.5).

### 4.4a Billed case, journal shape [DECISION for Bot-001 review, no owner question]
Receipt booked Dr Inventory / Cr GRNI. The bill then booked Dr GRNI (receipt value), Dr or Cr PPV, Cr AP. So for a billed line GRNI is already cleared and AP already credited. The return of billed goods therefore posts only the inventory leg against a clearing account that the credit note then settles: Dr Supplier return clearing (new system account) / Cr Inventory at engine cost. The supplier credit note posts Dr AP, Cr Supplier return clearing, Dr or Cr PPV for the difference between credit value and engine cost, Cr Input Tax. The clearing account nets to zero when the credit note is posted. A non-zero clearing balance is the "returned, credit note pending" report. This keeps AP only on the credit note (owner decision 4) and avoids double crediting. The existing `supplier_return` template (Dr AP / Cr Inventory / PPV in one entry) is then used by the credit note, not the return, and needs the clearing leg added. If Bot-001 prefers no new account, the alternative is to post the billed return to GRNI as well (Dr GRNI / Cr Inventory) and let the credit note do Dr AP / Cr GRNI plus PPV. That alternative reuses existing accounts and is the default in this spec unless review objects: billed return posts Dr GRNI / Cr Inventory, credit note posts Dr AP, Cr GRNI, PPV for the difference, Input Tax. In both shapes inventory leaves at engine cost, AP is debited only by the credit note, and the price difference goes to PPV, never into the pool (W5).

### 4.5 Reverse and guards
- PR18. Only POSTED returns reverse, with a reason (max 500). The goods return to stock at the recorded engine cost (layers restored from recorded allocations, or a WAC value-in at the recorded value), not at today's cost.
- PR18a. Return reverse is blocked if a POSTED supplier credit note references it (reverse the credit note first), and blocked if a later vendor bill was created against the net quantity that the reverse would change (the bill would then exceed accepted minus returned). Error `PURCHASE_RETURN_HAS_DOWNSTREAM`.
- PR18b. Reversing a return gives the quantity back to billable quantity (4.6) and returnable quantity.
- PR19. Receipt reversal guards, in `purchase-receipt` service: a POSTED receipt with a POSTED (not reversed) return cannot be reversed (`PURCHASE_RECEIPT_HAS_RETURNS`, reverse the returns first). The existing rule that a receipt with POSTED vendor bills cannot be reversed stays. Both guards run inside the receipt reversal transaction under the same row locks as the return post, so a return and a reversal cannot interleave.
- PR19a. Vendor bill reversal: reversing a POSTED bill is blocked while a POSTED return or credit note exists for the same receipt line and the reversal would make billed quantity less than returned quantity of billed lines (`VENDOR_BILL_HAS_RETURNS`).

### 4.6 Vendor billing and GRNI must be net of returns (gap found by the owner, verified)
Verified in code on dev: `vendor-bill.service.ts` `unbilledBaseQty` is `acceptedBaseQty - billedBaseQty` and does not subtract returns, so with returns it would let a bill cover goods already sent back. The GRNI reconciliation `openReceiptValue` in `vendor-bill.repository.ts` is the sum of POSTED receipt `totalValue` minus POSTED bill `receivedValue`, so after an unbilled return the ledger (Cr GRNI reduced by the return) would differ from the expected figure.

- PR22. Billable quantity of a receipt line = accepted base quantity minus billed base quantity minus the base quantity of POSTED returns of UNBILLED lines for it. (Returns of billed lines do not reduce billable quantity because that quantity is already billed.) Change `unbilledBaseQty` and the `create-from-receipt` helper, the draft create check (`VENDOR_BILL_EXCEEDS_UNBILLED`) and the post check, all under the same row lock order as the return post (receipt lines, then returns, then bills).
- PR23. Bill value for a partly returned line is pro rata to the net quantity, as `create-from-receipt` already does for partly billed lines.
- PR24. GRNI reconciliation expected balance = POSTED receipt value, minus POSTED bill received value, minus the engine cost of POSTED unbilled returns, plus reversed returns (reversed returns are not POSTED, so simply excluded). Add a `returned_value` read to `openReceiptValue`.
- PR25. A draft vendor bill that already exists when a return posts is re-checked: if its quantity now exceeds billable quantity, post of the bill fails with `VENDOR_BILL_EXCEEDS_UNBILLED` (checked at bill post, not only at draft), and the return post does not touch the draft.

### 4.7 Supplier credit note (PR20)
The AP debit lives in a supplier credit note document owned by vendor-bill-payment (its SPEC section 13 already names the workflow). This spec only requires: a credit note references one POSTED return line (or bill line), carries the credit value and input tax, posts per 4.4a, and cannot exceed the returned value. The credit note document is a separate PR and spec section in vendor-bill-payment; it is not built by the return PR. Until it exists, a billed-line return stays in "credit pending" (a report on clearing or GRNI) and the user is told so.

### 4.8 Permissions, audit, numbering
- PR21. Registry module `purchase_return` with actions read, create, update, delete, post, reverse. Activity log on post and reverse. Number series `PRT-000001`.

## 5. Database [PROPOSED, migration number 0038 or the next free one on dev at the time]

`purchase_returns`: id, org_id, number, status, receipt_id, supplier_id, supplier_name_snapshot, return_date, reason, notes, currency, total_engine_cost, total_credit, stock_movement_id, journal_entry_id, reversed_at, reversed_reason, created_by, timestamps. Unique `(org_id, number)`.
`purchase_return_lines`: id, return_id, receipt_line_id, item_id, batch_id, from_location_id, quantity, unit_id, base_quantity, `billed` (bool, decided at post), unit_credit_price, credit_amount, engine_cost_amount, cost_entry_id or layer refs.
Index for the bill checks: `purchase_return_lines (org_id, receipt_line_id)` filtered by parent status POSTED through the join.

## 6. API

`GET/POST /organizations/{orgId}/purchase-returns`, `GET/PATCH/DELETE .../{id}`, `POST .../{id}/post`, `POST .../{id}/reverse`, `GET .../receipts/{id}/returnable` (returnable quantity per line, split billed and unbilled). Errors map to HTTP 409 for stock, layer or cost refusals.

## 7. UI

Return list and form opened from a posted receipt ("Return to supplier"), lines prefilled with returnable quantity and the receipt unit price, shows engine cost next to credit value and the price difference. A billed line shows "credit note needed".

## 8. Acceptance criteria and required tests

1. FIFO return takes only the receipt's own layers; quantity short in those layers fails with `PURCHASE_RETURN_LAYER_UNAVAILABLE` and writes nothing, even if other receipts hold stock.
2. WAC return takes the pool average; the price difference never enters the pool.
3. Unbilled return posts Dr GRNI / Cr Inventory, no AP.
4. Billed return posts per 4.4a; AP is debited only by the credit note; no double credit.
5. Mixed billed/unbilled line is refused with the two-line message.
6. Quantity over returnable is refused; second post returns the same document.
7. After an unbilled return, a vendor bill cannot bill the returned quantity (create, create-from-receipt and post); GRNI reconciliation equals the ledger.
8. Receipt reverse is blocked while a POSTED return exists; return reverse is blocked while a credit note or an affected bill exists.
9. Reverse restores stock at the recorded cost and is blocked when the stock was used.
10. Never negative stock.
11. **Real-database rollback tests are required, not optional** (they run in CI with the WS proxy, `LOCAL_NEON_WS_PORT`): a forced journal failure on post rolls back the movement, the cost entries and the return status; a forced failure on reverse rolls back the same; a concurrent receipt reversal and return post cannot both succeed. The PR is not ready if these skip.

## 9. Owner decisions (answered Nov 29, 10:12, relayed by the main agent)

1. Unbilled template: YES. Dr GRNI / Cr Inventory, no AP when there is no vendor bill (PR14).
2. FIFO layer: YES, the original receipt's layer. Fail clearly if it is not available, never take stock from an unrelated receipt (PR8).
3. Mixed billed and unbilled line: reject in v1, ask for two lines (PR16).
4. AP debit: supplier credit note, not the return (4.4a, 4.7).
5. Build: in principle yes, spec first. NOT yet authorized to build. This revision covers the vendor billing gap, GRNI net of returns, reversal guards on receipts and returns, and required real-DB rollback tests.

Still open for review (not the owner): 4.4a journal shape for the billed case (clearing account versus reusing GRNI; default is reusing GRNI), and the order of the build (returns PR, then vendor bill net-quantity PR, then credit note PR; the vendor bill change must land before or with the return PR so returned goods cannot be billed).
