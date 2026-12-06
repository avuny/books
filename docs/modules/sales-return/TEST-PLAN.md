# Test plan: sales returns

Layers: unit (rules, share arithmetic, contract schemas), service integration with real Postgres in CI (the pattern of the costing integration tests), API tests through the Hono app, web component tests, Playwright e2e. CI is the authority.

| AC | Test | Phase |
|---|---|---|
| AC1 | int: create, update, delete draft; `SR-` sequential, unique under two concurrent creates | 1 |
| AC2 | int: delivery not posted fails; quantity above returnable fails at create and at post | 1, 2 |
| AC3 | int: RESTOCK line adds on hand at the location; one `sale_return` movement | 2 |
| AC4 | unit + int: cumulative cost share, remainder on last, sum equals delivery line cost for 3 partial returns | 2 |
| AC5 | int: FIFO layers inherited per original layer; WAC pool value rises by inherited value | 2 |
| AC6 | int: journal lines Dr Inventory or Write-Off, Cr COGS only | 2 |
| AC7 | int: mixed conditions post two entries with different source ids | 2 |
| AC8 | int: fault injection after movement, after cost, after first journal: nothing persists; post twice returns same | 2 |
| AC9 | int: reverse restores quantity, reverses all; blocked after the units were sold; blocked with a linked credit note | 2, 3 |
| AC10 | int: delivery reverse blocked when a posted return exists | 2 |
| AC11 | int: return on a delivery whose invoice has posted credit notes works | 3 |
| AC12 | int: linked credit note cap (returned invoiced value and invoice outstanding); old credit note tests unchanged | 3 |
| AC13 | int: create credit note from return leaves DRAFT | 3 |
| AC14 | int: batch from the delivery required, per batch cap, foreign batch refused | 1, 2 |
| AC15 | int: zero cost delivery line: movement posts, no journal | 2 |
| AC16 | int: returned quantity lowers invoiceable quantity; fully invoiced lines unaffected | 3 |
| AC17 | int: permission matrix per endpoint; cost fields omitted without `read:inventory-costing`; other org gets 404 | 1 to 3 |
| AC18 | int: forced failures return generic messages | 2 |
| AC19 | unit: en and ar key parity; e2e RTL | 4 |
| AC20 | int: two concurrent posts on the same delivery line never exceed delivered quantity | 2 |
| AC21 | int: costing invariants after a sale, partial returns and reversals; reconciliation query | 2, 5 |
| AC22 | int: activity events for each action | 1 to 3 |
| AC23 | int: reports reconcile to journals | 5 |
| AC24 | review checklist: PROGRESS and REGISTRY updated | all |

**Evidence and gates, 2026-12-05.** Phase 1 merged in #802 (`bfa20ab7`, migration `0093_sales_return`) with CI & Deploy 47529574614 and Tests 47529574638 green on head `69fd8349`.

