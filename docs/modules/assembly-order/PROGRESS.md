# PROGRESS: Assembly Order

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v1.0 · 2026-11-27 |
| Last updated | 2026-12-04 |
| Current phase | Phase 4 (drafts) |
| Tasks done | 7 / 16 |
| Gates passed | 0 / 6 |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 3 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Blocked by
Inventory costing (weighted average and cost integrity): [`../inventory-costing/PROGRESS.md`](../inventory-costing/PROGRESS.md). Assembly implementation starts after its gate 6. Documentation and decisions can continue.

## Next action
> **P8 smoke path added, sidebar seed left** (phase 8, #651): the server side of P8-01 is on dev, the reconciliation endpoint (I1 to I6), the nightly job and reports R1 to R3, and slice S5 of [`P8-REPORTS-PLAN.md`](./P8-REPORTS-PLAN.md) added the web views (reports page with R1 orders summary, R3 component usage and the I1 to I6 reconciliation result, plus R2 cost breakdown per order) in #718. The post-deploy smoke path for assembly is now in `deploy.yml` and section 6 of [`../../TESTING-PLAN.md`](../../TESTING-PLAN.md); it runs on the next release to main. The sidebar seed still needs whoever deploys. R5 (absorbed versus actual) is still blocked on an expense account on cost types and the accountant confirmation in SPEC section 9.

## Status board
| Phase (README section 8) | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 0 | Decisions and repository checks | 2 | gate 0 | [ ] |
| 1 | Accounting and costing groundwork | 3 | gate 1 | [ ] |
| 4 | Drafts | 3 | gate 4 | [ ] |
| 5 | Post | 3 | gate 5 | [ ] |
| 6 | Reverse | 1 | gate 6 | [ ] |
| 7 | Web UI | 2 | gate 7 | [ ] |
| 8 | Reports and hardening | 2 | gate 8 | [~] |

Phases 2 and 3 belong to the cost type and bill of materials modules. Phase 4 starts after both.

## Tasks
| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Close open decisions with the owner | Decision log filled | [ ] |
| P0-02 | Run SPEC section 13.2 checks and record results | Each check has a result in the verification log | [ ] |
| P1-01 | Mapping key `ASSEMBLY_COST_ABSORBED`, account 5600 as contra expense, template `assembly_cost`, source type, per account journal builder | Unit test for the template and the netting; chart test | [x] |
| P1-02 | Backfill for existing organizations (code collision rule) | Test with a taken code 5600 | [x] |
| P1-03 | Use the central costing engine API (consume lines return cost, produce with inherited cost). No own costing code. | Unit and integration tests after inventory-costing gate 6 | [x] |
| P4-01 | Contracts, registry entry, locales, schema, migration | Section 5 and 6 reviewed against code | [x] |
| P4-02 | Repository, number generation, create, update, delete, cancel | AC1, AC3 | [~] |
| P4-03 | BOM scaling and preview | AC2 | [~] |
| P5-01 | Component batch pick and availability check | AC5, AC10 | [x] |
| P5-02 | Post: movements, layers, output batch, order update | AC4, AC6, AC7, AC9 | [x] |
| P5-03 | Journal for additional cost | AC8 | [x] |
| P6-01 | Reverse | AC11, AC12 | [~] Built: `POST /assembly-orders/{id}/reverse` (R27 status gate, R28 untouched-output checks, R29 reverse order: produce, consume layers, consume movement, allocations, journal, mark). Unit tests and integration test in CI. Open: web UI is phase 7. |
| P7-01 | List, form, detail, actions | AC16 | [~] |
| P7-02 | Item details panels, trace view, stock movement labels check | AC17 | [ ] |
| P8-01 | Reconciliation tests and job, reports | AC15 | [x] Invariants I1-I6 as a read only endpoint with AC15 assertions in the post and reverse suites (#695), nightly job at 04:13 UTC (#697), reports R1-R3 (#699) |
| P8-02 | REGISTRY, FEATURE-TRACKING, TESTING-PLAN updates, post-deploy sidebar seed and smoke | Docs updated | [~] Docs updated (#651), web views merged (#718/#719), smoke path for the assembly routes, the reports deep link and the deployed OpenAPI paths added to `deploy.yml` with its section 6 entry. What is left is the sidebar seed and the first smoke run, both on the next release to main |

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
| Q7 | No service items as components | **DECIDED** (owner, 2026-12-02) | no service lines; packaging stays stock items, labor/packing/overhead are cost types |
| Q9 | DECIDED: reverse only when the whole output is untouched, disassembly is a separate future document | decided | owner, 2026-11-27 (WhatsApp) |
| Q10 | DECIDED: assembly date today or earlier, open period; **"today" judged in the organization's time zone, never UTC** (owner's build note) | decided | owner, 2026-12-01 (WhatsApp wamid.HBgMMjAxMDI3MTAyNjgzFQIAEhggQUNGNjVEMzQ0NERFMzMwN0VBQTc3MDE4RjNEQjA1QkYA via main) |
| Q14 | Role defaults: inventory roles can post | **DECIDED** (owner, 2026-12-02) | confirmed; server-enforced, posted assemblies never directly editable or deletable, corrections via reversal |
Q8, Q11, Q12, Q13: see README section 5. Q8 and Q12 are decided (owner, 2026-12-01): output available by default with a per-order quarantine switch later, and the Labor/Overhead seed confirmed. Q11 and Q13 are decided (owner, 2026-12-02): no BOM versioning, orders keep an immutable snapshot of BOM lines, quantities, units and cost info at draft time with BOM changes in the audit log; posting never updates the item's default cost_price, actual cost is recorded and estimated versus last actual cost stays available for reporting.

## Deviations
| # | Deviation | Why | Where |
|---|---|---|---|
| D1 | A component line may omit `quantity`; the server then takes the scaled BOM quantity (R9) | The UI prefills the component grid from the BOM, so the server, not the client, must be the one that scales. A component without a BOM line still needs a quantity (422 `ASSEMBLY_COMPONENT_ITEM_INVALID`). | `packages/contracts/src/assembly-order/schemas.ts`, `assembly-order.service.ts` `resolveComponents` |
| D2 | The BOM supplies the plan (`bom_line_id`, `planned_base_qty`) only for component items that match a BOM line; extra lines are allowed and keep `planned_base_qty` null | A draft may deviate from the recipe; the plan stays recorded for the lines that came from it | same |
| D3 | `ASSEMBLY_JOURNAL_FAILED` is mapped to 422, not 500 | The shared `ErrorMeta` type only accepts client error statuses; the code is unused until phase 5 | `assembly-order.errors.ts` |
| D4 | `/preview` warning strings are English sentences, not locale keys | The DTO types them as free strings; the web feature localizes its own labels | `assembly-order.service.ts` `preview` |

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-12-01 | P4-01 | `pnpm --filter @avuny/contracts build && npx tsc --noEmit` (apps/server) | Contracts build clean; server typecheck clean apart from the pre-existing `billing.service.ts` errors on dev |
| 2026-12-01 | P4-01 | `npx drizzle-kit generate` re-run after the 0063 migration | "No schema changes" (journal ends at 0063_assembly_orders) |
| 2026-12-01 | P4-02, P4-03 | `npx vitest run src/api/modules/assembly-order/assembly-order.service.spec.ts` | 17 passed (create, R1/R3/R7/R21/R24, BOM scaling R8-R10, draft-only edit/cancel/delete, preview estimate, permission denial) |
| 2026-12-01 | P7-01 | `npx tsc -b --noEmit` (apps/web) | Clean; `npx vite build` clean; `vitest run src/i18n/i18n.test.ts` 3 passed |
| 2026-12-01 | P7-02 | `GET /assembly-orders/{id}/trace` reads the consumption rows (R35); unit spec covers a draft (no consumptions) and a posted order | 19 unit tests pass |
| 2026-12-01 | P7-02 | Stock movement labels for `assembly_consume` and `assembly_produce` already exist in en and ar (`packages/contracts/src/stock-movement/locales`) | Verified, no change needed |
| 2026-12-01 | P4-02 | Server `tsc --noEmit` after the list-row change | Not completed locally: the 2 GB box kills tsc after the contracts rebuild. CI is the check for commits 89da8f4f and 0302872c. |
| 2026-12-04 | P8-01 | CI on #695 (typecheck, unit, API integration, platform API, web e2e) | All green after the I6 fix. I1 to I5 passed against real posted and reversed orders in both suites; I6 needed the item row compared with the batch ledger summed at its location. |
| 2026-12-04 | P8-01 | CI on #697 | Job spec green: other crons ignored (including the costing one), ok and failing runs logged, a throwing check not swallowed. |
| 2026-12-04 | P8-01 | CI on #699 | Report specs green: summary totals, cost per base unit in integer minor units, not-found path, usage passthrough, permission denial, and the empty shapes on a fresh organization. |
| 2026-12-04 | P8-02 / S5 | CI and screenshot review on #718 | Typecheck, unit, both API integration suites and both web e2e shards green. 32 screenshots inspected (four screens, en/ar, light/dark, desktop and 390px). The review caught cost per unit rendering as 0.00 because the endpoint sends minor units with 6 decimals of a minor unit; fixed with a lib test and an e2e assertion on the real amount. |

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
