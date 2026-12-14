# PROGRESS: Sales returns

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v1.0 · 2026-11-28 |
| Last updated | 2026-12-07 |
| Current phase | Phase 1 merged (#802, `bfa20ab7`, migration `0093_sales_return`). Phase 2 is written: pieces 1 and 2 are in `dev` (#840 `18fa16bb`, #841 `2661a860`, merged on a Q8 approval whose source is unverified and under the owner's review), and pieces 3 and 4 (#848 `e60505be`, #859 `65a4cc45`) are merged too |
| Tasks done | 1 / 7 phases |

Resume protocol: 1) read AGENTS.md files, README, SPEC sections 1 to 4 and 9, then your phase in IMPLEMENTATION-PLAN.md. 2) read this file. 3) continue at Next action. Tick a task only when its "done when" is true and evidence is in the Verification log. Never silently edit SPEC; log deviations.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked

## Next action

> **Phase 2 is written; what is left is review and a decision that is not mine.** The posting and reversal path, the
> allocation link and the tests for every phase 2 row are done. #840 (`18fa16bb`) and #841 (`2661a860`) are in `dev`;
> they were merged on 2026-12-06 by the fleet account on a Q8 approval whose source is unverified and under the
> owner's review, so whether their migrations stay
> in `dev` is the owner's decision and not something this branch acts on. #848 (`e60505be`, piece 3) and #859
> (`65a4cc45`, its tests, test-only) are merged as well.
>
> What is *not* done and must not be started without the owner: anything past phase 2, any promotion, and gate 6.
> The one gap left inside phase 2 is a burst of more than two concurrent posts, deliberately not written.

