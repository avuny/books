# Sales return: implementation specification

| | |
|---|---|
| Version | 1.0 · 2026-11-28 |
| Status | proposed (nothing implemented) |
| Owner | Avuny-Bot-003 implements, Avuny-Bot-001 reviews |
| Depends on | sales-delivery, sales-invoice, sales-credit-note, stock-movement, inventory-costing (engine), accounting, item, warehouse and location, batch, role, activity-log |

Legend: **[CURRENT]** exists in code today (verified 2026-11-28), **[PROPOSED]** this spec, **[OPEN]** needs a decision (section 13).

## 0. Reading order for agents
AGENTS.md files, README, then sections 1 to 4 and 9, then the section of your phase in [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md). Resume from [PROGRESS.md](./PROGRESS.md). Do not redo the repo analysis: section 2 and the "What exists today" table in the README are the verified facts.

## 1. Goals and non-goals
Goals
1. Record that a customer returned goods from a posted sales delivery, with draft, post and reverse.
2. Put restockable goods back into a chosen warehouse location at the cost they left with (never the current average, never the sale price).
3. Reverse the cost of goods sold for returned goods, restocked or written off, with exact integer money.
4. Never double count money: the receivable, revenue and tax side stays with the credit note. A return links to its credit notes and shows how much of it is credited.
5. Keep every existing rule: one currency per organization, append only cost records, delivery and invoice documents unchanged, no edits after posting.

Non-goals: see README out of scope. A return never changes a posted delivery or invoice.

## 2. Domain model and boundaries
### 2.1 Entities
- `sales_returns` (header) and `sales_return_lines`. One return belongs to exactly one posted sales delivery (hence one customer and one sales order). [PROPOSED]
- A line references one `sales_delivery_lines` row and returns part or all of its not yet returned base quantity. [PROPOSED]
- Optional links: invoice (derived from the delivery lines via `sales_invoice_lines.sales_delivery_line_id`, read only) and credit notes (`sales_credit_notes.sales_return_id`, new nullable column). [PROPOSED]

### 2.2 What this module owns and must not touch
Owns: `sales_returns`, `sales_return_lines`, the return number sequence, the returned quantity and returned cost counters it derives from posted return lines.
Calls (never writes their tables): stock movement service (post, reverse), valuation engine in `inventory-costing` (value-in with `INHERITED` cost), accounting service (`postBusinessEvent`, `reverseJournalEntry`), sales delivery repository (read), sales invoice repository (read), credit note service (create draft only).
Must not: change `sales_delivery_lines.cost_amount`, delivered quantities or order line counters, post `sale_return_revenue` (the credit note does), read `items.cost_price`, or compute cost with its own math (rule R5 of the costing spec; a test greps for it).

### 2.3 Existing facts the design relies on (verified)
- `sales_delivery_lines.cost_amount` is the total cost of the line, set at delivery posting; the delivery stores `stock_movement_id` and `journal_entry_id` (`sale_cost`). [CURRENT]
- Posting `sale_return_inventory` books Dr Inventory (restock) or Dr Inventory Write-Off (write off), Cr Cost of Goods Sold. Account system keys `INVENTORY_ASSET`, `INVENTORY_WRITE_OFF`, `COST_OF_GOODS_SOLD` exist. The schema requires a positive `costMinor`. [CURRENT]
- A journal entry source is unique per `(org, source_type, source_id)` among non reversal entries (`ux_journal_entry_org_source`). One return can therefore post at most one `sale_return_inventory` entry per source id; see rule R24. [CURRENT]
- Costing spec R31: sale return is a value-in with `INHERITED` cost: `value = original value x returned qty / original qty`, cumulative round half up, last return takes the remainder (`inheritedShareMinor`, decision D4 in `docs/modules/inventory-costing/PROGRESS.md`). R27 and R28 govern reversal. [CURRENT in the strategy, not wired to a caller]
- Credit note: single invoice, amount based, cap `gross <= invoice total - settled amount` (payments plus other posted credit notes), split net/tax pro rata, `CN-` numbers, reverse blocked when payments exist per its own rules; an invoice with posted credit notes cannot be reversed (`SALES_INVOICE_HAS_CREDIT_NOTES`, D14). [CURRENT]
- Sales invoice posting books `sale_revenue` on delivery lines billed; nothing in invoices tracks returns. [CURRENT]