**P1-08, the phase 1 database evidence, is `sales-return.routes.int.test.ts`** (PR #819, merged in `70c0d92a`). Green on Tests run 47564464990 (API integration job 145812964861: 16 of 16 passed in 121s) and CI & Deploy run 47564464964, head `763efdee`. It drives the real Hono app against the test database through the real flow: sign-up, organization, catalog, confirmed sales order, posted delivery, then the return. What it proves, by AC:

- **AC1.** Create, get, list, update and delete a draft; the DTO of a draft (no movement, no journal, no posted stamp); `SR-` numbering per organization; two concurrent creates get two numbers and a second organization starts again at `SR-000001`.
- **AC2, create-time half.** An unknown delivery is 404, a draft delivery is 409 `SALES_RETURN_DELIVERY_NOT_POSTED` (and the returnable view refuses it for the same reason), a quantity above the delivered quantity is 409 `SALES_RETURN_EXCEEDS_RETURNABLE`, and exactly what is left is accepted. The post-time half is phase 2.
- **AC14, create-time half.** A delivery issued from two batches reports both with what each issued; a foreign batch id is 422 `SALES_RETURN_BATCH_NOT_ON_DELIVERY`; a line on a batch-issued delivery that names no batch is refused the same way; naming a batch the delivery issued is accepted. A restock line with no destination takes the delivery line's location (R9) and a location that cannot hold stock is 422 `SALES_RETURN_LOCATION_INVALID`. The per batch cap is a post-time check and is phase 2.
- **AC17, first half.** Every route 401 without a token; a signed-in outsider 403 `ROLE_PERMISSION_DENIED`; a member with only `read:sales-return` reads but is refused create, update and delete; a member with no permissions is refused everywhere; another organization gets 404 on get, patch and delete, never sees the row in its list, and cannot reach the other organization's delivery for a return.
- **Contract validation.** Empty body, empty lines, zero quantity, a written-off line with a destination and an empty patch are 422 `VALIDATION_ERROR`; the list page cap is enforced by the contract (`pageSize` 201 is 422).

**Not covered by it, and moved to the phase 2 rows:** AC18 (forced failures return generic messages) and the post-time caps under a row lock need the post route, which does not exist yet. AC17's cost-omission half is proved here too: the read path change merged in #817 (`6fc0a821`) and the HTTP case is one of the 16. Nothing here is a posting test.

This file was written without a local run: the box has no Postgres or Docker, so CI was the first execution. The first revision to go green is the one above, `763efdee`; the run ids are also recorded in PROGRESS. Two revisions before it were red, and what they found is recorded in PROGRESS P1-11: the "untracked tenant" the first draft assumed cannot exist through the API, because the item rules make `isBatchTracked` follow `isInventoryTracked`.

AC4's arithmetic is now unit-tested directly: `returnedCostMinor` in `packages/contracts/src/sales-return/rules.ts` (PR #806) is the R13 rule, with the 440-over-4 example, the 100-over-3 remainder case and the six-decimal case. Phase 2 still needs the integration row for it.

Phase 2 rows wait on two gates, both recorded in PROGRESS ("Phase 2 plan and gates"): Bot-001's explicit #99 confirmation, and Q8 for the per batch cap and the inherited cost per line. Both cleared on 2026-12-06: the owner approved Q8 option 1 at 00:53:53 EET and lifted the phase 2 hold in the same message (see PHASE-2-DESIGN.md), and the code is in four PRs: #840, #841 and #848 are in `dev` - #840 and #841 merged on 2026-12-06 by the fleet account on an approval that is unverified and under review, #848 merged by Bot-001 after an ordinary review and carrying no migration - while #859 is in `dev`, merged as `65a4cc45`, test-only and carrying no migration.

**Phase 2 evidence, 2026-12-06.** `sales-delivery.allocation.int.test.ts` (PR #840, head `40aeda78`, Tests 47582968712 and CI & Deploy 47582968683 green) covers the allocation write path: one movement line per batch slice, each naming the delivery line, for a split delivery and a single-batch one. The create-time allocation rules and the posting path are in `sales-return.routes.int.test.ts` on #841 (`695ae190`, Tests 47592864994, CI 47592864995) and #848 (`086354e9`, Tests 47652859156, CI 47652858994, merged as `e60505be`): a return line names the allocation it gives back and takes the batch from it, an allocation the delivery did not issue is 422, a delivery with no allocation refuses with `SALES_RETURN_ALLOCATION_UNAVAILABLE`, the restock posts at the inherited cost with a layer per allocation pointing at the layer it came from, a write-off posts its own entry and moves no stock, a return past the slice is refused 409, and a reversal empties the layers it created and makes the slice returnable again. The five rows that paragraph left open are on #859 (`0a9672ac`, Tests 47656178903, CI 47656178988), test-only and stacked on #848: the zero-cost line and its concurrent double post (AC15), fault injection that collides for real plus the sequential second post (AC8, and AC18's forced-failure path), the journal lines read against the mapped accounts (AC6, AC7), the costing invariants through the reconciliation endpoint (AC21), and on-hand per batch before and after a return.

**AC20 (two concurrent posts) is covered as of `efbe021`** (Tests 47631200834, CI & Deploy 47631200815): two posts of one return at the same moment give one 200 and one 409 `SALES_RETURN_ALREADY_POSTED` with a single movement, and two drafts that together pass a three-unit slice give one 200 and one 409 `SALES_RETURN_EXCEEDS_ALLOCATION` with two of the three units returned. The first of those found a real hole - `post` did not lock the return header - which is fixed in the same head; PHASE-2-DESIGN.md section 6.3 records it.

**Nothing in the phase 2 rows is open now.** AC8 (fault injection and post idempotency), AC15 (zero-cost line), AC21 (costing invariants after returns), the journal line detail of AC6/AC7 and on-hand per batch before and after a return are all written on #859 and green there. PHASE-2-DESIGN.md section 6 maps each owner condition to its proof and to the gaps that remain, which are narrower now: only a burst of more than two concurrent posts. The 3 @ 10 / 2 @ 11 shape and a legacy delivery with null `source_line_id` are both proved on the same branch at `0a9672ac` (Tests 47656178903, CI 47656178988).

Fixtures: items FIFO and WAC (WAC through the engine directly while the item guard is on), batch item with FEFO split delivery, delivery fully invoiced and paid, delivery uninvoiced, delivery with zero cost line, delivery of 3 units cost 1,000 (remainder case: returns of 1, 1, 1 give 333, 334, 333 under cumulative half up (sum 1,000); verify against the engine helper, not by hand).
Static checks: a test greps the module for `cost_price` and for direct writes to costing tables (rule R5 and section 2.2).
