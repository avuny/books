# PROGRESS: Assembly Order

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v1.0 · 2026-11-27 |
| Last updated | 2026-12-01 |
| Current phase | Phase 4 (drafts) |
| Tasks done | 0 / 16 |
| Gates passed | 0 / 6 |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 3 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Blocked by
Inventory costing (weighted average and cost integrity): [`../inventory-costing/PROGRESS.md`](../inventory-costing/PROGRESS.md). Assembly implementation starts after its gate 6. Documentation and decisions can continue.

## Next action
> **P4-01**: contracts, registry entry, locales, schema and migration 0063 for the order, its lines and consumptions. Q5, Q6, Q8, Q10 and Q12 are answered by the owner (2026-12-01); Q7, Q11, Q13, Q14 stay bot-proposed defaults. Then P4-02 (repository, numbering, create, update, delete, cancel) and P4-03 (BOM scaling and preview). Posting (phase 5) still waits for inventory-costing gate 6.

## Status board
| Phase (README section 8) | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 0 | Decisions and repository checks | 2 | gate 0 | [ ] |
| 1 | Accounting and costing groundwork | 3 | gate 1 | [ ] |
| 4 | Drafts | 3 | gate 4 | [ ] |
| 5 | Post | 3 | gate 5 | [ ] |
| 6 | Reverse | 1 | gate 6 | [ ] |
| 7 | Web UI | 2 | gate 7 | [ ] |
| 8 | Reports and hardening | 2 | gate 8 | [ ] |

Phases 2 and 3 belong to the cost type and bill of materials modules. Phase 4 starts after both.

## Tasks
| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Close open decisions with the owner | Decision log filled | [ ] |
| P0-02 | Run SPEC section 13.2 checks and record results | Each check has a result in the verification log | [ ] |
| P1-01 | Mapping key `ASSEMBLY_COST_ABSORBED`, account 5600 as contra expense, template `assembly_cost`, source type, per account journal builder | Unit test for the template and the netting; chart test | [ ] |
| P1-02 | Backfill for existing organizations (code collision rule) | Test with a taken code 5600 | [ ] |
| P1-03 | Use the central costing engine API (consume lines return cost, produce with inherited cost). No own costing code. | Unit and integration tests after inventory-costing gate 6 | [ ] |
| P4-01 | Contracts, registry entry, locales, schema, migration | Section 5 and 6 reviewed against code | [ ] |
| P4-02 | Repository, number generation, create, update, delete, cancel | AC1, AC3 | [ ] |
| P4-03 | BOM scaling and preview | AC2 | [ ] |
| P5-01 | Component batch pick and availability check | AC5, AC10 | [ ] |
| P5-02 | Post: movements, layers, output batch, order update | AC4, AC6, AC7, AC9 | [ ] |
| P5-03 | Journal for additional cost | AC8 | [ ] |
| P6-01 | Reverse | AC11, AC12 | [ ] |
| P7-01 | List, form, detail, actions | AC16 | [ ] |
| P7-02 | Item details panels, trace view, stock movement labels check | AC17 | [ ] |
| P8-01 | Reconciliation tests and job, reports | AC15 | [ ] |
| P8-02 | REGISTRY, FEATURE-TRACKING, TESTING-PLAN updates, post-deploy sidebar seed and smoke | Docs updated | [ ] |

