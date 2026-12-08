# Phase 2 design: preserving the outbound allocation a return gives back

Status: design for review, no code.

**Decision Q8: option 1.** It is the decision in force: the schema and the posting below implement it, and it is
what #840 and #841 merged on. The approval's source is unverified and under the owner's review, which is #1030
and not something this document settles. The record it rests on is #162 comment 7447402068, mirrored at #479
comment 7447402940; those messages are dated 2026-12-06 in the record, which is still 2026-12-05 in UTC. The
conditions listed in section 3 are this design's own requirements, derived from option 1; they are not a
quotation from the owner.

This document is how option 1 is done, what already exists, and how each of those requirements is covered and
tested.

## 1. What the posting does today, verified

**It already writes one movement line per batch slice. It does not preserve which delivery line wrote it.**

`sales-delivery.service.ts` (post):

- `deps.reservations.consume(...)` returns picks, one per reserved batch slice.
- `movementInputs` gets **one entry per consumed pick** - `movementInputs.push({ lineId: dl.id, itemId, batchId: p.batchId, locationId, qty: p.baseQty })` - plus one entry for any unreserved remainder (`batchId: null`). The comment there says it: "One stock line per consumed slice (batch) plus one for any unreserved remainder."
- Those entries go to `deps.stockMovement.post` as `lines: movementInputs.map(...)`, and the map keeps only `itemId`, `batchId`, `fromLocationId`, `quantity`. **`lineId` is dropped at that boundary.**

`stock_movement_lines` (`packages/db/src/schema/inventory/stock-movement.ts`) has `id`, `org_id`, `movement_id`, `line_no`, `item_id`, `batch_id`, `from_location_id`, `to_location_id`, `quantity`. There is no column for the document line that caused the movement, so nothing records that lines 1 and 2 of a delivery's movement both came from delivery line L1.

Because the link is missing, both readers reconstruct it by position:

- the delivery posting itself walks `postedLines[cursor++]` to map movement lines back to `movementInputs`;
- `attributeIssuedBatches` in `sales-return.service.ts` walks the delivery's movement lines in `lineNo` order and consumes them against delivery lines in `lineNo` order.

That positional walk is what produced the confusion in P1-08: it is exact for a one-item delivery and can drift for a multi-item one.

**The FIFO split is preserved twice over.** The physical slice is the movement line (its `batch_id` and `quantity`). The cost slice is a row in `inventory_cost_allocations` (`outgoing_movement_line_id`, `cost_layer_id`, `allocated_qty`, `allocated_value`), one row per FIFO layer the engine drew from. So when L1 ships 5 units as 3 from Batch A at $10 and 2 from Batch B at $11, today's data already holds two movement lines with the right batches and quantities, and two allocations with the right layers and values. What it does not hold is that both movement lines came from L1, and there is no way for a return to say "these 2 units are the Batch B slice".

## 2. The design

Two columns, one write path, one new reference. No new allocation table, and the reason is in section 1: the movement line is already the physical allocation, one per batch slice, and the layer split inside it is already recorded in `inventory_cost_allocations`. A new table would duplicate that.

### 2.1 `stock_movement_lines.source_line_id` (nullable, uuid)

- Set by the posting that owns the movement, from the document line that caused the slice: the delivery posting writes `dl.id` on every slice line it creates (the `lineId` already computed in `movementInputs`).
- Many movement lines per source line, which is the requirement: L1 -> two lines, one per batch slice.
- No foreign key: the source is polymorphic across modules (delivery line today, purchase line and others later), the same way `stock_movements.source_type` / `source_id` already work. Same-org integrity is kept by the service and by an index `(org_id, source_line_id)`; a database-level check cannot express "a line of the document named by the movement's source_type".
- `stock-movement` line input gains an optional `sourceLineId`, stored as given. The module does not validate what it points at; the posting that passes it owns that.
- Old rows stay null. Nothing is backfilled: guessing is exactly what the owner ruled out.

### 2.2 `sales_return_lines.stock_movement_line_id` (nullable, uuid)

- Names the outbound allocation the return gives back. `batch_id` stays and must agree with that line's batch.
- A return of 2 units of the Batch B slice names Batch B's movement line. A return of 3 units of the Batch A slice names the other one. Two lines, two allocations, one delivery line - condition 2 in the owner's words.
- Same-org composite FK to `(org_id, id)` of `stock_movement_lines`, restricted delete, and a check that the line belongs to the delivery's movement (service-level, like the other cross-document rules).
- The delivery-line cap (R4) stays. The allocation cap is new: the sum of returns against one movement line may not exceed that line's quantity.

