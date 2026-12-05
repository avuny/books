# PROGRESS: Sales returns

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v1.0 · 2026-11-28 |
| Last updated | 2026-12-05 |
| Current phase | Phase 0 done except one open decision (P0-01, the delivery-line to movement-line link). Phase 1 is startable behind it |
| Tasks done | 0 / 7 phases · phase 0: 3 of 5 checks settled, 2 need a decision or a change |

Resume protocol: 1) read AGENTS.md files, README, SPEC sections 1 to 4 and 9, then your phase in IMPLEMENTATION-PLAN.md. 2) read this file. 3) continue at Next action. Tick a task only when its "done when" is true and evidence is in the Verification log. Never silently edit SPEC; log deviations.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked

## Next action
> **Decide P0-01** (the delivery-line to movement-line link, question Q4 below), then start phase 1 (contracts, schema and migration, registry, draft CRUD). P0-02 needs a small additive engine change, which is in this module's scope and can land before phase 2.

## Status board
| Phase | Title | Gate | Status |
|---|---|---|---|
| 0 | Decisions and source discovery | decisions logged | [~] |
| 1 | Contracts, database, registry, draft CRUD | AC1, 2, 14, 17, 18 | [ ] |
| 2 | Post and reverse (goods, cost, COGS) | AC3 to 10, 15, 20, 21 (needs #99) | [ ] |
| 3 | Credit note linkage and invoice interplay | AC11, 12, 13, 16 | [ ] |
| 4 | Web | AC19 | [ ] |
| 5 | Reports and hardening | AC21 to 23 | [ ] |
| 6 | Returns without a delivery (only if wanted) | Q3 | [-] |

## Tasks
| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Resolve delivery issue entries or layers per delivery line | file and function recorded | [!] The link does not exist today. The delivery line keeps its cost but not its movement line, so entries and layers cannot be resolved per line. Needs Q4. |
| P0-02 | Engine takes explicit inherited value for WAC (9.4 check 3) | answer recorded or costing change requested | [x] Answered: the engine does **not** take an explicit value today (`valuation-engine.ts` computes it from `sourceEntryId`). The additive change is needed and is in this module's scope; it lands before phase 2, not in phase 1. |
| P0-03 | Two `sale_return_inventory` entries with different source ids (check 5) | confirmed | [x] Confirmed: `ux_journal_entry_org_source` is unique on (org, source type, source id) for non-reversal entries, so two entries of one type with different source ids coexist. `postBusinessEvent` takes an explicit `sourceId`. |
| P0-04 | Stock movement `sale_return` input and result (check 6) | confirmed | [x] Confirmed: `sale_return` is a movement type; a value-in line carries `cost` and is costed with its layer in the same transaction; the result returns the lines with ids and `costedOutByLineId` for value-out, and the layer created by one movement line is reachable with `costing.getLayersBySourceLine(orgId, movementLineId)`. |
| P0-05 | Where invoiceable quantity is computed (R32) | recorded | [x] Recorded: `uninvoicedBaseQty` in `sales-invoice.service.ts` (delivered minus invoiced, floored at zero), fed by `invoicedBaseQty` from `sales-invoice.repository.ts`. R32 subtracts posted returned quantity in that function. |

## Decision log
| ID | Decision (default applied) | Status | Owner response |
|---|---|---|---|
| Q1 | Credit note is created as DRAFT only | default | |
| Q2 | No restocking fee or exchange | default | |
| Q4 | Return line to delivery cost link: nullable `source_line_id` on `stock_movement_lines` (option 1, recommended) or a movement line id on the delivery line (option 2) | open | asked on #162, 2026-12-05 |
| Q3 | No returns without a delivery | default | |
| Q4 | Any stockable location can receive | default | |
| Q5 | No refund document | default | |
| Q6 | No return window | default | |
| Q7 | No serial numbers | default | |

## Deviations
None.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-11-28 | Spec written | docs only, nothing executed | CI is the authority |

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

**Q4: how a return line reaches the cost its delivery line left with** — option 1 (`source_line_id` on `stock_movement_lines`, recommended) or option 2 (a movement line id on the delivery line). Phase 1's own schema does not depend on the answer, but phase 2's inherited cost does, and a schema choice made now is cheaper than one made in phase 2.

No code was written for phase 0. No production access, no data change.