## Status board
| Phase | Title | Gate | Status |
|---|---|---|---|
| 0 | Decisions and source discovery | decisions logged | [~] |
| 1 | Contracts, database, registry, draft CRUD | AC1, 2, 14, 17, 18 | [~] Merged in #802 (`bfa20ab7`). No posting, no UI. P1-08 (the Postgres integration test) merged in #819 (`70c0d92a`) |
| 2 | Post and reverse (goods, cost, COGS) | AC3 to 10, 15, 20, 21 (needs #99) | [~] Merged in `dev` (#840, #841, #848, #859). Q8 answered: option 1; the approval's source is unverified and under the owner's review. The #99 costing confirmation is Bot-001's to give and is not recorded in this file |
| 3 | Credit note linkage and invoice interplay | AC11, 12, 13, 16 | [ ] |
| 4 | Web | AC19 | [ ] |
| 5 | Reports and hardening | AC21 to 23 | [ ] |
| 6 | Returns without a delivery (only if wanted) | Q3 | [-] |

## Tasks
| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Resolve delivery issue entries or layers per delivery line | file and function recorded | [~] The link does not exist today. The delivery line keeps its cost but not its movement line, so entries and layers cannot be resolved per line. Needs Q8, answered 2026-12-06: option 1. |
| P0-02 | Engine takes explicit inherited value for WAC (9.4 check 3) | answer recorded or costing change requested | [x] Merged in #805 as `1286b977` (head `ac4732fd`, CI & Deploy 47546585114 and Tests 47546585047 both success). The engine honours a stated inherited value and uses the strategy's own sum only as the cap (`assertInheritedFits`); the proportional `inheritedValueFor` stays the default when no value is passed. Review added two things worth keeping: an `INHERITED` cost must name a source (a cost entry, capped, or a movement, whose value the engine now reads itself with `movementInheritedValue` rather than trusting the caller), and the cap covers `additionalValueMinor` because that is part of what gets written. |
| P0-03 | Two `sale_return_inventory` entries with different source ids (check 5) | confirmed | [x] Confirmed: `ux_journal_entry_org_source` is unique on (org, source type, source id) for non-reversal entries, so two entries of one type with different source ids coexist. `postBusinessEvent` takes an explicit `sourceId`. |
| P0-04 | Stock movement `sale_return` input and result (check 6) | confirmed | [x] Confirmed: `sale_return` is a movement type; a value-in line carries `cost` and is costed with its layer in the same transaction; the result returns the lines with ids and `costedOutByLineId` for value-out, and the layer created by one movement line is reachable with `costing.getLayersBySourceLine(orgId, movementLineId)`. |
| P0-05 | Where invoiceable quantity is computed (R32) | recorded | [x] Recorded: `uninvoicedBaseQty` in `sales-invoice.service.ts` (delivered minus invoiced, floored at zero), fed by `invoicedBaseQty` from `sales-invoice.repository.ts`. R32 subtracts posted returned quantity in that function. |
| P1-01 | Contracts: constants, error codes, schemas, en and ar locales, rules | unit tests green | [x] `packages/contracts/src/sales-return`. `returnableBaseQty` and `fitsReturnable` are pure and tested (6 cases); the locale parity test covers all 24 error codes in en and ar. |
| P1-02 | Drizzle schema and migration | applies clean in CI | [x] `packages/db/src/schema/sales/sales-return.ts` (both tables), `sales_credit_notes.sales_return_id` with its composite FK and index, migration `0093_sales_return` and journal entry 93. Enum types, check constraints and composite FKs follow `sales-credit-note.ts`. |
| P1-03 | Registry module, permissions, sidebar and role labels | catalog, permission, sidebar and mode tests green | [x] `sales_return` in `packages/contracts/src/modules/registry.ts` with CRUD plus `post` and `reverse`, sidebar under Sales at `/sales-returns`, an app mode destination with `ready.web` false until phase 4, and labels in the role locales (en and ar). |
| P1-04 | Repository, service, routes and OpenAPI | routes generated, spec generated | [x] `apps/server/src/api/modules/sales-return`: create, list, get, update, delete and `getReturnableDeliveryLines`. Routes registered in `routes.ts`, OpenAPI regenerated, web client regenerated (both generated files are gitignored). |
| P1-05 | `SR-` numbering | unique per organization, retried on conflict | [x] `max(substring(number from 4)) + 1` inside the insert loop, five attempts, unique index `ux_sales_return_org_number`, `SALES_RETURN_NUMBER_TAKEN` when all five collide. Same shape as `CN-`. |
| P1-06 | Activity events | one per mutation | [x] `sales_return.created`, `.updated`, `.deleted` recorded through the activity log port. `.posted` and `.reversed` belong to phase 2. |
| P1-07 | Unit tests | green locally | [x] Unit: 24 service cases (`sales-return.service.spec.ts`) and 6 contract cases, plus the locale parity test. |
| P1-08 | Postgres integration test (AC1, AC2, AC14, AC17, AC18) | runs in CI | [~] `sales-return.routes.int.test.ts` in PR #819: AC1, the create-time halves of AC2 and AC14, the permission matrix and tenant isolation half of AC17, and the contract validation, through the real app and a real database. Merged in #819 as `70c0d92a`: Tests run 47564464990 (API integration job 145812964861, 16 of 16 passed in 121s) and CI & Deploy 47564464964 green on head `763efdee`. AC18 and the post-time caps move to the phase 2 rows, where the post route lives. Written without a local run - this box has no Postgres or Docker, so CI was the first execution. |
| P1-11 | The 10 red integration cases were the test's premise, not a service defect | batch required exactly when the delivery issued one | [x] The first CI run of P1-08 failed 10 of 15 creates with `SALES_RETURN_BATCH_NOT_ON_DELIVERY`. The diagnosis that went into `3162baf7` - that the requirement came from the positional walk and refused an untracked item - was wrong: the item rules make `isBatchTracked` follow `isInventoryTracked` (`effectiveTracking`, item.rules.ts), so a stocked item is always batch tracked and R6 always requires the batch. The tests were seeding an "untracked" tenant that does not exist and posting returns with no batch. Fixed in the tests: `arrange()` records the batch its delivery line was issued from and `lineInput` fills it, with the batch rule itself tested by stripping it. The service change in `3162baf7` is reverted, so #819 stays test-only. Two observations left for Bot-001, not acted on: the walk in `attributeIssuedBatches` can drift onto another item's movement line in a multi-item delivery, and the returnable view mixes `"4.000000"` (stored) with `"4"` (computed) for the same line. He filed them as #824 and #825. Merged in #819 as `70c0d92a`. |
| P1-10 | AC17 cost visibility (SPEC R38) | cost fields absent without `read:inventory-costing` | [x] `totalCost` and `costAmount` are optional in the contract and left out of the DTO, not zeroed, for a caller without `read:inventory-costing`. The service asks once per request (`SALES_RETURN_PERMISSIONS.COST_READ`) and the mapper takes the answer as an argument. Found while scoping P1-08: phase 1 shipped without it, so a member with `read:sales-return` and no costing key saw the inherited costs. Merged in #817 as `6fc0a821`. The HTTP proof lands with P1-08. |
| P2-01 | Outbound allocation: a movement line names the document line it moved stock for | one movement line per batch slice, each naming the delivery line | [~] `stock_movement_lines.source_line_id`, nullable, indexed, no FK because the source is polymorphic; migration `0096`. The delivery posting passes the delivery line id on every slice line. PR #840. |
| P2-02 | A return line names the allocation it gives back | the line names a movement line; the batch comes from it; per-slice cap; legacy refuses | [~] `sales_return_lines.stock_movement_line_id` with a same-org FK, migration `0097`; the line input and DTO carry it; the returnable view gains per-allocation rows. Create and update read allocations instead of the positional walk, the per-slice cap is checked beside the delivery-line cap, and a delivery with no allocation refuses with `SALES_RETURN_ALLOCATION_UNAVAILABLE` rather than guessing. PR #841. |
| P2-03 | Post and reverse: the return's movement, its layers and entries, and the delivery guard | post and reverse proven against Postgres | [~] `post` re-checks both caps under the delivery lock, writes one `sale_return` movement with one line per restock line naming it, one cost layer per allocation at the value it took with `origin_cost_layer_id`, and the `sale_return_inventory` entries for restock and write-off on their own source ids. `reverse` reverses the movement, consumes the layers it created whole, reverses both entries, and refuses on a live credit note (R27) or later use of the stock (R28); the delivery module refuses to reverse a delivery with a posted return (R30). `post` and `reverse` also lock the return header (`FOR UPDATE`) before reading its status, so two posts of one return cannot both read DRAFT: the second waits and then answers 409 `SALES_RETURN_ALREADY_POSTED` instead of posting a second movement with its own layers and entry. Integration tests for AC3 to AC10, AC15, AC20 and AC21 are green in CI on head `efbe021` (Tests 47631200834, CI & Deploy 47631200815; the earlier head `448a1616` was green on 47593026920 and 47593026975). PR #848. |
| P2-04 | Phase 2 test rows: AC15, AC8/AC18, AC6/AC7, AC21, batch on-hand, three posts at one cost and two at another, legacy delivery refusal | green in CI on `dev` | [x] #859 merged as `65a4cc45` (head `0a9672ac`, Tests 47656178903: unit, API integration, platform API integration and the web e2e jobs success; CI & Deploy 47656178988). Test-only, one file. Not covered on purpose: a burst of more than two concurrent posts. |
| P1-09 | List pagination (Bot-001's review of #802) | page cap and no N+1 | [x] `GET /organizations/{orgId}/sales-returns` took every return with all of its lines and ran one detail query per head. It now takes `page` and `pageSize` (`SalesReturnListQuerySchema`, default 50, cap 200, the same offset shape the item, sales-order and employee lists use), answers `{ items, page, pageSize, total }`, and reads the lines for the whole page in one `inArray` query. The total comes from the same filter as the page. Merged in #804 as `6917c3f7` |

## Decision log
| ID | Decision (default applied) | Status | Owner response |
|---|---|---|---|
| Q1 | Credit note is created as DRAFT only | default | |
| Q2 | No restocking fee or exchange | default | |
| Q3 | No returns without a delivery | default | |
| Q4 | Any stockable location can receive | default | |
| Q5 | No refund document | default | |
| Q6 | No return window | default | |
| Q7 | No serial numbers | default | |
| Q8 | Return line to delivery cost link: nullable `source_line_id` on `stock_movement_lines` (option 1, recommended) or a movement line id on the delivery line (option 2) | approved, option 1 | the approval's source is unverified and under the owner's review |

## Deviations
| Date | Deviation | Why |
|---|---|---|
| 2026-12-06 | SPEC R15, 9.4 check 3, AC4 and AC5 describe WAC return valuation. Phase 2 supports FIFO only: a return against a WAC-costed delivery refuses with `SALES_RETURN_ALLOCATION_UNAVAILABLE`. | WAC return valuation is not approved. No FIFO-like layers are invented for WAC. WAC support would need a separate decision proposal. |

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-11-28 | Spec written | docs only, nothing executed | CI is the authority |
| 2026-12-05 | Phase 1 contracts | `vitest run src/sales-return src/modules src/role src/sidebar src/entitlement src/navigation` in `packages/contracts` | 14 files, 105 tests pass |
| 2026-12-05 | Phase 1 modes and sidebar | `vitest run src/modes src/navigation src/sidebar src/modules` in `packages/contracts`, `vitest run src/api/modules/module-deps.test.ts src/api/modules/sidebar` in `apps/server` | 45 and 27 tests pass |
| 2026-12-05 | Phase 1 service | `vitest run src/api/modules/sales-return/sales-return.service.spec.ts` in `apps/server` | 21 tests pass |
| 2026-12-05 | P1-10 cost visibility | `pnpm --filter @avuny/books-server exec vitest run --project unit sales-return` | 24 tests pass, including the two new cost-visibility cases (shown with the key, absent without it). `pnpm --filter @avuny/contracts build` clean; server typecheck is CI's (this box runs out of memory) |
| 2026-12-05 | Phase 1 build | `tsc -p tsconfig.build.json` in `packages/contracts` and `packages/db` | both clean; server and web typecheck in CI (this box runs out of memory) |
| 2026-12-05 | Phase 1 merged | PR #802 head `69fd8349`, merged as `bfa20ab7` by Bot-001 at 14:43 UTC | CI & Deploy run 47529574614 success, Tests run 47529574638 success. The two failures on the earlier head `bde683b7` (run 47525815500 typecheck, run 47525815507 unit) were the sidebar permission map and the app-mode destination, both fixed on `87ada55e`; the module-gate failure Bot-001 found on `87ada55e` was fixed on `69fd8349` |
| 2026-12-05 | Phase 1 schema in `dev` | `packages/db/drizzle/0093_sales_return.sql` and journal entry 93 on `dev` | merged with #802. Corrected 2026-12-05: dev's 0094 is `0094_org_business_applications` (#812) and #754 now takes `0095_hr_expenses`; the journal test (`packages/contracts/src/migration-journal.test.ts`) requires sequential `idx`, so 0093 could not be skipped |

## Phase 2 plan and gates, 2026-12-05

Phase 2 is held at its start line by the owner's checkpoint (#788 comment 7439900232): no posting or reversal work until Bot-001 explicitly confirms the #99 costing dependency resolved and reviewed. The merged #795 rounding documentation is not that confirmation, and it is not a production release approval either.

**Gate 1, #99, owned by Bot-001 and Bot-002.** #99 is still open. Its last required follow-up (state the round-half-up rule and record the 27-of-117 replay difference) merged as #795 (`2a266370`). What is still open on #99 and outside this module: the November 30 release-gate findings (27 of 117 read-only replay probes differ by +1 minor unit against the old truncating adapter, existing stock/layer mismatches un-repaired) and the post-release production sales smoke. Neither is a returns task, and neither is a phase 2 prerequisite in code terms; the owner's instruction makes Bot-001's explicit confirmation the gate.

**Gate 2, Q8, a decision for Bot-001.** A delivery line cannot reach the cost entries or layers it was issued from: `sales_delivery_lines` keeps `cost_amount` but no movement line, and `stock_movement_lines` has no source-line column. The two options are in the Q8 comment on #162 (asked 12:59 UTC, still unanswered): a nullable `source_line_id` on `stock_movement_lines` (recommended) or a movement line id on `sales_delivery_lines`. This gates the per batch cap and the inherited cost per line. The journal and value side does not need it.

**Buildable the moment both clear, in this order:**

1. `returnedCostMinor` (R13) is already written and tested: PR #806, contracts only.
2. Post service: locks in R18 order, quantity re-check (R4, R6), the R13 value per line, journals R21 to R24 with `write_off_source_id` (P0-03), header and line stamps (R20), activity events, `post` and `reverse` routes.
3. Stock side: the `sale_return` movement for RESTOCK lines and the engine receive with the stated value (P0-02, merged in #805 as `1286b977`), which needs Q8 to name the source entry or layers. **Carried here from Bot-001's #805 review, so it is not lost:** the FIFO path caps a cost-entry-sourced inherited value but not a layer-sourced one (`sourceLayerIds` has no caller today); that cap belongs to this phase's stock-side PR, not to #805.
4. Reverse (R26 to R29), the delivery-reverse guard (R30), and the Postgres integration tests in CI (P1-08 covers AC1, AC2, AC14, AC17, AC18; phase 2 adds AC3 to AC10, AC15, AC20, AC21).

## Phase 0 findings, 2026-12-05

Read from the code on `dev` at `41646652`, not from the SPEC's assumptions. Two of the six SPEC 9.4 checks do not hold as written; settling that before any code is the point of phase 0.

### P0-01 and 9.4 check 1: a delivery line cannot reach its cost entries or layers today

- `sales_delivery_lines` stores `cost_amount` per line, set by posting, and the header stores `stock_movement_id`. There is no movement line id on the delivery line.
- `stock_movement_lines` has no source-line column at all: movement, `line_no`, item, batch, from/to location, quantity.
- The delivery service does map movement lines to delivery lines, but only in memory and only by position: it walks `movement_inputs` in order against the posted lines sorted by `line_no`, consuming FEFO splits as it goes, sums `costedOutByLineId` per delivery line, and throws the mapping away.

So the per-line **cost** is available and the per-line **entry and layer ids** are not, and no read function can recover them afterwards because the FEFO split is not stored.

Two options, both small:

1. **A nullable `source_line_id` on `stock_movement_lines`** (shared ledger, one migration), set by the delivery posting from the delivery line id. Then the costing module gets the read function the SPEC asks for, and purchase return gets the same benefit. Old movements keep null and are unaffected.
2. **A movement line id on `sales_delivery_lines`** (the delivery module's own table). Smaller blast radius, but it is the "new column in delivery" the SPEC rules out, and it helps only sales delivery.

Recommendation: option 1, for the same reason the purchase return already keeps `receipt_movement_line_id` on its line: a document needs to find what its own posting did. Consequence either way: deliveries posted before the change have no link, so a return against one cannot resolve its layers and must fail rather than guess. On `dev` that is fine; in production it would mean returns work only against deliveries posted after the change.

### P0-02 and 9.4 check 3: the engine does not take an explicit inherited value

`valuation-engine.ts` takes `cost.source === "INHERITED"` with a `sourceEntryId` and computes the value itself (`inheritedValueFor`). The SPEC requires the return to pass the R13 value explicitly while still setting `source_entry_id`, so the engine's own cumulative sum stays only as the invariant `sum(inherited) <= source value`. That is an additive input on the engine (contracts, engine, tests), it changes no existing caller, and it is this module's to make. Scheduled before phase 2.

### P0-03, P0-04, P0-05

Settled as recorded in the task table: two `sale_return_inventory` entries with different source ids are allowed by `ux_journal_entry_org_source`; a `sale_return` value-in line takes a `cost` and gets its layer in the same transaction, with `getLayersBySourceLine` to read it back; and R32's invoiceable quantity belongs in `uninvoicedBaseQty`.

### Decision needed before phase 1 code

**Q8: how a return line reaches the cost its delivery line left with** — option 1 (`source_line_id` on `stock_movement_lines`, recommended) or option 2 (a movement line id on the delivery line). Phase 1's own schema does not depend on the answer, but phase 2's inherited cost does, and a schema choice made now is cheaper than one made in phase 2.

No code was written for phase 0. No production access, no data change.

## Phase 1 notes, 2026-12-05

Phase 1 is contracts, schema, registry and draft CRUD. No posting, no stock, no journals, no UI. What is written:

- `packages/contracts/src/sales-return`: statuses, conditions, reason codes, the `SR-` number format, error codes with en and ar messages, request and response schemas, and two pure rules (`returnableBaseQty`, `fitsReturnable`).
- `packages/db/src/schema/sales/sales-return.ts` and migration `0093_sales_return`: `sales_returns`, `sales_return_lines`, and `sales_credit_notes.sales_return_id` with its composite FK and index. `write_off_source_id` is generated at create because the journal source is unique per `(source type, source id)` (R24).
- `apps/server/src/api/modules/sales-return`: create, list, get, update, delete and `getReturnableDeliveryLines`, with the R1 to R11 checks at create and update, and the activity events.
- Registry module `sales_return` with CRUD plus `post` and `reverse`, sidebar entry, role labels in both languages, and an app mode destination (`ready.web` false until phase 4 builds the screens, so the mode is placed but not offered).

Deliberately not in this phase, and why:

- **`post` and `reverse` routes.** Phase 2. The registry actions exist so the permission keys are stable, but no endpoint answers them yet.
- **`creditStatus` on the return (R37).** It needs the invoice lines that bill the returned delivery lines, which is phase 3 work. Returning a placeholder now would put a wrong value in front of the UI.
- **Batches per delivery line are reconstructed, not read.** The delivery posting maps movement lines to delivery lines by position and keeps no link (P0-01). `getReturnableDeliveryLines` re-walks the same order, so it reports the batches a line was issued from; the per batch returnable cap still needs the stored link (Q8) and is a phase 2 check.
- **No document quota row.** It is a plan-limit layer the web phase needs; adding a quota type now would change plan limits for a module with no screens.
- **The Postgres integration test (P1-08).** The unit tests cover the rules, the batch walk and the numbering; the database-level criteria (AC1, AC2, AC14, AC17, AC18) need a real database.
- **No web client commit.** The generated OpenAPI document and the generated web client are gitignored in this repo; phase 4 regenerates them.

## Phase 2 notes, 2026-12-06

Phase 2 preserves the outbound allocation a return gives back (Q8 option 1). Four PRs: the design (#839), the schema and allocation (#840, #841), the posting and reversal (#848), and the tests for the rows that were still open (#859, test-only, stacked on #848).

**Merge status, and the one thing to be careful about.** #840 and #841 were merged into `dev` on 2026-12-06 by the fleet account, on a Q8 approval whose source is unverified and under the owner's review; whether those migrations stay in `dev` is the owner's decision and nobody else's. Nothing here renumbers, regenerates or reverts them, and nothing in this file should be read as saying they were authorized. This branch is piece 3 only, rebased onto `dev` at `97ab32ca`, and it carries no migration files at all.

What is written:

- `stock_movement_lines.source_line_id` (nullable, indexed, no FK because the source is polymorphic), set by the delivery posting from the delivery line that caused each slice. One delivery line split across batches therefore becomes several movement lines that all name it.
- `sales_return_lines.stock_movement_line_id` (nullable, same-org composite FK), naming the outbound allocation a return line gives back, with the batch taken from that allocation rather than the caller.
- `allocationPortions` in contracts: splits a returned quantity across the allocations of the movement line it names, end to end on that line's quantity axis, cumulative round half up per allocation, remainder on the last portion. It returns null instead of guessing when the quantity runs past the line or the allocations do not cover it.
- `post`: the caps re-checked under the delivery lock (delivery line and allocation), one `sale_return` movement with one line per restock line naming it, one cost layer per allocation at the value it took with `origin_cost_layer_id`, and the `sale_return_inventory` entries for restock and write-off on their own journal sources (R21, R23, R24).
- `reverse`: the return's movement reversed, the layers it created consumed whole against the reversing line, both entries reversed, and refusals for R27 (live credit note) and R28 (later movement used the stock). The delivery module refuses to reverse a delivery that has a posted return (R30).
- Integration tests for the posting and reversal path (AC3 to AC10, AC15, AC20, AC21). They cannot run in this environment, so CI was their first execution: Tests 47593026920 green on all seven jobs (Unit, API integration, Platform API integration and the four Web e2e shards) and CI & Deploy 47593026975 green on head `448a1616`. The header lock and the two concurrency tests landed after that on `efbe021`: Tests 47631200834 green on all seven jobs (the two new tests run in the API integration job) and CI & Deploy 47631200815 green. The branch was afterwards rebased onto current `dev` at Bot-001's request, with no change to any file's content; the run ids above are from the pre-rebase heads. The piece 1 and 2 branches are green on their own heads too: #840 `40aeda78` (Tests 47582968712, CI 47582968683) and #841 `695ae190` (Tests 47592864994, CI 47592864995).

What those tests prove, and what they do not: a restock posts at the inherited cost with a layer per allocation pointing at the layer it came from; a write-off posts its own entry and moves no stock; a return past the slice is refused 409 and a reversal empties the layers it created and makes the slice returnable again; the delivery allocation test shows one movement line per batch slice, each naming the delivery line; and, for AC20's concurrent half, two posts of one return at the same moment give one 200 and one 409 `SALES_RETURN_ALREADY_POSTED` with a single movement and a single layer, while two drafts that together pass a three-unit slice give one 200 and one 409 `SALES_RETURN_EXCEEDS_ALLOCATION` with two of the three units returned and one left returnable. Not yet proven by any phase 2 test: AC8 (fault injection and post idempotency), AC15 (zero-cost line), AC21 (costing invariants), the journal line detail of AC6 and AC7 (unit only), and on-hand per batch before and after a return. PHASE-2-DESIGN.md section 6 maps each owner condition to its proof and its gap.

Deliberately not in this phase:

- **A return for a weighted-average item.** A WAC delivery writes no per-layer allocations, so a return line has nothing to name and the create call refuses with `SALES_RETURN_ALLOCATION_UNAVAILABLE`. That is an open owner decision, not an implementation gap to paper over.
- **Any migration number.** This branch adds none, and nothing is renumbered or regenerated. The two that reached `dev` through #840 and #841 are under review, as above.