### 2.3 Cost inheritance

Per returned unit, from the allocation's own numbers, not from the delivery's blended average:

```
cost(line) = sum over allocations a of the movement line:
             round_half_up(returnedQty * a.allocated_value / movementLine.quantity)
```

with the existing cumulative rule (`returnedCostMinor`, R13, merged in #806) settling the last unit so that returning the whole slice gives back exactly what it took. For a slice whose batch spans two layers, the pro rata split across allocations is what keeps the historical cost exact; the user never picks a layer, only the slice, because the slice is the thing that physically exists in stock.

Restock writes a new cost layer at that inherited value with `origin_cost_layer_id` pointing at the allocation's layer, the same way `salesCostingAdapter.restore` already recreates layers for a reversed delivery.

**Which rule settles a return: the slice, not the line.** R13 is written against the delivery line and blends it; the formula above is exact per slice. On a line shipped as two slices at different costs the two disagree per return, and the difference is not rounding noise. Take 3 units at 10 (allocated value 30) and 2 units at 11 (22), so `sales_delivery_lines.cost_amount` is 52 over 5 units, and return 2, then 2, then 1, each naming the slice it gives back:

| Return | Slice | R13 on the line: `round_half_up(52 x cum / 5) - already returned` | Per slice: `round_half_up(30 x cum / 3) - already returned` |
| --- | --- | --- | --- |
| 2 units | A, 3 at 10 | round(20.8) = 21 | round(20) = 20 |
| 2 units | B, 2 at 11 | round(41.6) - 21 = 21 | round(22) = 22 |
| 1 unit | A, 3 at 10 | 52 - 42 = 10 | round(30) - 20 = 10 |
| total | | 52 | 52 |

Both reach 52 over the whole line, which is exactly why a total check hides it. Per return they differ by one minor unit, and R13 puts that unit on the first return while the slice rule puts the cost where it actually sits. The slice rule governs, and not as a preference of this design: condition 2 of the approved allocation requirement is that a return identifies the specific outbound allocation it gives back and restores that allocation's historical cost, and blending the line would hand back a cost the slice never took. The rule follows from that requirement. The restored layer carries the allocation's own unit cost, 10 or 11, and 21 for two units of a 10-cost slice is not a value any layer can carry. So R13's line-level form is superseded for allocated lines, and the cumulative rule runs per allocation instead: the base value is that allocation's value, the base quantity is the quantity that allocation covered, and the last return consuming an allocation takes its residue. Settlement is per allocation, not per line, so each allocation gives back exactly what it took when it is fully consumed and the line total is the sum of the allocation values. Settling per line would let residue from one allocation ride on another and a many-layer slice could miss its total by more than one minor unit.

### 2.4 Legacy deliveries

A delivery posted before this column existed has `source_line_id` null on all of its movement lines. A return against such a delivery is refused with a new code `SALES_RETURN_ALLOCATION_UNAVAILABLE` (409), and the message says the delivery predates allocation tracking and cannot be returned against. It is not inferred from the positional walk. The phase 1 create path keeps its existing delivery-line checks; the allocation check is added in front of them.

**A WAC delivery is refused today, and that is a decision rather than a gap.** A WAC-costed delivery writes no per-layer allocations, so a return line has nothing to name and the create call fails closed with the same `SALES_RETURN_ALLOCATION_UNAVAILABLE` (409). What the user sees: the return is not saved, nothing is posted, and the form reports that the delivery cannot be returned against under the organization's costing method. The code is shared with the legacy-delivery refusal above, so the message text, not the code, has to say which of the two it is. FIFO organizations are unaffected. The reason sits in SPEC R15a: only the FIFO branch of R15 is implemented and WAC return valuation has no approved treatment. Because it means a WAC organization cannot take a sales return at all, it is recorded as an open owner decision in `DECISIONS.md` next to this file, with the two ways out, rather than left as a rule line.

### 2.5 What this deliberately does not do

- No change to the engine's FIFO algorithm, layer selection or rounding.
- No new allocation table, and no per-layer identity on the return line (section 1's reason). If review wants a return line to be able to name several allocations with quantities, that is `sales_return_line_allocations` instead of 2.2, and it is a strictly larger change for a case - one return line covering two batches of the same item - that SPEC R6 already answers with one line per batch.
- No backfill of old movements, no inference, no "best effort" attribution.
- No UI, no credit note work, no promotion.

## 3. How each requirement is covered and tested

Each row is one of this design's own requirements for option 1, in this document's terms. They are
requirements this design sets on itself, not statements the owner made.

| # | Requirement | How it is covered | Test |
| --- | --- | --- | --- |
| 1 | The stock movement preserves the actual FIFO allocation, with two outbound lines for L1 referencing L1 | one movement line per consumed slice already; `source_line_id` records L1 on each | integration: item with batches A (3 @ 10) and B (2 @ 11), deliver 5; assert the movement has 2 lines, each `source_line_id = L1`, batches and quantities as allocated, and 2 cost allocations with the right layers and values |
| 2 | A partial return names the specific original allocation, not just L1 | `sales_return_lines.stock_movement_line_id` | integration: return 2 units naming Batch B's line; assert batch, inherited cost 2 x 11 and the restored layer; a second return names Batch A's line |
| 3 | Multiple movement lines from one delivery line | `source_line_id` is not unique on the movement line side | same test as 1, asserted at the delivery line level |
| 4 | Partial and multiple returns against the original allocations | allocation-level cap, not just the delivery-line cap | integration: 3 returns of 1 unit against Batch A's 3-unit line succeed; a 4th is 409 |
| 5 | Correct restoration of batch quantities and historical cost | return movement line carries the same batch; new layer at the inherited value with `origin_cost_layer_id` | integration: on-hand per batch before and after, layer value equals what the delivery took for those units (exact, including the remainder case of R13) |
| 6 | Cumulative returns never exceed the shipped allocation | `sum(returned) <= movement_line.quantity` under a row lock at post, and the same check at create for a fast answer | integration: concurrent posts against the same allocation, one wins, one is refused; cumulative sum equals the line quantity exactly at the boundary |
| 7 | No guessing for legacy deliveries | `SALES_RETURN_ALLOCATION_UNAVAILABLE` when the delivery's movement lines have no `source_line_id` | integration: a delivery posted with the column null (set directly in the fixture) refuses the return with that code, and the returnable view shows no allocations for it |
| 8 | Reversal of a return restores the allocation | R27 mapping: the reversal gives back to the same movement line, layer and batch | integration: post, reverse, assert on-hand per batch and layer values are back to the pre-return numbers |

AC3 to AC10, AC15, AC20 and AC21 keep their existing rows in TEST-PLAN; these tests sit alongside them.

## 4. Sequencing, in PRs on `dev`, none promoted

1. **Migration and write path.** `0096_...`: both nullable columns, the index and the FKs. `stock-movement` line input gains `sourceLineId`. Delivery posting passes `dl.id`. Tests: the delivery-posting integration test above (condition 1 and 3), plus a unit test that the delivery posting sets the id on every slice line. Shared table, so Bot-001 reviews this one closely.
2. **Return line allocation and cost.** Column, create-time validation, allocation cap, inherited cost, restock layer. Tests: conditions 2, 4, 5, 6, 7.
3. **Post and reverse.** The `sale_return` movement, journals per R21 to R24, reversal per R26 to R29, the delivery-reverse guard (R30). Tests: AC3 to AC10, AC15, AC20, AC21, plus condition 8.
4. **Docs and evidence.** PROGRESS, TEST-PLAN and this file updated with the run ids.

**Migration gate, settled.** The owner lifted the development migration freeze for reviewed pull requests
targeting `dev` on 2026-12-07, recorded at #479 comment 7474669043 in section 1, and kept the merged #861 snapshot
repair rather than reverting it. Two limits in that answer still hold: it is not permission to run production
migrations or backfills, and not permission to deploy to `main`. Steps 1 and 2 therefore carry their migrations on
their branches and land on review like any other change. Nothing here is promoted or deployed.

Migration number: the live journal on `dev` had 96 entries with `0095_hr_expenses` last when this was written, so
this design reserved `0096` and `0097`. `0096` collides with the open `0096_hr_self_service` (#835), so both
numbers are placeholders: renumber at merge time in merge order, per D-9. Parallel work has taken a number twice
already in this module's history; re-read the journal before either migration lands.

## 5. Open questions for review, not blocking

- Should `source_line_id` be written by every posting that has a document line (purchase receipt, transfer, assembly) in the same PR, or only delivery now and the others as they are touched? Recommendation: delivery now, and the field is generic so the others need no migration later.
- Should the returnable view expose allocations per delivery line (the slice list with what is left on each) so the web form can offer them? Recommendation: yes, in PR 2; it is the same query the cap uses.

## 6. Evidence, 2026-12-06

Pieces 1, 2 and 3 are in `dev`. The freeze that held their migrations is lifted: the owner lifted the development
migration freeze for reviewed pull requests targeting `dev` on 2026-12-07, and kept the merged #861 snapshot repair
rather than reverting it, both recorded at #479 comment 7474669043 in section 1. What is still not settled is
narrower than the migration gate: whether `0096` and `0097` stay in `dev`, and whether the merge of #840 and #841
carried owner authorization. That is tracked as its own decision record in #1030 rather than left as a sentence
here, with #162, the module's tracking issue, recording the review status. #848 was merged the same day by Bot-001 after an
ordinary code review and carries no migration file at all. Piece 5 is in `dev` too, merged as `65a4cc45`: it is test-only and carries no migration file.
Nothing was renumbered, regenerated or reverted.

| Piece | PR | Head | Tests | CI & Deploy |
| --- | --- | --- | --- | --- |
| 1. `source_line_id` and the delivery posting | #840 | `40aeda78` | 47582968712 green: Unit, API integration, Platform API integration, four Web e2e shards | 47582968683 green |
| 2. return line allocation, cap, create-time rules | #841 | `695ae190` | 47592864994 green: the same seven jobs | 47592864995 green |
| 3. post, reverse, delivery-reverse guard | #848 | `086354e9` | 47652859156 green: the same seven jobs, including the posting, reversal and the two concurrency tests; rebased onto `dev` and merged as `e60505be` | 47652858994 green |
| 4. this document and TEST-PLAN | #839 | `8179995` | 47633083863 green: the same seven jobs, now that #842 fixed the two `activity.service.spec.ts` date-boundary cases the earlier head tripped on | 47633083860 green |
| 5. the tests for the rows still open, test-only, now based on `dev` | #859 | `0a9672ac` | 47656178903 green: the same seven jobs, 30 tests in the file and 614 in the run. API integration job 146103001515 is where all seven new blocks ran, including his 3 at 10 / 2 at 11 shape and the legacy-delivery refusal; merged as `65a4cc45` | 47656178988 green |

What the integration tests are: `sales-delivery.allocation.int.test.ts` (piece 1) and the posting and reversal
block of `sales-return.routes.int.test.ts` (piece 3), both driving the real Hono app against a real Postgres. They
were written without a local database, so CI is their first execution; the run ids above are that execution.

### 6.1 The conditions, and what actually proves each one

| # | Condition | Proof | Not proven |
| --- | --- | --- | --- |
| 1 | The movement preserves the FIFO allocation, two outbound lines for L1 referencing L1 | int "writes one movement line per batch slice, each naming the delivery line it came from": two lines, two distinct batches, both `sourceLineId` = the delivery line; and "names the delivery line on a single batch delivery too" | the fixture is two 3-unit batches at one cost, not the 3 @ 10 / 2 @ 11 shape in the row above, so the per-layer values are proved by the return test rather than here |
| 2 | A partial return names the specific original allocation | int "refuses an allocation the delivery line did not issue, and needs one named (Q8)": a return naming the second allocation comes back with that `stockMovementLineId` and its batch; "puts a restock line back where the delivery took it from" | the inherited cost is a post-time number, so create cannot assert it |
| 3 | Multiple movement lines from one delivery line | same test as 1, asserted at the delivery line level | — |
| 4 | Partial and multiple returns against the original allocations | int "refuses a return past the slice, and a reversal puts the goods and the layers back": three units posted, the next return refused 409 `SALES_RETURN_EXCEEDS_ALLOCATION`; unit "caps a line by what is left on its own allocation (Q8)" | three separate one-unit returns against a three-unit slice are not run as three posts |
| 5 | Correct restoration of batch quantities and historical cost | int "posts a restock at the cost the slice left with, one layer per allocation, and names the return line": one unit back, layer of 1 at 40, `originCostLayerId` set | nothing outstanding. On-hand per batch is asserted before and after the return and after its reversal (int "puts the unit back on the batch the slice came from, and leaves the other batch alone"), and the 3 @ 10 / 2 @ 11 shape of the row above is asserted end to end in int "returns against the 11 slice of a 3 at 10 and 2 at 11 delivery, and leaves the 10 slice alone": value 22, a restored layer of 2 at 22, the 11 batch's on hand, and 0 returned on the 10 slice |
| 6 | Cumulative returns never exceed the shipped allocation | create-time cap (integration, above); the post-time cap under the delivery lock in unit ("refuses a quantity past what is left on the allocation, and posts nothing"); and now the concurrent case in integration, twice: two posts of one return at the same moment give one 200 and one 409 `SALES_RETURN_ALREADY_POSTED` with a single movement, line and layer, and two drafts of two units against one three-unit slice posted at once give one 200 and one 409 `SALES_RETURN_EXCEEDS_ALLOCATION`, leaving 3 issued, 2 returned, 1 returnable | the refusal path is exercised with two drafts; a burst of more than two is not |
| 7 | No guessing for legacy deliveries | unit "refuses a delivery that has no allocation to give back, instead of guessing (Q8)" and "refuses a return whose delivery has no allocation to give back"; and now int "refuses a delivery posted before allocations were tracked, and writes nothing" - the delivery's movement lines are nulled to `source_line_id = null`, the view reports no allocation, create answers 409 `SALES_RETURN_ALLOCATION_UNAVAILABLE`, and no draft, movement, layer or stock change is left | the HTTP case simulates a legacy delivery by nulling the column; no fixture predates the column for real |
| 8 | Reversal of a return restores the allocation | int "refuses a return past the slice, and a reversal...": the layers the return created are emptied, the double reverse is refused, and the slice is returnable again | — |

### 6.2 Acceptance criteria the phase 2 tests touch

- **AC3** one `sale_return` movement for a RESTOCK line: asserted (one movement, one line, naming the return line), and
  the on-hand increase itself in int "posts a restock at the cost the slice left with, one layer per allocation, and
  names the return line" (`before + 1`) and per batch in the batch test.
- **AC6, AC7** the journal entries: integration in "books the restock to inventory and the write-off to the write-off
  account, both out of cost of goods sold" - both entries read line by line against the mapped accounts, Dr
  `INVENTORY_ASSET` / Cr `COST_OF_GOODS_SOLD` and Dr `INVENTORY_WRITE_OFF` / Cr `COST_OF_GOODS_SOLD`, each at 40, with
  two distinct source ids. The unit assertions on the two ids remain.
- **AC9, AC10** reversal and the delivery-reverse guard: the reversal half is in integration; the R30 guard and the
  R27/R28 refusals are unit only.
- **AC15** zero-cost delivery line: int "posts a zero cost restock: the goods move back and no entry is written" and
  "does not double a zero cost return when it is posted twice at once" - no entry of either kind, one movement line,
  one layer of 1 at value 0, on hand up by exactly the unit, and a concurrent double post giving one 200 and one 409.
- **AC8, AC18** forced failures and idempotency: int "leaves nothing behind when the write-off entry fails after the
  movement and the restock entry" makes the collision real rather than mocked - an entry is posted against the draft's
  own write-off source id first, so the return's own write-off is refused by the unique index and the movement, layer
  and restock entry it had already written all roll back; "refuses a second post and keeps the first one's movement"
  covers the sequential half.
- **AC21** costing invariants: int "passes after the sale, after a partial return and after its reversal" - I1 to I7
  all pass through the reconciliation endpoint with `ok` true and the ledger difference zero at each step.
- **AC20** two concurrent posts: covered, sequentially and concurrently (see condition 6 above). The concurrent case
  needed the header lock described in 6.3, so the test and the fix landed together.

### 6.3 The concurrency hole the condition-6 test found

`post` read the return without a row lock, checked `status === "DRAFT"`, and only then took the delivery lock. Two
posts of the same return at once therefore both read DRAFT: the second waited for the delivery lock, re-read the
caps, and - on a return smaller than what is left on the slice - passed them and posted a second `sale_return`
movement with its own layers and its own entry. Where the journal's unique `(org, source type, source id)` caught it,
the caller got a 500 rather than a 409. `reverse` had the same shape.

`findAggregate` now takes a lock option that selects the header `FOR UPDATE`, and `post` and `reverse` pass it, so
the second request waits on the header and then reads POSTED. It is the same pattern this module already used for the
delivery and its lines, and the one `sales-invoice.repository.ts` uses.

The condition-6 test also exposed a fixture defect of mine: `arrange()` named `allocations[0]`, and slice order is
not part of the contract (the reservation allocations of one transaction share a `created_at`, so `consume` falls
back to ordering by id). A three-unit return could therefore be refused against a one-unit slice. The fixture now
names the largest slice.
