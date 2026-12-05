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

**Evidence and gates, 2026-12-05.** Phase 1 merged in #802 (`bfa20ab7`, migration `0093_sales_return`) with CI & Deploy 47529574614 and Tests 47529574638 green on head `69fd8349`. The phase 1 rows above are **not** covered by the integration tests they name: P1-08 is unwritten because this box has no Postgres, so AC1, AC2, AC14, AC17 and AC18 have unit coverage only (schemas, rules, service cases) and no database test yet. Do not read the phase 1 merge as those acceptance criteria passing.

AC4's arithmetic is now unit-tested directly: `returnedCostMinor` in `packages/contracts/src/sales-return/rules.ts` (PR #806) is the R13 rule, with the 440-over-4 example, the 100-over-3 remainder case and the six-decimal case. Phase 2 still needs the integration row for it.

Phase 2 rows wait on two gates, both recorded in PROGRESS ("Phase 2 plan and gates"): Bot-001's explicit #99 confirmation, and Q8 for the per batch cap and the inherited cost per line.

Fixtures: items FIFO and WAC (WAC through the engine directly while the item guard is on), batch item with FEFO split delivery, delivery fully invoiced and paid, delivery uninvoiced, delivery with zero cost line, delivery of 3 units cost 1,000 (remainder case: returns of 1, 1, 1 give 333, 334, 333 under cumulative half up (sum 1,000); verify against the engine helper, not by hand).
Static checks: a test greps the module for `cost_price` and for direct writes to costing tables (rule R5 and section 2.2).
