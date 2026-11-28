# PROGRESS: Sales returns

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v1.0 · 2026-11-28 |
| Last updated | 2026-11-28 |
| Current phase | Phase 0 |
| Tasks done | 0 / 7 phases |

Resume protocol: 1) read AGENTS.md files, README, SPEC sections 1 to 4 and 9, then your phase in IMPLEMENTATION-PLAN.md. 2) read this file. 3) continue at Next action. Tick a task only when its "done when" is true and evidence is in the Verification log. Never silently edit SPEC; log deviations.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked

## Next action
> **P0-01**: settle the implementation checks in SPEC 9.4 and record them in the decision log.

## Status board
| Phase | Title | Gate | Status |
|---|---|---|---|
| 0 | Decisions and source discovery | decisions logged | [ ] |
| 1 | Contracts, database, registry, draft CRUD | AC1, 2, 14, 17, 18 | [ ] |
| 2 | Post and reverse (goods, cost, COGS) | AC3 to 10, 15, 20, 21 (needs #99) | [ ] |
| 3 | Credit note linkage and invoice interplay | AC11, 12, 13, 16 | [ ] |
| 4 | Web | AC19 | [ ] |
| 5 | Reports and hardening | AC21 to 23 | [ ] |
| 6 | Returns without a delivery (only if wanted) | Q3 | [-] |

## Tasks
| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Resolve delivery issue entries or layers per delivery line | file and function recorded | [ ] |
| P0-02 | Engine takes explicit inherited value for WAC (9.4 check 3) | answer recorded or costing change requested | [ ] |
| P0-03 | Two `sale_return_inventory` entries with different source ids (check 5) | confirmed | [ ] |
| P0-04 | Stock movement `sale_return` input and result (check 6) | confirmed | [ ] |
| P0-05 | Where invoiceable quantity is computed (R32) | recorded | [ ] |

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

## Deviations
None.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-11-28 | Spec written | docs only, nothing executed | CI is the authority |