## Decision log
Same ids as README section 5. Defaults apply until the owner answers.
| ID | Decision (default applied) | Status | Owner response · date |
|---|---|---|---|
| Q1 | Both in phases: single-step v1 with extension hooks (SPEC R35), staged WIP later | open (default in use) | no response yet |
| Q2 | DECIDED: block when cost cannot be determined, cost integrity enforced centrally for all stock-in | decided | owner, 2026-11-27 (WhatsApp) |
| Q3 | DECIDED: implement weighted average first, no FIFO fallback, assembly reuses the central engine | decided | owner, 2026-11-27 (WhatsApp) |
| Q4 | DECIDED: Manufacturing Cost Absorbed 5600, contra expense, variance tracking and period end treatment | decided | owner, 2026-11-27 (WhatsApp) |
| Q5 | DECIDED: one warehouse per order, stock moves by transfer first | decided | owner, 2026-12-01 (WhatsApp wamid.HBgMMjAxMDI3MTAyNjgzFQIAEhggQUNGNjVEMzQ0NERFMzMwN0VBQTc3MDE4RjNEQjA1QkYA via main) |
| Q6 | DECIDED: output expiry from shelf life, capped by the earliest component expiry, user may shorten | decided | owner, 2026-12-01 (WhatsApp wamid.HBgMMjAxMDI3MTAyNjgzFQIAEhggQUNGNjVEMzQ0NERFMzMwN0VBQTc3MDE4RjNEQjA1QkYA via main) |
| Q7 | No service items as components | open (bot-proposed default) | no response yet |
| Q9 | DECIDED: reverse only when the whole output is untouched, disassembly is a separate future document | decided | owner, 2026-11-27 (WhatsApp) |
| Q10 | DECIDED: assembly date today or earlier, open period; **"today" judged in the organization's time zone, never UTC** (owner's build note) | decided | owner, 2026-12-01 (WhatsApp wamid.HBgMMjAxMDI3MTAyNjgzFQIAEhggQUNGNjVEMzQ0NERFMzMwN0VBQTc3MDE4RjNEQjA1QkYA via main) |
| Q14 | Role defaults: inventory roles can post | open (bot-proposed default) | no response yet |
Q8, Q11, Q12, Q13: see README section 5. Q8 and Q12 are decided (owner, 2026-12-01): output available by default with a per-order quarantine switch later, and the Labor/Overhead seed confirmed.

## Deviations
None yet.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|

## Owner decision record (2026-12-01)
Owner reply (WhatsApp wamid.HBgMMjAxMDI3MTAyNjgzFQIAEhggQUNGNjVEMzQ0NERFMzMwN0VBQTc3MDE4RjNEQjA1QkYA, 2026-12-01 06:11 EET): "All defaults: 5a 6a 8a 10a 12a". The options below were offered in the questions sent 2026-11-30 14:03 EET (WhatsApp wamid.HBgMMjAxMDI3MTAyNjgzFQIAERgSRTVFNzI4QjhGODI3NTFBMUVFAA and the two messages after it). Letters map to the exact option text:
| Q | Question | Chosen option (exact text) | Rejected |
|---|---|---|---|
| Q5 | One warehouse per assembly order, or components from several warehouses? | (a) One warehouse per order: transfer stock first, simpler costing and genealogy. Build: R7. | (b) Several warehouses per order |
| Q6 | Output expiry for expiry-tracked products: shelf life from the item, capped by the earliest component expiry? | (a) Item shelf life capped by earliest component expiry; the user may enter an earlier date, never a later one. Build: R14. | (b) shelf life only; (c) always manual |
| Q8 | Can a produced batch start quarantined, pending QC? | (a) Available by default, plus a per-order "produce as quarantined" switch later. No change to v1 posting. | (b) never quarantine; (c) always quarantine |
| Q10 | Can a user backdate an assembly? | (a) Today or earlier within an open period; stock movement keeps the real posting time. Owner build note: "today" is judged in the organization's time zone, not UTC (use businessToday(org.timezone)). Build: R24. | (b) today only; (c) any past date |
| Q12 | Seed Labor (unit hour) and Overhead for every organization? | (a) Seed both, editable. Already built in PR #316 (merged 2026-11-30). | (b) seed nothing; (c) Labor only |

Q12 mechanism (verified in code, no migration): lazy idempotent seed in assembly-cost-type.service.ts ensureDefaultCostTypes, run on first list or create per organization. Existing organizations get the rows the first time that screen or picker loads; there is no backfill migration. Duplicates are blocked by unique (org_id, code), unique (org_id, lower(name)) and INSERT ... ON CONFLICT DO NOTHING. No production seed or backfill is authorized.
