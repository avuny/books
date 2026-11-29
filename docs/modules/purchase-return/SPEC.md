# Purchase return: implementation specification (DRAFT for review)

Status: proposal. Nothing here is built. Refs #97. Written by Bot-003 for Bot-001 and owner review before any code. Items marked [DECISION] need the owner.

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
- PR8. Value out is at the method cost, decided by the engine, never typed by the user (costing R32). FIFO: the layers of the returned receipt line first if still present, else oldest first [DECISION: FIFO returns normally take the specific layer; spec default is specific layer created by the receipt line, falling back to an error if that layer was used up, not silently another layer]. WAC: the pool average at the post time.
- PR9. The credit value (what the supplier credits) is entered per line as a unit price, default the receipt line's unit price. It can differ from the engine cost. The line stores both `engine_cost_amount` and `credit_amount`.
- PR10. Money is integer minor units; quantities keep 6 decimals.

### 4.3 Posting and idempotency
- PR11. Post is one database transaction: lock return, receipt lines, then cost records; stock movement `purchase_return` with source `(purchase_return, return id)`; journal; any failure rolls back everything (throw after a failed `stockMovement.post` with the caller's tx).
- PR12. Posting twice returns the posted document. No second movement.
- PR13. Post stores `stock_movement_id`, `journal_entry_id`, totals.

### 4.4 Accounting (R32, W5)
Two cases, decided by whether the receipt line has already been billed (vendor bill POSTED for it):

- PR14. Not billed yet: the stock came in as Dr Inventory, Cr GRNI at the receipt value. The return posts Dr GRNI, Cr Inventory at the engine cost. If the credit value differs from cost there is no AP and no price variance yet (the bill has not arrived); the credit value is recorded as information and the vendor bill must be matched to the net quantity. [DECISION: new template `supplier_return` condition `unbilled` (Dr GRNI, Cr Inventory). The current template only has the billed shape.]
- PR15. Billed: use the existing `supplier_return` template with `goodsMinor` = credit value, `inventoryCostMinor` = engine cost, `taxMinor` = input tax on the credited amount. Difference goes to PPV, never into the pool (W5).
- PR16. Partly billed lines split by quantity: billed quantity first, the rest unbilled. [DECISION: simpler default is to refuse a return line that spans both, asking for two lines.]
- PR17. Reverse posts `reverseJournalEntry` for the stored entry and reverses the stock movement under costing R27: only if the returned stock was not issued after the return (a return of goods back into stock is a value-in).

### 4.5 Reverse
- PR18. Only POSTED returns reverse, with a reason (max 500). The reversed quantity returns to the stock and the pool or layers at the recorded engine cost, not at today's cost. If a later supplier credit note exists on the return it is reversed first.

### 4.6 Relationship to other documents
- PR19. A receipt with a POSTED return cannot be reversed as a whole until the return is reversed (small guard in purchase receipt).
- PR20. Supplier credit note / AP effect for the billed case lives in vendor-bill-payment. This module posts the inventory side and, in the billed case, the AP debit through the template in PR15. [DECISION: either this document posts the AP debit itself (PR15, simplest, matches the template), or it posts only inventory and PPV and a supplier credit note document posts the AP side later. Default here is PR15.]

### 4.7 Permissions, audit, numbering
- PR21. Registry module `purchase_return` with actions read, create, update, delete, post, reverse. Activity log on post and reverse. Number series `PRT-000001`.

## 5. Database [PROPOSED, migration number 0038 or the next free one on dev at the time]

`purchase_returns`: id, org_id, number, status, receipt_id, supplier_id, supplier_name_snapshot, return_date, reason, notes, currency, total_engine_cost, total_credit, total_tax, stock_movement_id, journal_entry_id, reversed_at, reversed_reason, created_by, timestamps. Unique `(org_id, number)`.
`purchase_return_lines`: id, return_id, receipt_line_id, item_id, batch_id, from_location_id, quantity, unit_id, base_quantity, unit_credit_price, credit_amount, engine_cost_amount, tax_amount, cost_entry_id or layer refs.

## 6. API

`GET/POST /organizations/{orgId}/purchase-returns`, `GET/PATCH/DELETE .../{id}`, `POST .../{id}/post`, `POST .../{id}/reverse`, `GET .../receipts/{id}/returnable` (returnable quantity per line). Errors map to HTTP 409 for stock or cost refusals.

## 7. UI

Return list and form opened from a posted receipt ("Return to supplier"), lines prefilled with returnable quantity and the receipt unit price, shows engine cost next to credit value and the price difference.

## 8. Acceptance criteria

1. Return of a FIFO item takes out the layer value and posts Dr AP / Cr Inventory (billed) with PPV for a price gap.
2. Return of a WAC item takes the pool average; PPV never enters the pool.
3. Unbilled return posts Dr GRNI / Cr Inventory.
4. Quantity over returnable is refused; second post returns the same document.
5. Failed journal rolls back movement and cost entries (needs real transaction, runs in CI with the WS proxy).
6. Reverse restores stock at the recorded cost and is blocked when the stock was used.
7. Return after the item was sold below the return quantity is refused, never negative.

## 9. Open decisions for the owner

1. PR14: add the `unbilled` template condition (Dr GRNI, Cr Inventory). Needed, otherwise returns before the bill would hit AP wrongly.
2. PR8: FIFO returns take the receipt's own layer (recommended) or oldest first.
3. PR16: refuse lines spanning billed and unbilled quantity (recommended) or split automatically.
4. PR20: AP debit posted by the return (recommended, matches the existing template) or by a later supplier credit note document.
5. Build size: new tables, migration, routes, UI, a template change, and a small guard in purchase receipt. This touches accounting templates, so it is a risky change; nothing lands before the owner says go.