## 3. Lifecycle
```
DRAFT --post--> POSTED --reverse--> REVERSED
DRAFT --delete--> (removed)
```
| From | To | Who | Stock | Cost | Journal |
|---|---|---|---|---|---|
| DRAFT | POSTED | `post:sales-return` | one `sale_return` movement for RESTOCK lines | value-in `INHERITED` per RESTOCK line | one `sale_return_inventory` entry per condition (R24) |
| POSTED | REVERSED | `reverse:sales-return` | reversal of the movement | reversal entries (costing R27) | reversal of the entries |
| DRAFT | deleted | `delete:sales-return` | none | none | none |
A DRAFT can be edited (header notes, lines). POSTED and REVERSED are immutable except the reverse reason. No state is skipped; REVERSED is final.

## 4. Business rules (tests reference these ids)
### 4.1 Source and quantities
- R1. A return is created against one sales delivery in status POSTED. Else `SALES_RETURN_DELIVERY_NOT_POSTED`. The customer is the delivery's customer and is stored on the return (snapshot name too).
- R2. Each line references a line of that delivery (`SALES_RETURN_LINE_NOT_ON_DELIVERY` otherwise). The item is taken from the delivery line, never typed.
- R3. Quantity is a positive decimal string in the delivery line's unit, converted to base quantity with the delivery line's `base_unit_factor_snapshot` (same as invoices).
- R4. Returnable quantity of a delivery line = delivered base quantity minus the base quantity of POSTED return lines for that delivery line. A line cannot exceed it, counting other DRAFT returns as informational only. The check runs again at post under a row lock on the delivery lines (`SALES_RETURN_EXCEEDS_RETURNABLE`). Concurrent drafts may overlap; the post that arrives first wins.
- R5. Reversing a return gives its quantity back to the returnable quantity.
- R6. Batch tracked items: the line names a batch that the delivery issued (from the delivery's stock movement lines). A delivery line issued from several batches needs one return line per batch, each capped by what that batch issued minus what was returned to it. A batch not on the delivery fails with `SALES_RETURN_BATCH_NOT_ON_DELIVERY`.
- R7. Delivery date is the lower bound of the return date: `returnDate >= deliveryDate` (`SALES_RETURN_DATE_BEFORE_DELIVERY`). The accounting period of the return date must be open (the accounting service decides; its failure maps to `SALES_RETURN_POSTING_FAILED`).

### 4.2 Condition and destination
- R8. Every line has a `condition`: `RESTOCK` (goods go back into stock) or `WRITE_OFF` (goods are unusable and not put back). A line has a `reason` code from a fixed list (`DEFECTIVE`, `WRONG_ITEM`, `NOT_NEEDED`, `DAMAGED_IN_TRANSIT`, `OTHER`) and optional free text (max 500).
- R9. A RESTOCK line needs a destination warehouse and location of the same organization; default is the location the goods were issued from (`sales_delivery_lines.warehouse_id`, `location_id`). The location must be a real stockable location, not a counterparty or transit location (stock movement rules decide; failure `SALES_RETURN_LOCATION_INVALID`).
- R10. A WRITE_OFF line has no destination and does not touch quantity balances.
- R11. A return needs at least one line and at most 500 lines.

### 4.3 Cost
- R12. Cost of a return line is `INHERITED`. Nothing else is accepted: no user typed cost, no proposal, no current average (costing R5). If the source cost cannot be found the post fails with `SALES_RETURN_COST_UNAVAILABLE` and nothing is written.
- R13. Returned cost of a delivery line is the cumulative round half up share of `sales_delivery_lines.cost_amount`: `cost(n) = round_half_up(cost_amount x cumulativeReturnedBase(n) / deliveredBase) - cost already returned`, so the last return takes the remainder and every part is non negative (costing D4 `inheritedShareMinor`). Cumulative counts POSTED return lines of both conditions.
- R13a. Where a delivery line's movement is split into allocated slices, the cumulative rule runs per allocation rather than per line: the base value is that allocation's own value, the base quantity is what that allocation covered, and the last return consuming an allocation takes its residue. R13's line-level form is superseded for allocated lines, because a blended unit cost cannot be carried by the layer the return restores. The line total still equals the sum of the allocation values. Worked case in PHASE-2-DESIGN.md section 2.3.
- R14. A stated zero cost on the delivery line returns zero (allowed as an inherited zero, costing R3). The journal event is skipped when the total is zero; the stock movement still posts.
- R15. For a RESTOCK line the engine receives a value-in with `cost.source = INHERITED` referencing the delivery's issue (WAC: `sourceEntryId` of the issue entry for the delivery movement line; FIFO: `sourceLayerIds` of the consumed layers so each returned slice goes back as an inherited layer at its original unit cost, as the transfer code does). The value passed equals R13, or R13a where the delivery line is split into allocated slices. See 9.4 for the implementation check.
- R15a. Status (2026-12-06): only the FIFO branch of R15 is implemented. A return against a WAC-costed delivery fails closed with `SALES_RETURN_ALLOCATION_UNAVAILABLE`; WAC return valuation is not approved and needs a separate owner decision; the design and its tests assume FIFO only.
- R16. Value-in lines are written in the same database transaction as the stock movement and the journal (costing 2.1). Any failure rolls back everything.
- R17. Money is integer minor units (bigint in the database, strings in contracts). Quantities keep 6 decimals. Currency is the organization currency; it is copied from the delivery.

### 4.4 Posting and idempotency
- R18. Post takes row locks in a fixed order: return, delivery lines, then the cost records (engine). Posting twice returns the posted document (no second movement). The stock movement source is `(sourceType "sales_return", sourceId = return id)`, unique by the stock movement rules.
- R19. Post is all or nothing. Partial success never persists.
- R20. The posted return stores `stock_movement_id` (nullable when it has only WRITE_OFF lines), `journal_entry_id` (restock part) and `write_off_journal_entry_id` (write off part), `total_cost_amount`, and per line `cost_amount`, `cost_entry_id` or layer references.

### 4.5 Accounting
- R21. RESTOCK total posts `sale_return_inventory` condition `restock`: Dr Inventory, Cr Cost of Goods Sold. WRITE_OFF total posts the same event with condition `write_off`: Dr Inventory Write-Off, Cr Cost of Goods Sold. Amounts are the exact R13 values summed per condition.
- R22. The return never posts revenue, tax or receivable. That is the credit note's job (section 5).
- R23. Source type for both entries is the posting event's own source type; `sourceRef` is the return number.
- R24. Because the journal source is unique per `(source_type, source_id)`, the restock entry uses `source_id = return id` and the write off entry uses `source_id = sales_returns.write_off_source_id` (a uuid generated when the return is created, never shown). Do not change the accounting module to allow two entries per source. If the posting service rejects a second entry for a different reason, fix in the return module, not in accounting.
- R25. Reverse posts `reverseJournalEntry` for each stored entry. A second reverse is a no-op returning the reversed document.

### 4.6 Reverse
- R26. Only POSTED returns reverse. Reason required (max 500).
- R27. A return with a non reversed linked credit note cannot be reversed (`SALES_RETURN_HAS_CREDIT_NOTES`). Reverse the credit note first. This keeps money and goods in step.
- R28. Reversing restocked goods follows costing R27: it removes exactly the entry's quantity and value and is blocked when later value-out consumed that stock (`SALES_RETURN_REVERSE_BLOCKED_STOCK_USED`, mapped from `COST_REVERSAL_BLOCKED_STOCK_USED`). The user then uses an adjustment or a new sale. Reversing a WRITE_OFF only reverses its journal.
- R29. After reverse, returnable quantity of the delivery lines increases by the reversed lines (R5).

### 4.7 Relationship to deliveries, invoices and credit notes
- R30. A posted delivery that has a POSTED return cannot be reversed (`SALES_DELIVERY_HAS_RETURNS`). Reverse the return first. This is a change in the sales delivery service (small guard, owned by the sales delivery code; coordinate in the issue).
- R31. A return can be created for a delivery whether or not it is invoiced, paid, or has posted credit notes. Credit notes do not block returns. This is the answer to the question "can an invoice with posted credit notes still take a goods return": yes, because the return does not touch the invoice; the invoice cap on credit notes (R35) prevents crediting the same money twice.
- R32. Uninvoiced delivery lines: returned quantity reduces what can still be invoiced for that delivery line. The invoice builder must treat invoiceable quantity as `delivered - posted returned - already invoiced`, with a floor at zero. (A delivery line already invoiced in full keeps its invoice; the customer is credited by a credit note linked to the return.)
- R33. A posted invoice is never edited or reversed by a return. The invoice screen shows "returns" and "credited" columns (section 7).
- R34. Standalone credit notes (no return) keep working exactly as today (D13): price corrections, discounts, goodwill, returns where the goods are not tracked. A credit note can optionally reference a return; a return can have many credit notes.
- R35. A credit note linked to a return (`sales_credit_notes.sales_return_id`): the return must be POSTED, the invoice must be an invoice that billed at least one line of the return's delivery, and the credit note gross must not exceed `returnedInvoicedValue - creditedForThisReturn`, where `returnedInvoicedValue` = sum over return lines of `invoice line total x returned qty / invoice line qty` (round half up per line, over invoice lines billing that delivery line, cumulative like R13) and `creditedForThisReturn` = POSTED linked credit notes. The existing invoice cap (`gross <= invoice total - settled`) still applies, so no money is credited twice even when standalone credit notes were used.
- R36. "Create credit note" from a posted return creates a DRAFT credit note prefilled with the amount and reason, `createdBy` the actor. It never posts it. The user checks and posts it (representation rule: money documents are explicit user actions).
- R37. Return `creditStatus` (derived, not stored): `NOT_INVOICED` (no invoice line bills the returned delivery lines), `NOT_CREDITED`, `PARTIALLY_CREDITED`, `CREDITED`.

### 4.8 Permissions, audit, numbering
- R38. Registry module `sales_return` in `packages/contracts/src/modules/registry.ts`, product `sales`, actions CRUD plus `post` and `reverse` (same shape as `sales_credit_note`). Events: `created`, `updated`, `deleted`, `posted`, `reversed`. Sidebar entry under Sales, path `/sales-returns`. Creating a credit note from a return needs `create:sales-credit-note` too. Cost visibility: the cost amounts are shown only to users with `read:inventory-costing` (omit otherwise).
- R39. Number `SR-` plus at least 6 digits, unique per organization, generated by the server at creation using the same method as `CN-` numbers (max sequence plus one inside the transaction, unique index, retry on conflict). The number is never edited.
- R40. Every mutation writes an activity log event with ids and amounts, never free text beyond the reason.

## 5. When to use a sales return, a credit note, or both
| Situation | Use | Why |
|---|---|---|
| Goods come back, in sellable condition | Sales return (RESTOCK) then a linked credit note if invoiced | stock and cost need the return; money needs the credit note |
| Goods come back but are unusable | Sales return (WRITE_OFF) then a linked credit note | cost is expensed, no stock added |
| Price correction, discount after the fact, goodwill, damaged but customer keeps it | Credit note only (D13) | no goods movement |
| Customer refund in cash or bank | Customer payment flow after the credit note | out of scope |
| Return of goods never delivered | not supported (Q3) | |
| Customer returns goods, invoice not issued yet | Sales return only | the delivery's invoiceable quantity drops (R32) |
The UI states this on the create screens (section 7).

## 6. Database design [PROPOSED]
One migration per phase, numbered after the latest on `dev` at that time (0038 and later are in flight in open PRs; check `packages/db/drizzle` and open PRs). Append only. Style: follow `packages/db/src/schema/sales/sales-credit-note.ts` (composite foreign keys with `org_id`, `money`, `quantity` helpers, `pk()`, `timestamps()`).

### `sales_returns`
`id`, `org_id`, `number` (`SR-` format check), `sales_delivery_id`, `party_id`, `customer_name_snapshot`, `return_date` (date), `reason_note` text null, `notes` text null, `currency`, `total_cost_amount` money default 0, `status` enum (`DRAFT`, `POSTED`, `REVERSED`), `stock_movement_id` null, `journal_entry_id` null, `write_off_journal_entry_id` null, `write_off_source_id` uuid not null, `created_by`, `posted_by`, `posted_at`, `reversed_by`, `reversed_at`, `reverse_reason`, `timestamps`.
Constraints: unique `(org_id, id)`; unique `(org_id, number)`; composite FKs to the delivery, party, stock movement and both journal entries; checks on number format, text lengths, `total_cost_amount >= 0`, posted rows have `posted_at`; index `(org_id, sales_delivery_id)`, `(org_id, status)`, `(org_id, return_date)`.

### `sales_return_lines`
`id`, `org_id`, `sales_return_id`, `line_no`, `sales_delivery_line_id`, `item_id`, `unit_id`, `base_unit_factor_snapshot`, `quantity`, `base_quantity`, `batch_id` null, `condition` enum (`RESTOCK`, `WRITE_OFF`), `reason_code` enum, `reason_text` null, `warehouse_id` null, `location_id` null, `cost_amount` money default 0 (set at post), `cost_entry_id` null (engine reference), `timestamps`.
Constraints: unique `(sales_return_id, line_no)`; composite FKs to the return (cascade), delivery line (restrict), item, location; check `quantity > 0 and base_quantity > 0`; check RESTOCK requires warehouse and location, WRITE_OFF requires both null; index `(org_id, sales_delivery_line_id)` (returnable quantity sums join on posted headers).
Not expressible here: delivery posted, quantity cap (R4), batch cap (R6). The service checks them under lock.

### Change to `sales_credit_notes`
Add `sales_return_id uuid null` with composite FK `(org_id, sales_return_id)` to `sales_returns` (restrict), index `(org_id, sales_return_id)`. No other change to the credit note table or its journal.

### Counters
No stored counters. Returned quantity and returned cost per delivery line are sums over POSTED return lines (indexed). Add a read function `getReturnedByDeliveryLine(orgId, lineIds, tx)` used by the delivery, invoice builder and return service.

## 7. API and contracts [PROPOSED]
Follow `.agents/rules/10-contracts.md` and `20-api-routes.md` (module folder `apps/server/src/api/modules/sales-return`, contracts in `packages/contracts/src/sales-return`, routes `hono-routes/*.route.ts`, one file per operation, `createFailureKit`, en and ar translations).

| operationId | Method and path (under `/organizations/{orgId}`) | Permission | Notes |
|---|---|---|---|
| `listSalesReturns` | GET `/sales-returns` | `read:sales-return` | filters status, customer, delivery, date range; pagination as other lists |
| `getSalesReturn` | GET `/sales-returns/{id}` | read | lines, derived `creditStatus`, linked credit notes, cost fields only with `read:inventory-costing` |
| `createSalesReturn` | POST `/sales-returns` | create | body: `salesDeliveryId`, `returnDate`, `notes`, `lines[]` |
| `updateSalesReturn` | PATCH `/sales-returns/{id}` | update | DRAFT only, replaces lines |
| `deleteSalesReturn` | DELETE `/sales-returns/{id}` | delete | DRAFT only |
| `postSalesReturn` | POST `/sales-returns/{id}/post` | post | idempotent |
| `reverseSalesReturn` | POST `/sales-returns/{id}/reverse` | reverse | body `{ reason }` |
| `createCreditNoteFromSalesReturn` | POST `/sales-returns/{id}/credit-note` | `create:sales-credit-note` + read | creates a DRAFT credit note (R36); body `{ salesInvoiceId?, grossMinor? }` default: the single invoice and the remaining returned invoiced value |
| `getReturnableDeliveryLines` | GET `/sales-deliveries/{id}/returnable-lines` | `read:sales-return` | per delivery line: delivered, returned, returnable, batches issued, default location |

Line input: `{ salesDeliveryLineId, quantity (string), unitId?, batchId?, condition, reasonCode, reasonText?, warehouseId?, locationId? }`. Money in responses: strings in minor units. Credit note schemas gain optional `salesReturnId` (create) and returned `salesReturnId`, `salesReturnNumber`.
Error codes (UPPER_SNAKE, en and ar, HTTP): `SALES_RETURN_NOT_FOUND` 404; `SALES_RETURN_FORBIDDEN` 403; `SALES_RETURN_DELIVERY_NOT_FOUND` 404; `SALES_RETURN_DELIVERY_NOT_POSTED` 409; `SALES_RETURN_LINE_NOT_ON_DELIVERY` 422; `SALES_RETURN_EXCEEDS_RETURNABLE` 409; `SALES_RETURN_BATCH_NOT_ON_DELIVERY` 422; `SALES_RETURN_LOCATION_INVALID` 422; `SALES_RETURN_DATE_BEFORE_DELIVERY` 422; `SALES_RETURN_NOT_DRAFT` 409; `SALES_RETURN_NOT_POSTED` 409; `SALES_RETURN_COST_UNAVAILABLE` 409; `SALES_RETURN_POSTING_FAILED` 500 (generic, no internals); `SALES_RETURN_REVERSE_BLOCKED_STOCK_USED` 409; `SALES_RETURN_HAS_CREDIT_NOTES` 409; `SALES_RETURN_NO_INVOICE` 409; `SALES_RETURN_CREDIT_EXCEEDS_RETURNED` 409; `SALES_DELIVERY_HAS_RETURNS` 409 (delivery module). Errors never expose stack or database text.
Idempotency: post and reverse are idempotent on the status; create is not (a client may send an `Idempotency-Key` header in a later phase).

## 8. UI [PROPOSED]
Feature folder `apps/web/src/features/sales-return-module` following `sales-credit-note-module`, route `routes/organization/$orgId/sales-returns`, i18n namespace `sales_return` with en and ar parity and RTL checked.
- List: number, date, customer, delivery, status, total cost (cost permission), credit status badge.
- Create: choose a posted delivery (search by number or customer), the table of returnable lines loads, user enters quantity, condition, reason, destination (default shown). A guide card explains return vs credit note (section 5).
- Details: lines, cost per line (permission), journal links, buttons Post, Reverse (reason dialog), Create credit note, linked credit notes.
- Delivery details: "Create return" button when POSTED, returns list. Invoice details: returns and credited columns. Credit note create dialog: optional "From return".
- Empty and error states use the error codes' messages. Confirm dialog before post: "Goods will be added to stock at the original cost" (restock) or "written off".

## 9. Accounting, stock and cost effects
### 9.1 Journal by condition
| Condition | Stock | Journal |
|---|---|---|
| RESTOCK | `sale_return` movement from the customer role to the chosen location | Dr Inventory, Cr COGS at inherited cost |
| WRITE_OFF | none | Dr Inventory Write-Off, Cr COGS at inherited cost |
Revenue, tax and receivable: by the linked credit note (`sale_return_revenue`): Dr Sales Returns, Dr Output Tax, Cr Receivable.
### 9.2 Example
Delivery of 10 units, cost 1,000 (100 each), invoiced net 2,000, tax 14%: total 2,280. Customer returns 4: 3 good, 1 damaged. Return posts: restock cost 300 (Dr Inventory 300, Cr COGS 300), write off cost 100 (Dr Write-Off 100, Cr COGS 100). Credit note: returned invoiced value 4 x 228 = 912 gross, net 800 and tax 112: Dr Sales Returns 800, Dr Output Tax 112, Cr Receivable 912. A later return of the last 6 takes the remainder of cost (600) exactly.
### 9.3 Reconciliation
Stock value of the item rises by the restock amount in the cost pool or layers and by the Inventory account by the same amount (costing invariant checks). The sum of COGS reversals equals the sum of `cost_amount` on POSTED return lines. A report check lists returns where the movement, entries and journal totals differ.
### 9.4 Implementation checks (must be settled in phase 0, record in PROGRESS)
1. Delivery cost source: after #99 the delivery issue is an engine entry (WAC `inventory_cost_entries`, FIFO allocations with `outgoing_movement_line_id`). Find the entry or layer ids for a delivery line through its stock movement line ids. If the delivery stores no direct link, add a read function in the costing module (not a new column in delivery) that resolves them from `stock_movement_lines` of the delivery's `stock_movement_id`.
2. A line with several movement lines (FEFO batch split): sum the issue cost and map the return to batches (R6).
3. WAC: the engine looks up the inherited value by `sourceEntryId` with its own cumulative sum of entries pointing at the source. A WRITE_OFF creates no entry, so the engine's sum and the R13 sum can differ when restock and write off mix on one delivery line. Required fix: the return module passes the R13 value explicitly as the inherited value while still setting `source_entry_id`, and the engine's sum is only used for the invariant `sum(inherited) <= source value`. If the engine API cannot take an explicit value, the costing module gets that small change (Bot-003 owns it).
4. FIFO (until #99 if returns come first): `costing.deriveLayer` and `getLayersBySourceLine` already exist; derive one layer per original consumed layer in proportion, remainder on the last (the transfer code is the pattern). If #99 is not merged, document the interim choice in PROGRESS and keep the same contract.
5. Posting service: confirm `postBusinessEvent` accepts the two `sale_return_inventory` entries with different `sourceId` (R24).
6. Stock movement service: confirm the `sale_return` type posts `quantity` with a cost input for value-in lines and returns the line ids needed to store `cost_entry_id`.

## 10. Reporting and reconciliation
Phase 5: returns by customer, by item, by reason, by period; delivery and invoice screens show returned quantity and value; stock valuation reports unchanged (they read the ledger). Refunds: after a credit note is posted the existing customer payment flow can pay it out; a dedicated refund document is out of scope (Q5).

## 11. Acceptance criteria
- AC1. A DRAFT return can be created, edited and deleted; `SR-` numbers are unique and sequential per organization.
- AC2. Creating a return for a delivery that is not POSTED fails; a line cannot exceed returnable quantity (R4) at create and at post.
- AC3. Post of a RESTOCK line increases on hand quantity at the chosen location by the base quantity and creates one `sale_return` movement.
- AC4. The returned cost equals the cumulative share of the delivery line cost; the last return takes the remainder; sum of all returns of a line equals the delivery line cost exactly (FIFO and WAC).
- AC5. For a FIFO item the restocked quantity comes back as inherited layers at the original unit costs; for a WAC item the pool value rises by the inherited value only (the average moves accordingly).
- AC6. Post books Dr Inventory or Write-Off and Cr COGS equal to the line costs; no revenue, tax or receivable lines.
- AC7. Mixed RESTOCK and WRITE_OFF lines post two journal entries with different source ids and correct amounts.
- AC8. Post is idempotent and atomic: a failure after the stock movement leaves no movement, no cost entry, no journal.
- AC9. Reverse restores returnable quantity, reverses movement, cost entries and journals; it fails with `SALES_RETURN_REVERSE_BLOCKED_STOCK_USED` when the restocked units were sold; it fails with `SALES_RETURN_HAS_CREDIT_NOTES` when a linked credit note is not reversed.
- AC10. A delivery with a POSTED return cannot be reversed.
- AC11. A return can be posted for a delivery whose invoice is posted and already has posted credit notes.
- AC12. A linked credit note cannot exceed the returned invoiced value nor the invoice outstanding amount; standalone credit notes still work unchanged (D13 tests stay green).
- AC13. "Create credit note" creates a DRAFT only and never posts it.
- AC14. Batch items require a batch that the delivery issued and cap per batch.
- AC15. A zero cost delivery line returns with zero cost, no journal, and the movement still posts.
- AC16. Uninvoiced delivery lines: returned quantity reduces the invoiceable quantity.
- AC17. Permission matrix: each endpoint is denied without its key; cost fields omitted without `read:inventory-costing`; another organization cannot read or use a return (404).
- AC18. No error response exposes a stack trace or database message.
- AC19. All UI strings exist in en and ar; screens work in RTL.
- AC20. Concurrent posts of two returns for the same delivery line never exceed the delivered quantity (row lock).
- AC21. Costing invariants (pool value, layer remaining, Inventory account) hold after any sequence of sale, return, reversal.
- AC22. Activity log events are written for create, update, delete, post, reverse.
- AC23. Returns by customer and by item reports reconcile to journal totals.
- AC24. Docs (PROGRESS, REGISTRY row) updated in every phase PR.

## 12. Implementation tasks
Phases and gates are in [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md).

## 13. Open questions and defaults applied
| ID | Question | Default applied | Needed by |
|---|---|---|---|
| Q1 | Should posting a return also post the credit note automatically? | No. Draft only (R36), because posting a money document is a user decision. | phase 3 |
| Q2 | Restocking fee, partial credit below cost, exchange | Not supported. Credit note amount can be lower than the returned value (cap only). | later |
| Q3 | Returns without a delivery (walk-in returns, goods sold before the system) | Not supported. Needs a "cost source" choice and costing R31 USER or CONFIRMED_PROPOSAL path. | phase 7 if wanted |
| Q4 | Allow returning to a different warehouse than the delivery's | Yes, any stockable location of the organization (R9). | phase 1 |
| Q5 | Refund document | No. Use customer payment against the credit note. | later |
| Q6 | Return window (days since delivery) | None. Optional organization setting later. | later |
| Q7 | Serial numbers | Not in the repo. Not supported. | n/a |
These are decisions the owner can override. Defaults are recorded here, not silently chosen.

## 14. Decisions to preserve
- A return moves goods and cost; a credit note moves money. They link, they never duplicate each other.
- Returned goods come back at the cost they left with, from the original issue records, never from the current average or a price.
- D13 (credit note is financial only and can be created without a return) and D14 (invoice with posted credit notes cannot be reversed) stay as they are.
- Cost and journal amounts are exactly what the engine and R13 return; no recomputation in the module.
