# PROGRESS: Bill of Materials

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v1.0 · 2026-11-27 |
| Last updated | 2026-12-01 |
| Current phase | Phase 3 done (PR #321 merged to dev 2026-11-30) |
| Tasks done | 4 / 9 |
| Gates passed | 1 / 3 |

## How to use this file
Resume protocol: 1) read AGENTS.md files and SPEC sections 0 to 3 and the current phase. 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable

## Blocked by
Inventory costing (weighted average and cost integrity): [`../inventory-costing/PROGRESS.md`](../inventory-costing/PROGRESS.md). Assembly implementation starts after its gate 6. Documentation and decisions can continue.

## Next action
> Phase 3 is merged (PR #321). Assembly orders (phase 4 of the assembly-order module) consume these BOMs; the `orderUsage` port in `bill-of-materials/deps.ts` still returns false and must be wired to the orders table once it exists. Remaining task: P8-01 docs.

## Status board
| Phase | Title | Tasks | Gate | Status |
|---|---|---|---|---|
| 0 | Decisions and checks | 2 | gate 0 | [x] |
| 3 | Backend and web | 6 | gate 3 | [~] |
| 8 | Docs | 1 | gate 8 | [ ] |

## Tasks
| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Close open decisions | Decision log filled (bot-proposed defaults flagged in PRs) | [x] |
| P0-02 | Run SPEC section 13.2 checks | Results in verification log | [x] |
| P3-01 | Contracts, registry, locales, schema, migration | SPEC sections 5 to 8 match code | [x] |
| P3-02 | Repository and service (CRUD, default, cycle check) | AC1 to AC4, AC7 | [x] |
| P3-03 | Estimate and availability endpoints | AC5, AC6 | [x] |
| P3-04 | Item panels endpoints | Where used correct | [x] |
| P3-05 | Web list, form, detail | AC10 | [x] |
| P3-06 | Permission and tenant tests | AC9 | [x] |
| P8-01 | REGISTRY, FEATURE-TRACKING updates | Docs updated | [ ] |

## Decision log
| ID | Decision (default applied) | Status | Owner response · date |
|---|---|---|---|
| Q7 | No service items as BOM lines | **DECIDED** (owner, 2026-12-02) | no service lines; packaging stays stock items, labor/packing/overhead are cost types |
| Q11 | No versions, several BOMs per item, one default | **DECIDED** (owner, 2026-12-02) | orders keep an immutable draft-time snapshot of lines, quantities, units and cost info; BOM changes audited |
| Q12 | Seed default cost types | answered (owner, 2026-12-01): yes, seed Labor and Overhead, editable | 2026-12-01 (WhatsApp wamid.HBgMMjAxMDI3MTAyNjgzFQIAEhggQUNGNjVEMzQ0NERFMzMwN0VBQTc3MDE4RjNEQjA1QkYA via main) |
| Q13 | Posting does not change item `costPrice` | **DECIDED** (owner, 2026-12-02) | confirmed; actual assembly cost recorded, estimated versus last actual kept for reporting |
| Q14 | Role defaults | **DECIDED** (owner, 2026-12-02) | owner/admin full, inventory roles read/create/update/post, server-enforced |

## Deviations
- 2026-11-30 (Bot-003): BOM_IN_USE delete block is wired through an orderUsage port that returns false until assembly orders exist (phase 4 adds the table and wires the check); AC7 untestable until then.
- 2026-11-30 (Bot-003): set-default on an inactive BOM returns 404 BOM_NOT_FOUND (spec lists no inactive-specific error).
- 2026-11-30 (Bot-003): activate/deactivate/set-default use the update permission (SPEC section 8 alternative), registry events only.
- 2026-11-30 (Bot-003): Q7 and Q14 defaults applied as bot-proposed (assembly README section 5); flagged in the PR.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-11-30 | P0-02 | phase-0 recon (carried in session notes) | unit conversion via unitCollectionUnits + item-unit.rules; lower() unique in item.ts; availability via inventory_items on_hand-reserved; role.seed syncs from registry; next migration 0059 |
| 2026-11-30 | P3-01 | pnpm test (contracts), drizzle-kit generate | 1018 passed; 0059_bill_of_materials generated, noop re-run clean |
| 2026-11-30 | P3-02/03/04 | tsc -b --noEmit (apps/server) | clean (pre-existing billing.service.ts error on dev excepted) |
