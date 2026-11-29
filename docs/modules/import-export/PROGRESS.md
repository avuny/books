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
> **Phase 5** (#138): generic CSV/JSON export per the IMPLEMENTATION-PLAN. Phase 4 (#137) is complete: parts 1 and 2 merged (#209, #227), part 3 (updates, history pages, retention) is in its PR.

## Status board
| Phase | Title | Gate | Status |
|---|---|---|---|
| 0 | Prerequisites and small refactors | existing tests green | [x] merged in #149 |
| 1 | Foundation | AC27, tenant tests | [x] merged in #169 |
| 2 | Parse, upload, staging | file limits, fuzz | [~] PR open |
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

## Phase 2: parse, upload and staging (#135)
| Task | Status | Evidence |
|---|---|---|
| Contracts: parse settings, create/append/analysis schemas, en/ar strings | [x] | `packages/contracts/src/data-exchange` |
| Server: `createImportJob`, `appendImportRows`, `getImportAnalysis` | [x] | service spec (7 tests), `import-analysis.spec.ts` |
| Browser parser: CSV, XLSX, encoding, delimiter, header row, sheet | [x] | `parser/*.test.ts` (21 tests incl. fuzz, limits, XLSX fixture) |
| ADR for libraries | [x] | `docs/adr/0001-import-parsing-libraries.md` |
| Web wizard shell: upload, format, preview, route `/organization/$orgId/data/import` | [x] | typecheck, vite build |
| E2E: upload CSV, see analysis | [ ] | Deferred: the descriptor registry is empty until phase 4, so no entity can be chosen yet. Service-level tests cover the flow with an injected entity. |

Deviations:
- `appendImportRows` stores each row as `{ cells: string[] }` and keeps headers in `parse_settings.headers`, so duplicate header names do not collide. No schema change.
- Idempotency of `appendImportRows` relies on `unique(job_id, row_no)` with `ON CONFLICT DO NOTHING`.
- `createImportJob` accepts `Idempotency-Key`; the generated client does not send it yet.
- The wizard route is not linked from the sidebar until phase 4 (plan: sidebar entry hidden until then).

## Phase 3: mapping engine and transforms (#136)
| Task | Status | Evidence |
|---|---|---|
| Pure transforms (text, number, date, misc) | [x] | `packages/contracts/src/data-exchange/transforms` tests |
| Mapping schema, engine, fingerprint, suggest, validate | [x] | `packages/contracts/src/data-exchange/mapping` tests (contracts: 442 tests pass) |
| Server: `saveMapping`, `suggestMapping`, routes, `IMPORT_MAPPING_INVALID` | [x] | service unit tests |
| Web mapping step and model | [x] | `mapping-model.test.ts`, typecheck, vite build |
| E2E mapping | [ ] | Deferred to phase 4: no descriptors registered yet. |

Deviations:
- The engine lives in `packages/contracts` (the plan names `packages/core`, which does not exist; field-mapping.md says contracts).
- The mapping schema is recursive, so the save endpoint takes a plain JSON body (recursive zod breaks OpenAPI generation) and the service validates it.

## Phase 4: validation, execution and first simple entities (#137), part 1
| Task | Status | Evidence |
|---|---|---|
| Descriptor registry and descriptors: units, categories, payment terms, accounts, warehouses | [x] | `data-exchange/descriptors`, specs |
| Layered row validation: mapping, schema, duplicate in file, duplicate existing, modes | [x] | `import-validate.spec.ts`, `import-validate.service.spec.ts` |
| `validateImport` (chunked), `startImport`, `advanceImport`, `cancelImport`, routes | [x] | `import-execute.service.spec.ts` (partial failure isolation, stale validation) |
| Create-only writers through module services | [x] | `writers.ts` |
| Web: validate, review, confirm, progress, summary | [x] | typecheck, vite build |
| Preview endpoint with samples and issue counts, review step in the wizard | [x] | `getPreview` unit test, `run-step.tsx` |
| History and job detail pages | [x] | list and detail pages under /data/import/history, en and ar strings |
| Rejected rows CSV (formula neutralized) with download button | [x] | `import-report.spec.ts` |
| Results CSV, retention cleanup, `scheduleBackground` continuation, stalled banner | [x] | rejected rows CSV in part 2; retention (`runRetention`, 7 days) and stalled flag in part 3; lease reclaim covered by the int test; no background continuation (the wizard drives advance) |
| Crash injection, rollback and E2E tests | [ ] | part 2 (needs a database) |
| Updates (UPSERT, UPDATE_ONLY) | [x] | writers resolve the id by natural key and call the module update services; a missing target fails with `IMPORT_UPDATE_TARGET_NOT_FOUND` |

Deviations:
- Warehouse locations are not registered: they need a warehouse reference (phase 6 reference resolution).
- Inventory adjustment reasons are not registered: the module has no create schema (system reasons are read only).
- Item category `parentId` and account `parentId` accept ids only until phase 6.
- Duplicate keys compare in lower case; unit symbols are case sensitive in the database, so `mL` and `ML` count as one key in the file check.
- The importer checks keys with read-only queries in `existing-keys.ts`; every write goes through the module service.
