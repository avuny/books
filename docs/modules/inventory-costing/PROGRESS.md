# PROGRESS: Inventory Costing (Weighted Average Cost and cost integrity)

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v1.0 · 2026-11-27 |
| Analysis | [`ANALYSIS.md`](./ANALYSIS.md) |
| Last updated | 2026-12-05 |
| Current phase | Phases 5 and 6 merged to dev (#165, #170, #443). Phase 7 (web UI) and 8 (hardening) not started. Gates 5 and 6 unsigned |
| Tasks done | 12 / 22 |
| Gates passed | 0 / 9 signed off. Phases 1 to 6 are merged to dev with green CI, but no gate has a recorded sign-off. See "Gate state" below |

## How to use this file
Resume protocol: 1) read AGENTS.md files, ANALYSIS.md and SPEC sections 0 to 4 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Each phase ships as its own PR. Manufacturing (assembly) waits for gate 6.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action
> **Gate 6 sign-off, then phase 7.** Phase 6 is merged (#443) and its daily cron and the I5 extension are wired, so what remains is not code: the post-deploy smoke has to be recorded after the owner's release to `main`, and the gate needs the owner's sign-off. It stays unsigned until both exist, and manufacturing stays blocked behind it. Open in parallel: decisions W4, W7, W8 and W9 (Decision log), and phase 7 (web UI) is not assigned. Re-check the journal against origin/dev before every push.

## Status board
| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 0 | Decisions and repository checks | 2 | gate 0 | [x] |
| 1 | Pure math, contracts, schema and migration | 4 | gate 1 | [x] |
| 2 | Valuation engine, FIFO strategy, cost input enforced | 4 | gate 2 | [x] |
| 3 | WAC strategy | 4 | gate 3 | [x] |
| 4 | Adjustments | 2 | gate 4 | [x] |
| 5 | Conversion and backfill | 2 | gate 5 | [x] |
| 6 | Reports and reconciliation | 2 | gate 6 | [x] |
| 7 | Web UI | 1 | gate 7 | [ ] |
| 8 | Hardening and docs | 1 | gate 8 | [ ] |

`[x]` on a phase means its tasks are merged to dev with green CI. It is **not** a gate sign-off: no gate has an owner sign-off recorded, and gate 6 stays unsigned on purpose (see Gate state).

## Tasks
| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Close open decisions | Decision log filled | [x] |
| P0-02 | Run SPEC section 14.2 checks | Results in the verification log | [x] |
| P1-01 | Pure arithmetic and rules in contracts (issue value, receipt value, millions helpers, cost input schemas) | Property tests for AC5 | [x] |
| P1-02 | Error codes and locales en and ar | Locale parity test | [x] |
| P1-03 | Schema: pools, entries, layer, allocation and adjustment line columns | Section 5 matches code | [x] |
| P1-04 | Migration with backfill flags, tested on a copy of data | AC17 | [~] |
| P2-01 | Valuation engine port and FIFO strategy | Existing FIFO tests pass unchanged | [~] 2a done: engine and FIFO strategy behind the costing service, no caller uses it yet. 2b to 2d move callers over. Sales delivery keeps its own FIFO adapter until a later phase. |
| P2-02 | Stock movement post and reverse call the engine, cost input required for value-in | AC1 | [~] 2b: post costs value-in lines that carry a cost, through a costing port. Requirement (reject lines without cost) is switched on in 2c, once callers stop writing their own layers, so nothing double-counts. Reverse inherits cost in 2c. |
| P2-03 | Opening stock and purchase receipt pass cost inputs, opening cost required | AC1, AC2 | [~] 2c part 1: purchase receipt passes the document value as cost (layer now written by the stock movement, currency and receipt date carried); opening stock requires a cost per line (explicit 0 is stored as zero-cost, reason OTHER, to confirm). 2c part 2: adjustment gain lines carry unitCost (and a reason for zero), confirm fails with INVENTORY_ADJUSTMENT_COST_REQUIRED without it, and the layer is now written (it was missing, ANALYSIS F3). Adjustment form: gain lines show a unit cost pre-filled with a proposal (last receipt layer, here first, then any location); kept as is it is stored as CONFIRMED_PROPOSAL, any other typed cost as USER; no proposal means a typed cost or a free reason. Still to do: require cost on all value-in lines, sale return and reversal inheriting cost, missing inventory row error. |
| P2-04 | Transfer uses the engine, uncovered quantity fails | AC6, AC7 | [~] 2d: internal moves (transfer, transit, return) move FIFO layers with the stock through the engine: source layers are consumed, inherited layers are written at the destination keeping date and origin. A forward move of uncosted stock fails with COST_UNDETERMINED (R6, R34). A reversal moves what is covered and never fails on old uncosted stock. No migration, the derived-source unique index already allows one layer per consumed layer. |
| P3-01 | WAC receipt and issue with locks and seq | AC4, AC5 | [~] 3a: `wac-strategy.ts` (pool row lock first, append only entries with seq, exact integer math, last unit takes the remainder), engine dispatch by item method, stock movement costs WAC value-in, value-out and reversals through the port. Unit tests cover worked examples 1 to 6 and a random no drift run. Not yet run on a real database. |
| P3-02 | WAC reversals and sale return inheritance | AC8, AC9 | [~] 3a: reversal rules R27, R28, R30 and inheritance R31 are in the strategy and tested. The sales return caller does not use it yet (it moves with sales delivery). 3b: the strategy also takes a value the caller computed (`assertInheritedFits`), used as the cap only, for the sales return path where R13 can differ from R31's share when restock and write off mix on one delivery line (sales return SPEC 9.4 check 3). R31's computed share is unchanged and still the default when no value is passed. 3c: an inherited value that names a movement rather than a cost entry (assembly produce) is read by the engine from that movement's own allocations and issue entries (`movementInheritedValue`), on the WAC and the FIFO receive path, so a caller cannot state a value the movement does not hold. |
| P3-03 | Negative stock block, currency, zero cost rules | AC2, AC6 | [~] 3a: a WAC issue above the pool fails with COST_NEGATIVE_STOCK_NOT_SUPPORTED even when the item allows negative stock. Other currency fails. Zero cost needs a reason. A WAC value-in line without cost fails. |
| P3-04 | Concurrency and idempotency tests on a real database | AC11 | [x] 3d: `inventory-costing.wac.int.test.ts` runs the real stock movement path (worked example, 25 concurrent receipts and issues with no drift, negative block, reversal block with clean rollback, missing cost) against a real database with real row locks. It runs in the `API integration tests` job (`pnpm --filter @avuny/books-server test:int`, `LOCAL_NEON_WS_PORT=5433`), so AC11 is proven in CI. |
| P4-01 | Adjustment lines with cost, gain requires cost, loss uses engine | AC12 | [x] 4: confirm posts with `engineCosted`, so every value-out line of any method is costed by the engine (FIFO layers or WAC pool) and the stock movement returns the costed value. A loss with no cost layers fails. Covered by the AC12 integration test `inventory-adjustment.costing.int.test.ts` on a real database (loss books the engine value for FIFO and WAC), which runs in the `API integration tests` job. |
| P4-02 | Adjustment journal with real amount, failure aborts | AC12 | [x] 4: journal amount is the net costed value (gain posts value_increase, loss posts damage or shortage, zero posts none). A journal failure throws and rolls back the whole confirm (INVENTORY_ADJUSTMENT_JOURNAL_FAILED, 422). The rollback path is covered by the same AC12 integration test (forced journal failure rolls back the movement, the cost entries and the balance). |
| P5-01 | Conversion operation with drift check | AC13 | [x] Merged as `602eb088` (#165) on 2026-12-02, green on head `27fd3008` (Tests 46890579957, CI & Deploy 46890580141). `inventory-costing.conversion.ts`: FIFO to WAC in one transaction (item, stock rows and layers locked; totals reconciled, else COST_CONVERSION_DRIFT with per location rows; CONVERSION entry and allocations; pool; method flip; no journal; idempotent). Integration test written without a local database, CI is its first run. Phase 5b adds the `inventory_costing` registry module, permission `convert:inventory-costing`, `POST /organizations/{orgId}/inventory-costing/items/{itemId}/convert-valuation-method` (409 with drift report on refusal) and an activity log entry. Web UI is NOT done yet. |
| P5-02 | Readiness report for weighted average items with stock | AC17 | [x] Merged: the service in `602eb088` (#165), the endpoint in `a46e9ff5` (#170) on 2026-12-02, green on head `08673857` (Tests 46913087555, CI & Deploy 46913087633). `readinessReport`: lists weighted average items with stock and no matching pool, and flags legacy zero value layers (needs_review, idempotent, no value change). Done as an on demand service call, not a data migration. Endpoint `GET /organizations/{orgId}/inventory-costing/readiness` (permission `read:inventory-costing`) added in 5b. No web UI yet. |
| P6-01 | Valuation report and cost ledger endpoints | AC15 | [x] Merged as `32cadc97` (#443) on 2026-12-01, green on head `ab9cbbfa` (Tests 46652245682, CI & Deploy 46652246208). Built: `GET /inventory-costing/valuation` (item, method, warehouse, as of date), `/ledger` (entries, zero cost and backdated filters, paging), `/legacy-review`. Integration test in CI. Open: web UI is phase 7. |
| P6-02 | Reconciliation endpoint and scheduled check | AC15 | [x] Merged as `32cadc97` (#443) on 2026-12-01, green on head `ab9cbbfa` (Tests 46652245682, CI & Deploy 46652246208). Built: `GET /inventory-costing/reconciliation` runs I1 to I7 read only, I8 is a static unit test. `checkAllOrganizations()` is the scheduled check body. Cron wiring added in #443: a daily `47 3 * * *` trigger runs `checkAllOrganizations()` and logs `inventory-costing.reconciliation.ok` / `.failed` (owner approved 2026-12-02, WhatsApp 18:35 EET). It goes live with the owner's release to main and deploy. |
| P7-01 | Web: item, opening stock, adjustment forms, ledger, reports | e2e journeys | [ ] |
| P8-01 | REGISTRY, FEATURE-TRACKING, TESTING docs, post-deploy smoke | Docs updated | [ ] |

## Gate state (reconciled 2026-12-05)

Nothing below was run against production. Evidence is dev CI only.

| Gate | State | Evidence and what is missing |
|---|---|---|
| 1 to 4 | merged, not signed off | Phases 1 to 4 merged to dev (#66, #79, #80, #89, #90, #92, #128). Real-database integration tests run in CI. P1-04 (migration on production-shaped data) was never run. TEST-PLAN checklist rows are unticked. |
| 5 | merged, unsigned | Conversion and readiness are on dev: #165 as `602eb088` (2026-12-02 14:35) and #170 as `a46e9ff5` (2026-12-02 15:35), both green in CI on their heads (`27fd3008`: Tests 46890579957, CI & Deploy 46890580141; `08673857`: Tests 46913087555, CI & Deploy 46913087633). Unsigned because nothing records the owner lifting the hold this phase was merged under: W7 (legacy zero layers flagged for review only) and W8 (convert weighted average items with the drift check) are still marked open in the Decision log. The code is on dev; the gate is not signed. |
| 6 | merged, unsigned on purpose | #443 merged as `32cadc97` (2026-12-01 13:34), green on head `ab9cbbfa` (Tests 46652245682, CI & Deploy 46652246208). Met: invariants I1 to I8 implemented, integration scenarios green in CI, merged to dev. Not met: the post-deploy smoke has not been recorded (it needs the owner's release to `main` and a deploy) and there is no owner sign-off. The I5 extension, the daily `47 3 * * *` reconciliation cron and the 401-check smoke step are owner-approved (2026-12-02, WhatsApp 08:10 and 18:35 EET) and are in the merged code. Gate 6 gates manufacturing, so manufacturing stays blocked until it is signed. |
| 7, 8 | not started | Web UI and hardening docs. |

### Gate 6 criteria and how each is covered

| Invariant | Check | Test |
|---|---|---|
| I1 | pool quantity equals stock on hand per item (weighted average); FIFO layer remaining quantity equals on hand per inventory item | int: break stock, break a layer |
| I2 | pool quantity and value equal the sum of entries | int: break pool value |
| I3 | no negative value, qty_after 0 implies value_after 0, running totals match the stored snapshots, seq has no gaps and ends at the pool seq | int: break a snapshot, break seq |
| I4 | every value-in movement line (system location to real location) has a cost entry or layer. Legacy layers with no cost source are counted as skipped | int: delete a layer |
| I5 | for sales delivery and inventory adjustment movements that were not reversed: net credit of their journal on the Inventory account equals value out minus value in | covered by the clean scenarios (no journal, no engine value mismatch); a journal mismatch case needs a posted document and is not yet covered |
| I6 | a reversal entry nets quantity to zero with the entry it reverses, and value too when no entry sits between | int: break a reversal |
| I7 | Inventory account balance equals pool values plus FIFO layer remaining values | unit: pure rule, both outcomes; int: scenario shows the stock value with no journal as a difference |
| I8 | no `cost_price` or `costPrice` in costing sources | unit: static scan of the module |

Known limits, stated so nobody reads green as more than it is:
- I5 covers `sales_delivery`, `inventory_adjustment`, `purchase_receipt` and `purchase_return` movements and the `assembly_order_consume`/`assembly_order_produce` movements (which have no postings until assembly posting lands). The comparison is per source document, since one assembly posts two movements against one journal. Reversed movements drop out with their journals; a failed journal rolls the whole posting back (R39), so a mismatch always means broken data.
- I4 treats a line as value-in when it goes from a system location to a real one. Value-in produced inside one location (none today) would be missed.
- I7 compares the whole Inventory account (system key INVENTORY_ASSET). Manual journals on that account show as a difference. In-transit stock follows the engine rules.
- FIFO "as of" valuation replays received value minus allocations posted by that date (movement posted_at, conversion entry effective_at). It is derived, not stored.
- The scheduled check trigger is wired in this PR (daily 03:47, owner-approved). It starts running when the owner releases to main and deploys; until then the endpoint check stays the manual path. The post-deploy smoke recording needs a release, so the owner records it.

## Decision log
| ID | Decision (default applied) | Status | Owner response · date |
|---|---|---|---|
| W1 | One pool per item per organization | decided | owner, 2026-11-27 (WhatsApp), as the default |
| W2 | One average per item, not per batch | decided | owner, 2026-11-27 (WhatsApp), as the default |
| W3 | No negative stock for costed items in v1. Before enforcing, run a prod data check for items below zero and report counts to the owner | decided | owner, 2026-11-27 (WhatsApp), as the default |
| W4 | Posting order costing, flag backdated | open | no response yet |
| W5 | Invoice price differences to PPV | decided | owner, 2026-11-27 (WhatsApp), as the default |
| W6 | One Inventory account for the WAC work, per category accounts as a separate module | decided | owner, 2026-11-27 (WhatsApp), as the default |
| W7 | Legacy zero layers flagged for review only | open | no response yet |
| W8 | Convert weighted average items with the drift check | open | no response yet |
| W9 | Gain adjustment proposal is the pool average | open | no response yet |

Owner decisions already given (2026-11-27, WhatsApp): block stock-in with no valid cost across the whole inventory system; never fall back to the item default cost; distinguish missing from zero; enforce in the backend; implement Weighted Average Costing before manufacturing and do not use FIFO as a fallback for weighted average items; manufacturing reuses the central costing engine.

## Deviations
- D1 (phase 1): `unitCost` in the cost input is a decimal string in **minor units per base unit** (up to 10 decimals), not major units. The saved value is the integer total (SPEC R18). The web form converts from major units using the currency exponent. Reason: keeps all costing code in integer minor units and avoids a currency-exponent lookup in the engine.
- D2 (phase 1): adjustment lines get `cost_value_minor` (bigint, the source of truth) next to the display `unit_cost`. SPEC 5.2 listed only `unit_cost`. Reason: owner rule, money is bigint minor units and the unit cost is only a display value.
- D3 (phase 1): `inventory_cost_allocations.outgoing_movement_line_id` becomes nullable, with `conversion_entry_id`, so a CONVERSION allocation (SPEC R36) is tied to a conversion entry instead of a movement line. A check keeps the two shapes exclusive (ISSUE needs a line, CONVERSION needs an entry).
- D4 (phase 1): `inheritedShareMinor` uses a cumulative round-half-up target minus the value already inherited. The last part lands exactly on the source total and no part can be negative. Same result as "last takes the remainder".

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-11-27 | P0-02 | read-only SELECTs on production (6 orgs, 15 items) | 0 items below zero, 0 weighted average items, 0 zero value layers, account 5600 unused in all orgs. 3 FIFO items in one org have stock that does not match layers (156 vs 11, 14 vs 40, 40 vs 0). |
| 2026-11-27 | P1-01, P1-02 | `pnpm --filter @avuny/contracts exec vitest run` | 318 tests pass, including 12 new (300 seeded random sequences, no drift) and en/ar parity |
| 2026-11-27 | P1-03 | `pnpm --filter @avuny/db typecheck` | clean |
| 2026-11-27 | P1-04 | `drizzle-kit generate` | `0037_inventory_costing_foundation` generated after `0034_sales_credit_note` (renumbered twice, from 0032 then 0034, as dev took numbers and later renumbered its own sales migrations). Not yet run on a real database (none in this sandbox). | Renumbered a third time to 0037 on Nov 28 after the main-into-dev sync (#110) brought 0035 and 0036 (platform). The generated SQL is identical.

### Phase 3a (WAC strategy), 2026-11-28

- Owner decisions applied: one pool per item for the whole organization, one average per item, negative stock blocked, price differences to the variance account (price variance is not built in 3a, it belongs to the supplier invoice work), single inventory account kept.
- Found and fixed while wiring: a standalone stock movement `post` or `reverse` committed the header and lines when costing failed after they were written, so a failed posting could leave a movement row without balances and block the source. The posting now rolls back on any failure. Callers that pass their own transaction already had to roll back, as before.
- Open risk, not changed: sales delivery, adjustment loss and purchase return still cost value-out from FIFO layers themselves. A WAC item would be costed from the pool by the stock movement but read zero from layers by those callers. Until they take the engine value, an item should not be set to WAC in production. Production has no WAC items today.

### Phase 3b (price variance), 2026-11-28

- Supplier invoice price differences already go to Purchase Price Variance (account 5500) and never enter the pool. Nothing to change there, owner decision 4 holds.
- The `supplier_return` posting template now takes an optional `inventoryCostMinor`: the value the stock engine took out. Inventory is credited at that value, accounts payable is debited at the credit note value, and the gap goes to Purchase Price Variance (credit when the credit note is higher, debit when lower). Without the field the template behaves as before. No server code posts this event yet, so nothing changes at runtime. The purchase return caller will pass the engine value when it moves onto the engine.
- The single inventory account (1140) is kept. The template stays account agnostic.

### Phase 3c (WAC guard), 2026-11-28

- Owner approved (2026-11-28, via the main agent): block choosing weighted average until the callers that still cost from FIFO layers take the engine value.
- Item create and update now fail with ITEM_VALUATION_METHOD_NOT_READY (422, en and ar) when the method is set to weighted average. An item that already is weighted average is not affected. Remove the check in the phase that moves sales delivery, adjustment loss and purchase return onto the engine.
- Fix in 3a: the engine now reads the item method as stored (`fifo`, `weighted_average`) through `toEngineMethod`. It first compared with the wrong string.

### Phase 4 (adjustments), 2026-11-28

- Behavior change: a confirmed loss adjustment used to post a journal of 0 and consume no FIFO layers. It now consumes layers (or WAC pool) and posts the real value. A loss on stock with no cost layers fails. Confirm rolls back if the journal fails. No migration.
- The item guard ITEM_VALUATION_METHOD_NOT_READY stays: sales delivery and purchase return still do not use the engine.
- AC12 integration test `inventory-adjustment.costing.int.test.ts` (real database): loss books the engine value for FIFO and WAC items; a forced journal failure rolls back the movement, the cost entries and the balance. Written without a local database, so CI is its first run.

### Phase 5 (conversion and readiness), 2026-11-28

- Service level only in this PR. No migration, no route yet. Owner approved starting phase 5 (2026-11-28, relayed by the main agent).
- Conversion needs all stock rows to match the FIFO layers in total (R36). A drift returns the rows that differ. Nothing is converted automatically, and nothing in this PR calls the conversion.
- Open: the endpoint `POST /items/:id/convert-valuation-method` with permission `inventory_costing.convert`, the readiness endpoint, and the web UI.

### Sales delivery on the engine (#99), 2026-11-28

- Sales delivery posting now asks the stock movement to cost every line through the valuation engine (`engineCosted`), reads the value taken out per movement line, and journals `sale_cost` with their sum (R38). The delivery's own FIFO layer walk (`salesCostingAdapter.consume`) is removed. Reversal still restores layers from the recorded allocations (a no-op for WAC items, whose pool the movement reversal restores).
- For FIFO items the engine takes the same layers in the same order as the removed code, so existing items cost the same. A line the layers cannot cover still fails with SALES_DELIVERY_COST_UNAVAILABLE (as before, now also when the engine reports a cost error). No migration.
- #99 conditions from Bot-001's comment: sales delivery unit tests stay green; no failure on legacy stock beyond what failed before; no COGS change for existing items; prod sales smoke with new documents after release; Bot-001 reviews before merge.
- The ITEM_VALUATION_METHOD_NOT_READY guard stays until purchase return also uses the engine.
- Not covered: no integration test for sales delivery posting on a real database (needs the sales order setup). Unit tests only.

### Guard removal (ITEM_VALUATION_METHOD_NOT_READY), 2026-11-29

- Behavior change: the item API accepts `inventoryValuationMethod: "weighted_average"` on create, and on update for an item with no stock movements. Before, both were refused.
- An item with stock movements keeps the existing lock (ITEM_LOCKED_FIELD); it converts through the conversion endpoint (5b, #170), which checks stock against cost records first.
- Callers on the engine: purchase receipt (and its reversal), adjustment loss (phase 4), sales delivery (#164). Transfer of a WAC item is a no-op (R33). There is no purchase return document yet, so nothing is left on the old FIFO path except inventory transfer's own FIFO consume.
- The web item form has no valuation method field, so this opens WAC to API callers only until the UI adds it.
- Integration test `item.weighted-average.int.test.ts`: create WAC, switch a no-movement item, receipt then issue through the pool, method lock after movement. First run is CI.
- The error code stays in contracts (unused) so older clients do not break.

### Phase 6 (reports and reconciliation), 2026-12-01

- No migration, no schema change, no data change. Read only SQL behind `read:inventory-costing` (new registry entry `inventory_costing` with the `read` action, en and ar labels).
- Endpoints under `/inventoryCosting/organizations/{orgId}/inventory-costing/`: `reconciliation`, `valuation`, `ledger`, `legacy-review`.
- Tests: `reports.service.spec.ts` (unit, I7 rule, aggregation, permission, scheduled check, I8 static scan) and `reports.int.test.ts` (real database: clean scenarios, each invariant broken on purpose and named, valuation filters and as-of, ledger filters, scheduled check). First run is CI.
- Merge note: #170 also adds the `inventory_costing` registry entry (with `convert`), its role label and the inventory-costing locale namespace. Expect a trivial conflict in whichever merges second.

### Progress reconciliation, 2026-12-05

This file was last reconciled on 2026-12-01 and had drifted from `dev`. What was wrong and what it is now:

- **Phases 5 and 6 were reported as "in review" or "held by the owner" while all three PRs were merged.** #443 (phase 6) merged 2026-12-01 13:34 as `32cadc97`; #165 (phase 5) merged 2026-12-02 14:35 as `602eb088`; #170 (phase 5b) merged 2026-12-02 15:35 as `a46e9ff5`. Each was green in CI on its own head commit: `ab9cbbfa` (Tests 46652245682, CI & Deploy 46652246208), `27fd3008` (Tests 46890579957, CI & Deploy 46890580141) and `08673857` (Tests 46913087555, CI & Deploy 46913087633). Task counts, the status board, the gate table and Next action now say that.
- **Phases 1 to 4 are merged but still unsigned**, and that has not changed. P1-04 (the migration exercised on production-shaped data) has still never been run, and the TEST-PLAN checklist rows are still unticked.
- **No gate is signed off.** Nine gates, zero sign-offs. The phase statuses above mean merged code, not approved gates, and the board now says so under the table.
- **Remaining work in phases 4 to 6**, so it is not lost in the merged stamps:
  - P1-04: run the migration on production-shaped data.
  - P2-03: the "still to do" list stands (require cost on all value-in lines, sale return and reversal inheriting cost, missing inventory row error).
  - P3-02: the sales return caller still does not use the strategy (AC9 open).
  - Phase 7 (web UI) and phase 8 (hardening docs, REGISTRY, post-deploy smoke) are not started.
  - Decisions W4, W7, W8 and W9 are open. Phase 5 merged with W7 and W8 still open, which is why gate 5 is not signed.
- **Gate 6 stays unsigned**: no post-deploy smoke recorded and no owner sign-off. Manufacturing waits behind it, as stated in the header of this file.
- **The #99 follow-up is linked**: the round-half-up documentation and test follow-up requested on PR #164 is open as **#795** (sales-delivery SPEC 10.6.1, the 27/117 replay record, and a unit test pinning the rule). It changes no engine algorithm.

Source for the reconciliation: the owner execution order #788 (relayed by Main, 2026-12-05), and the merge and CI facts above read from the GitHub API on 2026-12-05, not from memory.
