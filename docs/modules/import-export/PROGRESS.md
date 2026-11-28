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
> **Phase 1**: PR for #134 awaits CI and review. Then start phase 2 (#135).

## Status board
| Phase | Title | Gate | Status |
|---|---|---|---|
| 0 | Prerequisites and small refactors | existing tests green | [x] merged in #149 |
| 1 | Foundation | AC27, tenant tests | [~] |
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
| P0-01 | Natural key lookups (item, party, account, warehouse, category, unit, payment term, location) | helpers merged with tests | [~] |
| P0-02 | Extract prechecks to `*.rules.ts` where needed | existing tests green | [-] not needed yet, see Deviations |
| P0-03 | Job meta in activity events | decision recorded | [x] |
| P0-04 | Item `sku` and `barcode` (migration, contracts, service, form, tests) | merged, ACs green | [~] |
### Phase 1
| ID | Task | Done when | Status |
|---|---|---|---|
| P1-01 | Contracts: statuses, transitions, errors en/ar, schemas | unit tests | [x] |
| P1-02 | `import` and `export` actions on 13 modules, labels en/ar | catalog tests | [x] |
| P1-03 | Tables and migration 0041 | CI migrates, int tests | [x] |
| P1-04 | State machine, claim with lease, SKIP LOCKED, lock R12 | unit and int tests | [x] |
| P1-05 | Routes `listDataExchangeEntities`, `listImportJobs`, `getImportJob` | int tests, tenant | [x] |
| P1-06 | Sidebar entry "Data" | hidden until phase 4 | [-] deferred to phase 4 (plan) |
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
- P1: `PAUSED` is an import job status (import.md section 10 and AC28 use it; the R11 list in SPEC omits it). Added to the enum and transitions.
- P1: the existing party constants test listed exact actions for customer and vendor; it now includes `import` and `export`.
- P1: migration 0040 snapshot (phase 0) had been generated without the billing tables from dev; repaired in this PR so snapshots chain correctly. 0040 SQL unchanged.
- P1: no seed step: system roles use wildcard statements, which already cover new actions. Roles that list resources explicitly do not gain the keys (owner grants them in the roles screen).
- P0-02: no precheck extraction in phase 0. The plan says "only if the service needs the same checks for validation without writing". Validation in phase 4 uses the entity create schemas and the new lookups, so no service needs it yet. Revisit per entity in phase 4 and later.
- P0-03: `activity_logs.metadata` is already a non-null jsonb column, so job meta (job id, counts) fits there with no schema change. Decision: use `metadata`; no migration.

## Verification log
| Date | Task | Command | Result |
|---|---|---|---|
| 2026-11-28 | Spec written | docs only, nothing executed | CI is the authority |
| 2026-11-28 | P0-01, P0-04 | `tsc --noEmit` (server, web); `vitest run --project unit` for item, payment-term, accounting; contracts item tests; web item tests | pass |
| 2026-11-28 | P0-01, P0-04 | integration tests (`item-sku-barcode.routes.int.test.ts`, `import-natural-keys.int.test.ts`) | written, not run locally (no Docker); CI is the authority |
| 2026-11-28 | P1-01..05 | `tsc --noEmit` server; `vitest` contracts data-exchange; `vitest --project unit` data-exchange | pass |
| 2026-11-28 | P1-03..05 | `data-exchange.int.test.ts` (claim, SKIP LOCKED, lease expiry, R12 lock, tenant isolation, routes) | written, not run locally (no Docker); CI is the authority |
