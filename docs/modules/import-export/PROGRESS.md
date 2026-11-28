# PROGRESS: Import/Export platform

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v1.1 · 2026-11-28 |
| Last updated | 2026-11-28 |
| Current phase | Phase 0 |
| Tasks done | 0 / 16 phases |
| Gates passed | 0 / 16 |

## How to use this file
Resume protocol: 1) read AGENTS.md files, then README, SPEC and the current phase in [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md). 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action
> **P0-01**: add read-only natural key lookups in owning modules (see phase 0).

## Status board
| Phase | Title | Gate | Status |
|---|---|---|---|
| 0 | Prerequisites and small refactors | existing tests green | [ ] |
| 1 | Foundation | AC27, tenant tests | [ ] |
| 2 | Parse, upload, staging | file limits, fuzz | [ ] |
| 3 | Mapping and transforms | AC10, AC13 | [ ] |
| 4 | Validation, execution, simple entities | AC1-4, 17, 18, 23, 26-28 | [ ] |
| 5 | Generic export CSV and JSON | AC7, 8, 24 | [ ] |
| 6 | References, templates, external ids | AC3, 5, 11 | [ ] |
| 7 | Items, parties, opening data | AC6, 9, 12, 16 | [ ] |
| 8 | Draft SO and PO | AC14, 15 | [ ] |
| 9 | Inventory and accounting drafts, proposal | draft only | [ ] |
| 10 | XLSX | AC8 for XLSX | [ ] |
| 11 | QuickBooks | AC19, 22 | [ ] |
| 12 | Zoho | AC20, 22 | [ ] |
| 13 | Odoo | AC20 | [ ] |
| 14 | Migration packages | AC21 | [ ] |
| 15 | Hardening and scale | AC29 | [ ] |

MVP = phases 0 to 7.

## Tasks
### Phase 0
| ID | Task | Done when | Status |
|---|---|---|---|
| P0-01 | Natural key lookups (item, party, account, warehouse, category, unit, payment term, location) | helpers merged with tests | [ ] |
| P0-02 | Extract prechecks to `*.rules.ts` where needed | existing tests green | [ ] |
| P0-03 | Job meta in activity events | decision recorded | [ ] |
| P0-04 | Item `sku` and `barcode` (migration, contracts, service, form, tests) | merged, ACs green | [ ] |
Later phases: break down at the start of each phase from IMPLEMENTATION-PLAN.md.

## Decision log
| ID | Decision (default applied) | Status | Owner response · date |
|---|---|---|---|
| Q1 | Add `sku` and `barcode` to items (phase 0). No party codes. | decided | Owner, 2026-11-28 |
| Q2 | CSV and XLSX both required; XLSX library approved (read-excel-file, write-excel-file, fflate; measure in phase 2) | decided | Owner, 2026-11-28 |
| Q3 | No historical invoice or bill import | default | |
| Q4 | R2, Queues, cron deferred to phase 15 (needs Cloudflare write token) | default | |
| Q5 | Permissions are `import:<entity>` and `export:<entity>` per entity, granted to roles normally | decided | Owner, 2026-11-28 |

## Deviations
None.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-11-28 | Spec written | docs only, nothing executed | CI is the authority |
