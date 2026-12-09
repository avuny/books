# PROGRESS: Import/Export platform

| | |
|---|---|
| Spec | [`SPEC.md`](./SPEC.md) v1.1 · 2026-11-28 |
| Last updated | 2026-12-02 |
| Current phase | Phases 0 to 15 have merged work (see the board). Open items: live click-test, vendor files, deploy (not done) |
| Tasks done | Not re-counted. Merged PRs per phase are on the board; per-task evidence is in each phase section below |
| Gates passed | Not re-verified in this update. The board names merged PRs only; it does not claim an acceptance gate is green |

## How to use this file
Resume protocol: 1) read AGENTS.md files, then README, SPEC and the current phase in [IMPLEMENTATION-PLAN.md](./IMPLEMENTATION-PLAN.md). 2) read this file. 3) continue at Next action.
Tick a task only when its "done when" is true and evidence is in the Verification log. Update counts, status board and Next action with every change. Log decisions and deviations; never silently edit SPEC.
Legend: `[ ]` todo · `[~]` in progress · `[x]` done · `[!]` blocked · `[-]` not applicable (say why)

## Next action
> Everything planned for phases 0 to 15 has merged work on dev (see the board and the phase sections). Not done and not claimed: a click-test of the screens in the real app, runs with real QuickBooks Online, Zoho Books or Odoo exports, a deploy, and the remaining acceptance gates not yet re-checked. Browser coverage (Playwright, real browser, real API, real database) is listed in the section "Browser coverage" at the end of this file, with its gaps. Still not done and not claimed: a click-test of the real app by a person, runs with real QuickBooks Online, Zoho Books or Odoo files, and a deploy. (The >2,000-row export is covered by a real-DB int test and a Playwright download; the reconciliation mismatch and not-verified outcomes are covered on the history page.)

## Status board
| Phase | Title | Gate | Status |
|---|---|---|---|
| 0 | Prerequisites and small refactors | existing tests green | [x] merged in #149 |
| 1 | Foundation | AC27, tenant tests | [x] merged in #169 |
| 2 | Parse, upload, staging | file limits, fuzz | [x] merged in #194 |
| 3 | Mapping and transforms | AC10, AC13 | [x] merged (1d00dbb5, #198), templates and source detection later |
| 4 | Validation, execution, simple entities | AC1-4, 17, 18, 23, 26-28 | [x] merged (#209, #227, #232) |
| 5 | Generic export CSV and JSON | AC7, 8, 24 | [x] |
| 6 | References, templates, external ids | AC3, 5, 11 | [x] parts 1 to 4 (#248, #250, #253, part 4 PR) |
| 7 | Items, parties, opening data | AC6, 9, 12, 16 | [~] merged parts (#256, #262, #264, #267, #400); scope not re-audited against the plan |
| 8 | Draft SO and PO | AC14, 15 | [~] merged parts (#273, #275); scope not re-audited against the plan |
| 9 | Inventory and accounting drafts, proposal | draft only | [~] merged parts (#280, #306); scope not re-audited against the plan |
| 10 | XLSX | AC8 for XLSX | [~] merged parts (#285); scope not re-audited against the plan |
| 11 | QuickBooks Online | AC19, 22 | [~] merged parts (#312, #355, #367); real vendor files not tested; scope not re-audited against the plan |
| 12 | Zoho Books | AC20, 22 | [~] merged parts (#314); real vendor files not tested; scope not re-audited against the plan |
| 13 | Odoo | AC20 | [~] merged parts (#315); real vendor files not tested; scope not re-audited against the plan |
| 14 | Migration packages | AC21 | [~] merged parts (#302, #311, #353, #361, #374, #380); scope not re-audited against the plan |
| 15 | Hardening and scale | AC29 | [~] merged parts (#356, #358, #370, #446, #447, #449, #451, #499 to #509); nothing deployed, no Cloudflare resources |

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

## Phase 5: generic export (#138)

| Task | Status | Notes |
|---|---|---|
| Serializers: CSV (delimiter, BOM, line ending, quote all), JSON, NDJSON, formula neutralization, formatting options | [x] | `export-format.ts`, part 1 |
| Sync export endpoint `POST /data-exchange/exports/sync` (up to 2,000 rows, keyset pages, `export:<entity>` permission, field check) | [x] | part 1; the file is returned inside the JSON response like the rejected rows report |
| Org isolation of the reader (AC7) | [x] | int test on `createExportReader` |
| Export job path with `export_files` chunks, checksum, download endpoint (AC24, AC29 at 5,000 rows) | [x] | part 2: create, advance, get, list, cancel, download routes; CSV and NDJSON; limits 100,000 rows, 50 MB, 2 active per org, 24 h expiry; unit test at 5,000 rows, int test for download |
| XLSX output | [x] | part 3: dependency-free single-sheet writer (`export-xlsx.ts`), frozen header, real number, boolean and date cells, formulas neutralized; checked by opening a sample in openpyxl; synchronous path only (up to 2,000 rows) |
| Export screen and history | [x] | part 3: `/data/export` (entity, format, CSV options, fields, include inactive; falls back to a job when over 2,000 rows) and `/data/export/history` |
| Entry point on a list screen | [x] | link on the units list preselects the unit entity; "export selected ids" and saved filters wait for the shared list block (phase 6 or later) |

Phase 5 deviations:
- `runRetention` (import) and `runExportRetention` exist as service functions; nothing calls them yet because there is no scheduler before phase 15. Downloads also expire lazily.
- Job files in JSON format are NDJSON (`.ndjson`), as the spec says for jobs.
- XLSX over 2,000 rows is not supported until phase 10 (the writer builds the file in memory); CSV and JSON use jobs.
- Not done in phase 5: field level permissions beyond the entity key (no cost fields exist yet), record id and external id columns, selected-ids scope, saved filters, relation fields. They need descriptors with relations (phase 6 onward).

## Phase 6: references, templates, external ids (#139)
| Task | Status | Notes |
|---|---|---|
| Reference resolution (internal id, external id, natural key, name) | [x] | part 1: `reference-resolve.ts` (pure), `reference-index.ts` (read only), wired into `validateRow` for parent fields of categories and accounts; `IMPORT_REF_MISSING`, `IMPORT_REF_AMBIGUOUS` (blocking), `IMPORT_REF_BY_NAME` (warning) |
| External id writes and UPSERT by external id | [x] | part 2: every descriptor has an import-only `externalId` column (hidden from export); a known external id makes the row an update of that record; writers record `external_identifiers` (source system of the job, newest import wins per record); an external id that already belongs to a record fails a CREATE row with `IMPORT_DUPLICATE_EXTERNAL_ID` |
| Mapping templates CRUD, versions, fingerprint | [x] | part 3: routes `listMappingTemplates`, `createMappingTemplate`, `matchMappingTemplates` (by header fingerprint), `updateMappingTemplate` (new definition adds an immutable version), `archiveMappingTemplate`; PRIVATE = owner only, ORG = visible to members who hold the import or export key of the entity, only the owner edits or archives |
| Template and reference UI | [x] | part 4: the mapping step lists saved templates that match the file columns (by fingerprint) and applies one, and saves the current mapping as a template (private or organization); the run step names reference issue codes in plain words (en, ar). Create-missing and a reference map editor are not done |

Phase 6 deviations:
- Part 1: a parent that is created by an earlier row of the same file is not resolvable yet (the index reads the database). Import parents first. Locations stay unregistered until the warehouse reference UI exists.
- Part 2: the source system recorded is the job source (`generic`, `layout_1`, ...), not `generic:<label>`; a label needs the profile work of phase 11. A repeated external id inside one file is caught at write time (second row fails), not at validation.
- Part 3: no new permission keys; a template is used with the import or export key of its entity and ORG templates are not limited to admins. Applying a template in the import wizard (pick by fingerprint, load the definition) is UI work in part 4.
- Part 4: create-missing (categories, units, payment terms) and a per-field reference map editor are not built. A missing or ambiguous reference blocks the row with a readable code; fix the file or add the record first. Phase 7 will need them for items (category and unit), so they come back there.

## Phase 7: items, parties, opening data (#140)
| Task | Status | Notes |
|---|---|---|
| Items descriptor | [x] | part 1: name, sku, barcode, description, category and unit (references), selling price, reorder point, flags. No cost data. Match order: external id, then sku, barcode (must agree, else `IMPORT_MATCH_CONFLICT`), then name. Leading zeros in barcodes are kept. Items are also exportable |
| Customers and vendors | [x] | part 2: display name, party type, legal name, tax number, website, notes, plus import-only email, phone and address. Match order: external id, (role, tax number), then name. Customers and vendors are also exportable |
| Item opening stock | [x] | new items: item columns (part 3). Existing items: entity `item_opening_stock` (item, location, batch number, quantity, unit, unit cost, dates, as-of date), posted through `itemService.postExistingOpeningStock` on the same "opening" movement and Dr Inventory / Cr Opening Balance Equity journal. Owner decision 2026-12-01 (option 2). Rows for a location with history are rejected; a retry posts nothing (source id from job and row). Unit tests only here, integration tests run in CI |
| Opening balances (typed confirmation) | [x] | part 4: entity `opening_balance` (account reference, debit, credit in major units, converted at the import boundary). The whole file posts as ONE journal entry through `postOpeningBalances`, strict (any invalid row blocks), after a preview of total debit, total credit and the Opening Balance Equity line, and a typed phrase (`POST OPENING BALANCES`). It has no row writer, so the generic start and advance refuse it. Guarded by `import:accounting` and `create:accounting` |
| Entry points from list pages | [x] | Import and Export links (shown by held key) on units, categories, warehouses, items, customers and vendors; the import wizard takes `?entity=`. Payment terms and accounts have no list page route of their own yet |

Phase 7 deviations:
- Part 1: units are matched by symbol or name and always create the item with its own single-unit collection (`baseUnitId`); reusing an existing unit collection is not importable yet. `isActive` only applies to updates (the create schema has no such field). Batch and expiry flags other than `isBatchTracked` are not importable, and valuation method is left at the default.
- Part 2: matching only looks at parties holding the same role. Updates change scalar fields only; email, phone and address collections are not replaced because the update replaces the whole collection. Contact columns are import-only. Salutation is not importable. Duplicate tax numbers or names block the row as ambiguous (`IMPORT_MATCH_CONFLICT`).
- Part 4: opening balances use their own preview and post routes instead of start and advance, because the books take one balanced entry, not rows. The posting date is chosen at confirmation. A rejected entry fails the job and every row; fix the file and import again. Amounts are minor units, as `postOpeningBalances` expects. Export is not offered. The permission is borrowed from the accounting module (no new registry module).

## Phase 8: draft sales and purchase orders, JSON import (#141)
| Task | Status | Notes |
|---|---|---|
| Grouped document engine | [x] | part 1: rows share a document key. The first valid row leads (CREATE), later rows are lines (SKIP, status SKIPPED). The lead row's writer loads every row of the key and makes ONE service call. All or nothing: a rejected line or a header that differs between rows fails the document (`IMPORT_GROUP_INVALID`, `IMPORT_GROUP_HEADER_MISMATCH`) |
| Draft purchase orders and sales orders | [x] | part 1: through `purchaseOrderService.create` and `salesOrderService.create`, DRAFT only. Server numbers; source number is the external id, so a rerun of the same file is refused (`IMPORT_DUPLICATE_EXISTING`). Row check uses the module create contract |
| Totals check | [x] | optional `documentTotal` column (major units, converted at the import boundary) is compared with the service total; a gap above 1 minor unit per line is the warning `IMPORT_TOTAL_MISMATCH` on the lead row, never an overwrite |
| JSON import format | [x] | part 2: `.json` is flattened in the browser into the same table: an array of objects, or an object holding one array; an array of objects inside a record (for example `lines`) becomes one row per line with the header repeated. Same mapping, validation and run steps. Server stores `format: json` in the parse settings |
| Web wizard | [ ] | part 1 reuses the generic run step; document aware preview later |

Phase 8 deviations:
- Part 1: the unit defaults to the item's base unit; the location defaults to the warehouse's single active, unblocked stockable location, otherwise a location column must be mapped (no guessing). Warehouse defaults to the organization default warehouse. Line-level warehouse, tax code value maps and per line delivery dates are not importable yet. Amounts are minor units (use a money step in the mapping). Counts on the job are per document for created and per row for validation.
- Part 2: JSON is parsed in the browser (UTF-8 only, 5 MB, same row and column limits). Nested objects other than the lines array are kept as JSON text in one cell. A package manifest is not supported.

## Phase 9 (#142), part 1: journal entry drafts

- `journal_entry` import: grouped rows (one row per line, same entry number), creates DRAFT entries through `accountingService.createJournalEntry`. Never posted by import.
- Debits must equal credits per entry (IMPORT_GROUP_UNBALANCED); 2 to 500 lines; one date per entry.
- Stock adjustment drafts: waiting on Bot-003 (costing, #128). Historical documents proposal: separate PR.

- Draft-only and balanced guarantee on the real database (2026-12-06, test-only, Refs #142): `import-journal-draft.int.test.ts` imports one balanced and one unbalanced entry, expects exactly one DRAFT entry (not posted, totals equal) and the unbalanced one refused whole. Written without a local run (sandbox reset); CI is the authority and the result is on the PR. Stock adjustment drafts: `import-adjustment-draft.int.test.ts` imports one adjustment row and expects a DRAFT with no stock movement, cost layer or journal line (CI result on the PR). Not covered: batch-tracked items, an unbalanced or invalid adjustment, a person click-test. Historical documents proposal unchanged and parked (owner decision needed).

## Phase 10 (#143), part 1: XLSX hardening and multi-sheet export

- Import: the ZIP central directory is inspected before the reader runs (nothing inflated). Refused as `UNSAFE_FILE`: over 50 MB uncompressed, ratio above 100, macros (`vbaProject.bin`), external links, embedded objects, ActiveX, odd paths, ZIP64, more than 2,000 entries. Bomb fixtures are synthetic central directories in `xlsx.test.ts`. The reader never evaluates formulas.
- Export: `buildWorkbook` writes one sheet per entity (valid, unique sheet names, optional right-to-left view). `buildXlsx` stays as the single-sheet wrapper. AC8 neutralizer unchanged and tested on multiple sheets.
- Not done yet: QuickBooks Online, Zoho Books and Odoo XLSX layouts (headers unverified, waits for real sample files, phases 11 to 13); wiring multi-sheet export to a job option.

## Phase 14 (#147), part 1: package manifest and builder (pure)

- `migration-package.ts`: dependency order, scopes (master data, master plus opening balances, full supported data; historical posted documents are not offered), ZIP builder (stored entries, no new library) with `manifest.json` (entity order, row counts, bytes, SHA-256, omitted records with codes, missing relations), and `verifyManifest` (checksums, sizes, order, stray or missing files). AC21 unit part.
- Not done: wiring to a job and route, package import with resume per entity (needs the ZIP reading library approval from phase 12), reconciliation reports (trial balance, stock on hand; stock on hand touches costing, Bot-003).
- Note: `module-deps.test.ts` fails on dev itself (`crm -> purchasing` via lead importing party), not from this change.

## Phase 7 part 3 and phase 9 part 2 (#140, #142): opening stock and stock adjustment drafts

Unblocked by Bot-003's answer on #117 (comment 7271033268, checked against dev 0b12faed). Both go through existing services; no costing code is touched.

- Item opening stock (new items only): optional item columns `openingLocationId`, `openingQuantity`, `openingCost`, `openingPostedAt` become `openingStock.lines[0]` in `itemService.create`. Cost is required and never defaulted (a blank cell is refused, an explicit 0 is allowed), cost units: the posting reads it in MINOR units per unit (corrected 2026-12-01, see Phase 15 part 6; this line said major before). A row for an existing item that carries opening stock fails with `ITEM_OPENING_STOCK_NEW_ONLY`: there is no service entry point for it. Opening stock for existing items needs an owner decision and is not built.
- Stock adjustment drafts: entity `inventory_adjustment`, grouped rows (one adjustment per document key), `inventoryAdjustmentService.create` only, so DRAFT. Confirm is never called. Cost is only what the user typed (minor units per base unit, zero needs a reason); loss lines are costed by the engine; no snapshot token or proposed cost is sent. Reasons resolve by code or name.
- Not done: a bulk or draft opening stock document (needs an owner decision).

## Phase 14 (#147), part 2: ZIP reader (fflate 0.8.3)

Owner approved fflate 0.8.3 on 2026-11-30 (WhatsApp) with strict limits and hostile-archive tests. Added to `apps/server` only, pinned exactly.

- `zip-reader.ts` `readZip`: the central directory is read first (pass 1 skips every entry, so nothing is inflated). Limits: 50 MB archive, 64 entries, 50 MB per entry and 100 MB total uncompressed, ratio above 100 refused for entries over 1 MB, only stored or deflate. Entry names must be flat (no folders, no `/`, `\`, `:`, `..`, leading dot, control characters, max 120), unique case-insensitively. After inflating, each entry's real size must equal what its header declared. Names are never used as paths; nothing touches disk.
- Tests (`zip-reader.spec.ts`): normal and deflated archives, round trip with the package builder and `verifyManifest`, traversal, absolute and backslash names, duplicates, too many entries, ratio bomb, size limits, header size lie, garbage and truncated files.
- Not done: the package import route and per-entity resume (next part), reconciliation reports.

## Existing-item opening stock: checked, only partly covered by adjustments

Owner decision (2026-11-30): use the stock adjustment workflow only if it truly supports location, batches, quantity, cost and proper movement posting, and keep initial opening balances distinct from ordinary adjustments. Checked in `inventory-adjustment.service.ts` and its contract:

- Location, counted quantity and cost (major units per unit, converted at the import boundary, zero needs a reason, required at confirm for lines that add stock): supported. Movement, cost layers and journal post atomically at confirm.
- Batches: partly. A batch-tracked item needs an existing batch id (`INVENTORY_ADJUSTMENT_BATCH_REQUIRED` / `_NOT_FOUND`); an adjustment cannot create a batch or set a manufacture date for expiry-tracked items. New-batch opening stock is not covered.
- Distinction: an adjustment posts with the adjustment reason, not as an opening balance (Opening Balance Equity). It is an ordinary stock adjustment.

So stock adjustment import (shipped) can bring stock into existing non-batch items with a user-typed cost, but this requirement is NOT marked covered: batch creation and opening-balance semantics for existing items need a decision from the costing owner (Bot-003) or a service change. Raised on #117.

## Phase 11 (#144), part 1: QuickBooks Online profile data and compatibility checks

Owner decision (2026-11-30): build vendor-specific synthetic fixtures from official documentation and sample templates; never present invented CSV structures as official vendor formats.

- `packages/contracts/src/data-exchange/profiles/`: profile types with provenance (sources and read dates, `fixtureOrigin: synthetic-from-documentation`), and the QuickBooks Online profile (chart of accounts, customers, vendors, products and services) with documented fields, limits and support levels (all PARTIAL).
- Each field records `headerSeen`: `sample` only where an official example table shows the header text (chart of accounts: Account Number, Account Name, Type, Detail Type). Contact and product fields are `documentation`: named in help pages, header text not confirmed. The product sample file and contact sample are only downloadable inside a QuickBooks Online account, so they are not in the repo.
- Account types: only the three the official example table confirms (Cash and cash equivalents, Income, Cost of Sales) are mapped. The global and US editions word types differently, so every other type needs the user's value map.
- Checks (`checkLayout1Contact`, `checkLayout1Product`): name, company, email, phone, tax id, SKU, description, category depth, plus `COMPAT_FIELD_DROPPED` for currency, batch tracking and costing method. `splitForImport` splits at 1,000 rows. Rows are never changed by the checks.
- Not done: wiring the profile into the import wizard (header suggestions) and the export layouts, Zoho Books and Odoo profiles, the IIF reader. These come in the next parts.

## Phase 12 (#145), part 1: Zoho Books profile data and checks

- `layout-2.ts`: accounts, customers, vendors and items from Zoho Books's own migration page, which lists Zoho Books import fields beside QuickBooks Online report columns and marks which Zoho Books fields are mandatory. Field evidence is `headerSeen: "vendor-table"` (new value), not a sample file. US help pages; other regions and editions can differ. Fixtures are synthetic.
- Mandatory fields recorded as Zoho Books states them (items: Item Name, Rate, Purchase Rate, Purchase Account; vendors: Vendor Display Name, Currency Code; customers add Tax Rate and Taxable). `checkLayout2Row` flags missing mandatory values and `COMPAT_FIELD_DROPPED` for batch tracking and costing method. `Initial Stock` and `Initial Stock Rate` map to our `openingQuantity` and `openingCost`.
- Zoho Books's account type names are not on the pages read, so account type needs the user's value map. Export cap of 25,000 rows per module is a constant.
- Not done: the backup ZIP reader (the ZIP reader exists, the order-by-dependency adapter does not), export layouts, wizard wiring.

## Phase 13: Odoo profile (part 1, Bot-004, 2026-11-30)

- `profiles/layout_3.ts`: profile from the Odoo 19.0 "Export and import data" page. Level BEST_EFFORT/PARTIAL. Fixtures are synthetic-from-documentation.
- Helpers: `parseLayout3Header` (`/External ID`, `/Database ID`, `/ID` suffixes), `splitLayout3Many2many`, `fillDownOrderKey` (one2many continuation rows), `checkLayout3ExternalIds`, `layout3ExternalId` (prefixed ids for round trips).
- Gap: the page does not list model field names (partner, product, account). Those lists stay empty until a real Odoo template or export is available. Not claimed as official.
- Not done: wizard wiring, export layout, Odoo-specific account type map.

## Phase 14 part 3: package opener (Bot-004, 2026-11-30)

- `package-open.ts`: `openMigrationPackage` reads the ZIP with the strict reader, parses and verifies the manifest (order, size, SHA-256, unlisted files) and returns ordered per-entity steps. `nextPackageStep` and `resumeIsConsistent` give per-entity resume.
- Each step is meant to run as an ordinary import job for that entity. Route and job linkage are not wired yet; this part is pure and tested (4 specs).
- Not done: upload route for packages, job creation per step, UI.

## Phase 14 part 4: package import route (Bot-004, 2026-11-30)

- `POST /organizations/{orgId}/data-exchange/packages/open` (raw ZIP body, size checked from Content-Length before reading). Needs at least one import key. Returns the ordered plan: per entity row count, omitted count, missing relations, `allowed`, and the CSV text only when the caller holds that entity's import key.
- Nothing is stored. The wizard stages each allowed entity through the normal job flow (create job, append rows, map, validate, start), in the plan's dependency order, and resumes with `nextPackageStep` semantics on the client.
- Errors reuse IMPORT_FILE_TOO_LARGE, IMPORT_FILE_EMPTY, IMPORT_FILE_UNREADABLE. Bad manifest and checksum failures map to IMPORT_FILE_UNREADABLE.
- Gap: no wizard UI for packages yet and no server-side job chaining. Entities the caller may not import are listed but their data is not returned.
## Phase 11-13 wizard wiring (Bot-004, 2026-11-30)

- Import wizard has a "Where does the file come from?" select (generic, QuickBooks Online, Zoho Books, Odoo), stored on the job as `sourceSystem`.
- `profileHeaderNames(system, entity)` returns header names only where `headerSeen` is sample or vendor-table. Documentation-only names are never used. `suggestMapping` for a job uses them at confidence 95 (auto-confirmed at 90 and above).
- Because the QuickBooks Online, Zoho Books and Odoo field lists come from vendor docs and tables and not from real exports, suggestions for those systems are limited to the confirmed headers. Odoo has no field names yet, so choosing Odoo changes nothing until a real template is available.
- Not done: export layouts per vendor, value maps for account types, a vendor-specific preview of omitted fields.
## Phase 15 offline part 1: file store and drivers (Bot-004, 2026-11-30)

- `export-file-store.ts`: `ExportFileStore` interface, in-memory store, R2 store written against a minimal bucket interface (`R2BucketLike`). Tested against a fake bucket with R2's `onlyIf` semantics and paged listing. Keys are `exports/{orgId}/{jobId}/{chunk}`, ids are validated, first write of a chunk wins.
- `queue-driver.ts`: `parseAdvanceMessage` (untrusted body), `handleAdvanceMessage` (ack, continue, retry with backoff, dead letter after 5 attempts, 1000 step cap), `runQueueSweep` (restart stalled jobs only), `runDailyRetention` (parts run independently).
- Advance runs as the job creator (`actorId` in the message), never elevated.
- NOT done and NOT assumed: the Worker `queue` and `scheduled` exports, wrangler bindings, the repository adapter for `listRunningJobs`, switching the export job service to the store. Those need the queue, bucket and cron to exist; the owner creates them.
- Nothing in this PR touches Cloudflare or reads any token.

## Phase 15 offline part 2: diagnostics (Bot-004, 2026-11-30)

- `GET /organizations/{orgId}/data-exchange/diagnostics`: import job counts per status plus stalled imports (PROCESSING, no advance for 5 minutes), export job counts per status, and the limits in force. Counts only, no row data. Import numbers need an import key, export numbers an export key; no key gives 403.
- Page at `/organization/{orgId}/data/diagnostics` (en and ar strings).
- New repository methods `countJobsByStatus` (import and export) and `countStalledJobs`, one int test for the tenant scoping and the stalled count.
- Not done: queue depth and dead letter counts (the queue does not exist yet), R2 object counts, a nav link to the page, alert thresholds.

## Phase 14 part 5: package import page (Bot-004, 2026-12-01)

- Page `/organization/{orgId}/data/import/package`: upload a ZIP, the server returns the plan (`packages/open`), the page lists entities in dependency order with rows, omitted count, missing relations and whether the caller may import each. "Stage all files" creates one import job per allowed entity (analysed, same flow as a CSV upload) and links to each job.
- Mapping, validation and the run stay per entity on the existing screens. Nothing is written to business data from this page. Entities the caller may not import are listed and skipped. Staging can be repeated after a failure: entities already staged are skipped within the page session.
- Gaps: staged jobs use source system "generic"; no automatic chaining of map/validate/run across entities; a reload loses the "already staged" memory of the page (jobs stay in history); no UI test, web typecheck only.

## Source system auto-detect (Bot-004, 2026-12-01)

- The required "where does the file come from" select is gone from the upload step. After the file is parsed, `detectSourceSystem(headers, entity)` (contracts, `profiles/detect.ts`) guesses the system and the format step shows "This looks like a X file. Change?" with the select as the override. The user's choice always wins.
- Rule: only headers that exactly one vendor shows (from the profiles' sample or vendor-table headers, never documentation-only ones) count, generic words like Name or Type never count. A vendor is named only with two or more such headers and no hit from another vendor. One hit, a QuickBooks Online/Zoho Books overlap, or no hit gives "generic", and the page says it could not tell.
- Odoo is never auto-detected: no Odoo field names are confirmed, so it has no vendor-only headers. It stays available in the override.
- Not used: sheet names, file names, package manifest (no vendor document confirms a pattern there), and saved mapping templates (they stay a separate suggestion in the mapping step).
- Staged package jobs still use "generic". Tests: `profiles/detect.test.ts` (7 cases, synthetic header rows). No component test for the wizard line; verified by typecheck only.

## Phase 15 free-plan design (Bot-004, 2026-12-01)

- The owner chose not to pay for Workers Paid. `free-plan.md` records Cloudflare's current Free limits with sources and the design: the database job is the source of truth, the queue is a nudge, the cron sweep re-enqueues stalled or expired-message jobs and is capped by the day's queue operations.
- Code (offline): `free-plan-budget.ts` (`rowsForCpuBudget`, `SubrequestBudget`, `queueMessagesLeft`, `LOST_MESSAGE_AFTER_SECONDS`) and `runQueueSweep` with an optional `messagesLeftToday` that enqueues longest-waiting jobs first and reports `deferred`. Tests in `free-plan-budget.spec.ts`.
- Measured: `scripts/bench-data-exchange.ts`. Node timings on a build machine, not Workers, no database driver. Validating 200 rows peaks above 10 ms and a 2,000 row XLSX is at the limit alone, so today's batch sizes are too big for Free. Starting values are listed in `free-plan.md` and are NOT capacity claims.
- Not done: batch constants are unchanged, the Worker adapters, and the per-row write cost (needs a deployed Worker). Whether R2 asks for a card is unknown.

## Phase 14 part 6: check and import all staged package files (Bot-004, 2026-12-01)

- `package-chain.ts` (`runPackageChain`, injected API, 7 unit tests): for each staged job in dependency order it maps from the suggestion, saves the mapping, validates and, only when every row is valid, starts and runs the import.
- It stops, writing nothing for that job, at the first job that needs a person: a required field with no column, a match under 90 percent that is not confirmed, a mapping the server refuses, any rejected row, nothing valid, or an error. Later jobs stay staged and untouched because they may refer to earlier ones. A failing advance is retried three times with backoff, as the run screen does.
- The package page has a "Check and import all" button behind an explicit checkbox that says it writes real data. Results are listed per entity with a link to the job that stopped.
- Gaps: no component test (typecheck only); staged jobs still use source system "generic" (package files are Avuny's own format); a reload loses the on-page list of staged jobs (they remain in history).

## How-to for trying it by hand (Bot-004, 2026-12-01)

- `HOWTO.md`: click-by-click steps for export, CSV import, history and diagnostics, package import and opening balances, using the app's own English labels. It lists what is not available yet.
- Found while writing it: no screen or endpoint builds a migration package from the user's data, only the library and its tests (#302). The package import page therefore cannot be tried end to end with real exported data.
- Not verified by running the UI: the steps are written from the code and the English strings, not from a click-through.

## Phase 14 part 7: migration package export (Bot-004, 2026-12-01)

- `POST /organizations/{orgId}/data-exchange/packages/export` (`exportMigrationPackage`), body `{scope}` (MASTER_DATA, MASTER_AND_OPENING, FULL). Each entity is read with the caller's own export permission through the same reader as the sync export; the package builder (#302) writes the ZIP and manifest. Response is JSON with the ZIP as base64, the entities and row counts, and a `skipped` list (NOT_ALLOWED, NOT_SUPPORTED). Nothing is hidden.
- An entity above 2,000 rows fails the whole package (EXPORT_TOO_LARGE) rather than producing a silently incomplete one. Not done: large packages as a background job (needs the queue and R2).
- Button "Build and download package" at the bottom of the export page, en and ar strings. HOWTO.md updated.
- Tests: `package-export.service.spec.ts` (round trip through the package opener, skipped list, forbidden, too large, scope keys equal). No route int test and no component test.

## Opening stock for existing items (#140, #142)

- Owner's spec (2026-12-01): opening-balance reason on the same stock-movement engine, no separate path; each row has location, batch (quantity, unit cost, expiry) and an as-of date; Dr Inventory / Cr Opening Balance Equity (a seeded system account); reject rows where the item already has movements at that location; stamp the import job so retries do not double-post.
- Reused `postOpeningStock` (only an optional source id and reference added). No migration, no change to costing.
- The stock movement has no job column. The stamp is the source id (derived from job, item, location, batch, as-of date, quantity, unit and cost) plus the reference "import <job id>". An identical duplicate row in the same job is therefore treated as already posted; a conflicting duplicate is rejected by the location check.
- The accounting contract only takes source type `item_opening`, whose source id was the item id before. Existing-item postings use a derived id.
- Permission: guarded by `import:item` (alias) and `update:item` in the service.
- Not click-tested; the retry and location checks run against fakes here.

## Phase 15 part 3: queue consumer and cron handlers (Bot-004, 2026-12-01)

- `queue-worker.ts` (pure handlers with fakes), `worker-wiring.ts` (real wiring), `src/index.ts` exports `queue` and `scheduled`, `wrangler.jsonc` has the queue bindings, consumer and two crons. R2 not used (needs a credit card, owner declined for now); files stay in the database. Details and limits in `free-plan.md` section 7.
- Not deployed, not run on Cloudflare. Batch sizes are unchanged and still unmeasured on a Worker. The per-day queue counter is the next part.

## Phase 15 part 4: S3-compatible export storage (Bot-004, 2026-12-01)

- `s3-client.ts` (SigV4 on fetch and Web Crypto, signature checked against an independent computation), `createS3FileStore`, repository option `store`, settings `S3_*` in `config.ts`. Unset means the database, as before. Half configured logs an error and uses the database.
- In S3 mode the file size is summed while writing (no read-back), the file hash is empty, a file may have at most 40 chunks (`S3_MAX_CHUNKS_PER_FILE`), and the cleanup deletes at most 35 chunks per run. All for the free plan's 50 subrequests.
- Unit tests with a fake S3 only. Not tried against a real provider. See `storage.md`.

## Phase 15 part 5: per-day queue counter (Bot-004, 2026-12-01)

- Migration `0068_data_exchange_queue_usage` (journal was at 0067 when checked; 0067 was taken by another bot while this PR was open): table `data_exchange_queue_usage` (`day` date primary key, `messages`, `updated_at`), one row per UTC day for the whole platform. No data is changed in existing tables.
- `queue-usage.ts`: `createQueueUsage` (atomic upsert), `messagesLeftToday`, `countingSender`. The consumer counts the messages it sends; the sweep counts its sends with one write at the end and restarts at most `min(24, messages left today)` jobs.
- Unit tests with a fake counter (day rollover at UTC midnight, exhausted budget, failed count). Int test for the real upsert, including 10 concurrent adds.
- Not run on Cloudflare. Old day rows are not deleted yet (one tiny row per day).

## Phase 15 part 6: stock reconciliation for opening stock imports (#142, Bot-004, 2026-12-01)

Owner go: "yes" at 4:28 PM and 4:31 PM EET on 2026-12-01 (WhatsApp, after the offer to build it). No migration, no change to costing or posting code.

- New read only report: `GET /organizations/{orgId}/data-exchange/imports/{jobId}/stock-reconciliation` (`getStockReconciliation`). Per accepted row of an `item_opening_stock` job: file value (`computeLineValueMinor(quantity, cost, 0)`, the posting's own arithmetic) against the cost layer `received_value` of the posting, and file quantity against the movement line quantity. Tolerance: 1 minor unit per row. Reversed postings count as not posted.
- Quantity is compared only for base unit rows. Rows in another unit get the value check only and are counted as `quantityNotComparedRows`. Nothing is reported as matched that was not compared.
- Files: `stock-reconciliation.ts` (pure), `stock-reconciliation.service.ts`, `posted-stock-reader.ts` (read only SQL over stock movements, lines and cost layers), route, contract `StockReconciliationSchema`.
- Tests: 14 unit tests (tolerance, units, zero cost, unreadable value, listing cap, permissions, states) and an int test of the SQL on a real database (posting through the stock movement service, read back, org isolation).
- Docs fix: the opening stock "Unit cost" column was documented as major units. The code reads it as minor units (10 x 5 = 50 minor). HOWTO and PROGRESS corrected; whether the column should take major units is an open owner question and nothing was changed in behavior.
- Not done: a screen for the report, the `RECONCILIATION_MISMATCH` row code on the job summary, opening balances totals in the same report (preview already shows them), the trial balance and stock on hand reports in the package (stock on hand needs the costing side, Bot-003), a measured check on a real organization.

## Money in imports: major units (2026-12-01)
- Owner decision: a person types major currency units ("5" is 5.00, also "5.25", "125.75"). Storage and services stay in integer minor units. The import converts once, in `validateRow` after the mapping and before the descriptor check (`convertMoneyFields`, `majorToMinorText` in contracts `transforms/money.ts`), using the organization currency exponent (`currencyExponent` dependency).
- Fields marked `money` on the descriptors: opening stock `unitCost`, item `openingCost`, adjustment `unitCost` (rate: exact minor units per unit, up to 6 decimals), journal and opening balance `debit`/`credit`, order `unitPrice`, `discountAmount`, `documentTotal` (amount: integer minor units, half up). Rounding an amount shows the warning `IMPORT_MONEY_ROUNDED`. Item `sellingPrice` is a plain decimal in the item service and is not touched. Percent and bps fields are not money.
- Double conversion guard: a mapping rule with an explicit `toMinorUnits` step on a money field is not converted again. A rule with `toDecimal`, `scale`, `roundTo`, `abs` or `negate` is read as canonical dot decimal text.
- Compatibility: a mapping or template WITHOUT a `toMinorUnits` step whose file holds raw minor integers now means 100x more for 2-decimal currencies. Jobs validated before this change keep their stored values. Export CSV and XLSX already write major units; JSON keeps minor strings plus currency.
- Unit versioning (compatibility audit, owner request 2026-12-01): a mapping carries `format.moneyUnit` ("major" converts, "minor" keeps the value). The unit is never guessed from the numbers.
  - Persisted places that hold a mapping: saved templates and their versions (`mapping_templates`, `mapping_template_versions`, definition JSON) and `import_jobs.mapping`. Neither stores money values or defaults of its own for money columns unless `defaults` has one, only column mappings and steps. Rows already validated store converted minor values in the row input and are never touched.
  - A mapping WITHOUT `moneyUnit` is legacy. A job validated again with it reads money as before (minor, no conversion) and every money value gets the warning `IMPORT_MONEY_LEGACY_UNITS`, so a pending or failed job cannot change meaning silently. Rules with an explicit `toMinorUnits` step keep converting by themselves in every case.
  - Saving a mapping with a money column, no unit and no explicit `toMinorUnits` step is refused (`IMPORT_MAP_MONEY_UNIT_REQUIRED`). The wizard stamps "major" on new mappings. Applying a saved template that has money columns and no unit makes the wizard ask which unit the file holds (the wizard rebuilds rules from the picks, so old steps do not carry over). No template is rewritten automatically.
  - Currency: imports have no currency column. All amounts are in the organization currency, so its precision (0, 2 or 3 decimals) is the one used.
  - Not done: no real database was read; the audit is of the code paths. Templates are not migrated in bulk because their unit is unknown without the person.
- Tests: 7 contract tests for the converter, 5 validate tests (5, 125.75, JPY and KWD, no double conversion, canonical step, rounding warning, bad number).
- Not done: vendor profiles and saved templates were not scanned for missing `toMinorUnits` steps beyond the code; no screen text changed (the web wizard shows the descriptor labels).
## Phase 15 part 7: persisted reconciliation of opening stock imports, part A (#142, Bot-004, 2026-12-01)

Owner approval: 2026-12-01 6:11 PM. Reconciliation is a reusable accounting capability, not an import only report.

- Tables `reconciliation_runs` and `reconciliation_lines` (migration 0073). A run has a subject (`IMPORT_JOB`), a status and counts. Lines carry the check (`QUANTITY`, `VALUE`, `LEDGER`), the state, the item, warehouse and location, expected and posted values and a reason. Runs are append only: a new check adds a run, it never edits an old one. Mismatch and not verified lines are always stored; passed lines are capped at 500 per run (the count is kept in the run).
- States: `PASSED`, `MISMATCH`, `NOT_VERIFIED` (the data needed to check is missing, for example no journal mapping). A run is `MISMATCH` if any line mismatches, else `NOT_VERIFIED` if any line is not verified, else `PASSED` (`rollupReconciliation` in contracts).
- New routes: `POST /organizations/{orgId}/data-exchange/imports/{jobId}/reconciliation` (verify and store) and `GET` (latest stored run). Only `item_opening_stock` jobs.
- Checks: file quantity and value against the stock movement lines and cost layers, per item and warehouse, and the journal entry (`source_type` `item_opening`) against the mapped inventory asset (debit) and opening balance equity (credit) accounts. Source: Bot-003's answers on #117. A zero value posting has no journal entry, which is expected and not a mismatch.
- It never reverses, deletes or edits stock or journal entries. It writes only the two reconciliation tables.
- Not done: the job warning (`RECONCILIATION_MISMATCH`, part B), the web screen per item and warehouse (part C), Trial Balance and Stock on Hand reports (waiting for the costing foundation, owner instruction).
- Not tested: the full server type check could not run on the build machine (memory); CI is the first full type check. Int tests run in CI only.

## Phase 15 part 8: reconciliation warning on the import job (#142, Bot-004, 2026-12-02)

- `GET .../imports/{jobId}` (single job only) now carries optional `warnings` for `item_opening_stock` jobs, taken from the latest stored reconciliation run. `RECONCILIATION_MISMATCH` (severity warning, with run id, checked time and counts) when the run is MISMATCH. `RECONCILIATION_NOT_VERIFIED` (severity info) when it is NOT_VERIFIED. PASSED or no run: no warning. The job list does not carry warnings.
- A mismatch never changes the job status and never reverses or deletes anything. The warning only appears after a verification was run (POST reconciliation); nothing is verified automatically.
- Files: `reconciliation-warning.ts` (pure), `data-exchange.service.ts` getJob, contract `ImportJobDtoSchema.warnings`.
- Not done: the web screen per item and warehouse (part C). Not tested here: full server type check (memory), CI is the first one.

## Phase 15 part 9: reconciliation panel in the import wizard, part C (#142, Bot-004, 2026-12-02)

- New `reconciliation-panel.tsx` in the import wizard (shown on the done step of an `item_opening_stock` job with created rows): the latest stored run (GET), a "Verify now" button (POST), the state (Passed, Mismatch, Not verified), counts, checked time, and a table per row with item, warehouse, check, expected, posted and a plain reason. Mismatches first. A mismatch or not verified run shows the matching warning text. English and Arabic strings under `import.reconciliation`.
- Read only: no reverse, delete or fix action exists on this screen.
- Values are shown as stored (integer minor units for value, base units for quantity). Item and warehouse show a short id (full id on hover); names are not looked up yet.
- Not done: the panel is not on the import history page for old jobs, no item and warehouse names, no export of the result. Not tested: not click-tested in a browser, no screenshot taken; only the pure sort and truncation model has unit tests. The web type check runs in CI (the API client is generated there).

## Phase 15 part 10: item and warehouse names in the reconciliation panel (#142, Bot-004, 2026-12-02)

User approved 2026-12-02 7:38 AM ("Yes to all three").

- The run read (POST and GET reconciliation) adds optional `itemName` and `warehouseName` to each line, looked up read only by id for the organization at read time (`reconciliation-names.ts`). Names are not stored, so they follow later renames. If the lookup fails or an id is gone, the line keeps its id and the panel shows the short id.
- No migration. No writes. Never reverses or deletes.
- Not click-tested in a browser.
## Phase 15 part 11: reconciliation panel on the import history page (#142, Bot-004, 2026-12-02)

User approved 2026-12-02 7:38 AM ("Yes to all three").

- The job detail page of the import history shows the reconciliation panel for an `item_opening_stock` job that created rows and is finished (COMPLETED, COMPLETED_WITH_ERRORS, FAILED, CANCELLED): the stored result plus "Verify now". For an EXPIRED job it shows the stored result only, with no verify button, because its staged rows were deleted (the server refuses a new check then).
- Web only. No migration, no server change. Never reverses or deletes.
- Not click-tested in a browser. Only the show/verify decision (`reconciliationAvailability`) has unit tests.

## Phase 15 part 12: automatic reconciliation when the wizard finishes an opening stock job (#142, Bot-004, 2026-12-02)

User approved 2026-12-02 7:38 AM ("Yes to all three"), with the Workers free limits as a condition.

- When the import wizard reaches its done step for an `item_opening_stock` job that created rows, the reconciliation panel runs the check once by itself, as its own request, if nothing is stored yet and the job has at most 500 created rows (`RECONCILIATION_MAX_ROWS`, contracts). It never retries by itself and never changes or reverses anything.
- Free plan limits: the final advance request is not touched (ADVANCE_CHUNK is 25 because of the database call limit). The check is a separate request with a bounded cost: at most 3 row pages, 3 posted-data chunks and one insert transaction. Over 500 rows the server stores a NOT_VERIFIED run with reason `ROWS_OVER_LIMIT` (shown in the panel) instead of a partial or slow check, so a big job is never shown as passed. The same cap applies to the manual Verify now button.
- Not automatic: a job finished some other way (a future queue driver, a browser closed early) is not checked by itself. Its page shows "Not verified yet" and the Verify button. Server side automatic runs need the queue (owner creates it).
- Not measured: the real number of database calls and CPU time per check on the Workers free plan; the cap is a conservative estimate from the code, not a measurement. Not click-tested in a browser.

## Browser coverage (Playwright, Bot-004, 2026-12-02)

Run in CI against the real API and a real database. Files are synthetic and built in the specs. Web e2e on dev: 59 passed, 24 skipped (other modules), 0 failed at the last check, with one known flaky dashboard test that passes on retry. These are smoke and workflow tests, not complete coverage of import and export. Pure logic stays in the unit specs.

| Spec (apps/web/e2e/specs) | What it does |
|---|---|
| data-exchange.e2e.ts | Smoke: the import, export, history and package pages open |
| data-import.e2e.ts | Full units import through upload, preview, mapping, check and run |
| data-import-failures.e2e.ts | Wrong file type, header-only CSV, a rejected row skipped while the valid row imports, rejected-rows CSV |
| data-import-rejections.e2e.ts | An existing unit is skipped and not duplicated; an item with an unknown category is rejected |
| data-import-in-file-duplicate.e2e.ts | A unit listed twice in one file is created once |
| data-import-customers.e2e.ts, data-import-vendors.e2e.ts | Two-row party import (name, legal name, tax number), read back from the record |
| data-import-items.e2e.ts | Two-row items import, category and unit resolved by name |
| data-import-opening-stock-verify.e2e.ts | The import history page shows the stored reconciliation run for an opening stock job and Verify now re-checks it (pass) |
| data-import-opening-stock.e2e.ts | One-row opening stock import, reconciliation panel shows a pass |
| data-export.e2e.ts | Downloaded CSV, JSON, XLSX and migration package, content read back, no rows from another organization, outsider refused |
| data-export-options.e2e.ts | Chosen fields, semicolon delimiter, with and without a byte order mark |
| data-import-blank-cell.e2e.ts | On update, a blank cell keeps the old value and a filled cell updates it (vendors); a blank Name cell on a customer and a vendor update row matched by tax number keeps the existing name (#778) |
| data-import-history-filters.e2e.ts | History filters by data type, status and date range, plus (#951) the filters in the URL: a link and a reload keep them, clearing removes them, a bad value is ignored |
| history-filters-model.test.ts | (unit) URL search parsing and filter changes for the import history: valid combination, dropped bad values, page reset |
| data-import-items-update.e2e.ts | Update mode on items matched by SKU: price updates, a blank description cell keeps the old text; update-only rejects an unknown SKU, update-and-add creates it |
| data-import-warehouses-update.e2e.ts | Update mode on warehouses, matched by code, a blank cell keeping the old value |
| data-import-payment-terms-update.e2e.ts | Update mode on payment terms, matched by name, a blank days cell keeping the old value |
| data-import-item-categories-update.e2e.ts | Update mode on item categories, matched by name, a blank description cell keeping the old text |
| data-import-accounts-update.e2e.ts | Update mode on accounts, matched by code, blank name and description cells keeping the old values |
| data-import-units-update.e2e.ts | Update mode on units: a rename matched by symbol, a re-symbol matched by name, blank type cells on the update rows |
| data-import-items-opening-stock.e2e.ts | A new item imported with opening stock columns carries its stock afterwards (stock read back through the API; the reconciliation panel only covers the dedicated opening-stock import) |
| data-import-party-contacts.e2e.ts | Two customers imported with the contact columns (email, phone, address); the primary email, phone and address read back from the record |

Gaps, not covered and not claimed:
- Update-on-match: the import screen now has a mode (add new only, update existing only, update and add) for the types that have an update writer (units, customers, vendors, items, item categories, payment terms, accounts, warehouses). Playwright covers update only and update-and-add on vendors and on items (SKU match, price update, blank description kept). Blank cells: on update a blank cell leaves the existing value unchanged (`pickUpdatable`, unit tested; covered in a browser for vendors and items). Party update rows with a blank required cell (for example Name) keep the existing value too (#778, owner decision 2026-12-05): the party create schema carries contact refinements and has no partial form, so party update rows validate against the PATCH schema - every field optional, the exactly-one-primary contact refinement applied only to the collections the row supplies. Unit covered (`parties.spec.ts`: blank Name matched by tax number updates, a supplied contact cell still validates, a new UPSERT row still runs full create validation) and browser covered for customers and vendors (`data-import-blank-cell`). A column mapping with onEmpty set to a default still writes that default, since the default is a value the user chose. Blank cells are covered in a browser for vendors (`data-import-blank-cell`) and items (`data-import-items-update`). Customers are covered too (`data-import-customers-update`: update only and update-and-add, matched by display name, blank tax number kept). Item categories, payment terms, accounts, warehouses and units are covered (`data-import-item-categories-update`, `data-import-payment-terms-update`, `data-import-accounts-update`, `data-import-warehouses-update`, `data-import-units-update`). Units match by symbol (strong, case-sensitive) or name (weak) since the units slice: a rename or re-symbol row finds the record, where the composite symbol|name key could only no-op. Items with opening stock columns are covered (`data-import-items-opening-stock`: a new item imports with its stock, read back through the API). Not covered in a browser: a person click-test.
- Large export: the background job path for over 2,000 rows is not run in a browser (heavy and slow in CI).
- Reconciliation: only the passed case for one row. Mismatch and not-verified (over 500 rows) are covered by unit specs only, because a mismatch cannot be produced through the product.
- Ambiguous references, the history page panel, the package import side, opening balance and full package scopes. Contact columns of parties are covered (`data-import-party-contacts`).
- Not click-tested by a person in the real app. No real QuickBooks Online, Zoho Books or Odoo files. Nothing deployed.

- Brand names restored (owner decision 2026-12-03 3:25 PM EET, relayed by the coordinator): the import screen names the sources QuickBooks Online, Zoho Books and Odoo again. The internal ids stay `layout_1`, `layout_2`, `layout_3` (stored in the database and file names), so no new migration was needed. Docs use the brand names again.

- Import wizard step bar (2026-12-04, owner "All four" on the #479 list): the bar had 5 steps (File, Format, Preview, Mapping, Import) and now has 4 (File, Format, Mapping, Import). The read-only analysis (row count, column types, sample rows) that was its own "Preview" step now sits above the mapping, so nothing was removed from the flow, only one Continue click. The export wizard is a single form with no step bar. Which step the user counted as extra was not stated; Preview was chosen because it only showed information. Playwright specs updated for the missing click; not click-tested by a person.
- List refresh after import (2026-12-04, owner "All four" on the #479 list): the run step now marks all cached queries stale when an import run ends (finished or stopped), so an item table opened before the import shows the new rows without a reload. Cause by reading, not reproduced in a person's browser: the import wizard used API calls only and never touched the query cache, and lists stay fresh for 30 seconds by default. Playwright `data-import-refresh-lists` covers items (open table, import in the same session, row appears). Other entity lists use the same refresh but are not browser-tested.
- Optional name (2026-12-04, owner "All four" on the #479 list): the only name the import screens ask for is the name of a saved mapping template. It is now optional; left empty, the app saves it as "Import <entity> <date> <short id>" (`defaultTemplateName`, unit tested, Playwright `data-import-template-name`). Import jobs themselves have no user-entered name (history shows the file name), so nothing changes there. This reading of "import name" was a judgment call; not click-tested by a person.
- Items import with opening stock columns (2026-12-05): the item writer now parses the row with the create schema (`withSchemaDefaults`), so a file without a track-inventory column gets the schema default `isInventoryTracked: true` instead of an undefined that the item service refuses with ITEM_OPENING_STOCK_NOT_TRACKED. The same class of gap #744 closed for warehouses and payment terms; it only surfaced through the opening columns because plain item rows fall through to the database default. Playwright `data-import-items-opening-stock` covers it.
- Import history filters (2026-12-04, owner "All four" on the #479 list): the history table filters by data type, status and created date range, and "Clear filters". The server list endpoint already took `status` and `entity`; `createdFrom` and `createdTo` (ISO instants) are new. The screen sends local calendar days, start of the first to end of the last. Playwright `data-import-history-filters` covers one units import (data type, status, date range, clear). Not covered: a person click-test.
- Import history filters in the URL (2026-12-09, #951): the history filters and page now live in the URL search (`entity`, `status`, `from`, `to`, `page`), so a reload or a shared link keeps them. A malformed or unknown value (bad status, impossible date, end before start, bad page) is dropped and the list opens unfiltered; a filter change resets to page 1 and writes with `replace`. Parsing is a pure model (`history-filters-model.ts`) with unit tests, and Playwright `data-import-history-filters` gains a URL test. Not built: a "ran by" filter (needs the list endpoint to take a creator and a member picker; left for an owner call). Not run locally; not click-tested in EN and AR, RTL, light and dark, desktop and mobile.
- Export history filters (2026-12-05, same shape as the import history ones): the export history table filters by data type, status and created date range, and "Clear filters". The exports list endpoint took only page and pageSize before; it now takes `status`, `entity`, `createdFrom` and `createdTo` (ISO instants), and the repository applies them the way the import one does. Playwright `data-export-history-filters` covers one units export job (data type, status, date range, clear). Not covered: a person click-test.
- Export over the advance boundary (2026-12-05, test-only, Refs #142): real-DB integration test `export-large.int.test.ts` seeds 2,001 units (one past the 2,000-row advance limit), runs the job through the advance route, and asserts it took more than one advance step, the row count is exact, the checksum is present and the downloaded file holds a header plus every seeded row. The 5,000-row path was already covered with a fake repository in the unit spec; this closes the real-database gap at the page boundary. Not covered: browser click-through of a large export (the existing e2e exports a few rows).
- Large export through the screen (2026-12-05, test-only, Refs #142): Playwright `data-export-large.e2e.ts` seeds 2,001 units through the API and downloads the export through the screen. The wizard polls the job advances itself (2,000 rows per advance), and the downloaded CSV holds the header plus every seeded unit, first and last row checked. This closes the browser gap noted on the int test; a person click-test is still not claimed.
- AC17 cancel coverage (2026-12-05, test-only, Refs #142): real-DB integration test `import-cancel.int.test.ts` runs a 60-row import through the advance route (25-row chunks), cancels after the first chunk, and asserts the next advance is refused with IMPORT_INVALID_STATE and the 35 unprocessed rows stay staged. The state guard (`advanceImport` requires PROCESSING) already existed; this is the API-level proof. Not covered: a person click-test of cancel.
- AC10 stale-validation coverage (2026-12-05, test-only, Refs #142): real-DB integration test `import-stale.int.test.ts` starts a READY job whose mapping was bumped after validation and asserts `start` is refused with IMPORT_VALIDATION_STALE. The guard already existed; this is the API-level proof of the AC10 row.
- AC4 crash-idempotency coverage (2026-12-05, test-only, Refs #142): real-DB integration test `import-fault.int.test.ts` imports two payment-term rows with external ids, forces a crash (mocked `saveExecution` throw) after the writes committed but before the rows were marked DONE, expires the claim lease, and retries the advance. The retried rows are refused with IMPORT_DUPLICATE_EXTERNAL_ID (the external id recorded on the first pass) and exactly one record per row exists - no duplicates. The idempotency already existed; this is the API-level proof of the AC4 row.
- AC27 entity-lock coverage (2026-12-05, test-only, Refs #142): real-DB integration test `import-lock.int.test.ts` stages two unit jobs on the same entity (the lock_key), starts the first, and asserts the second is refused with IMPORT_LOCKED; after the first finishes, the second starts. The partial unique index on (org, lock_key) already enforced this; this is the API-level proof of the AC27 row.
- AC26 generic internal error (2026-12-05, Refs #142): the global `onError` no longer echoes `err.message` in the 500 response body - every unhandled failure returns `{ success: false, type: "server", code: "SERVER_ERROR", message: "Internal server error" }` and the full error stays in the server log only. This is the spec behavior (import.md error envelope), confirmed by Bot-001 on #479 (2026-12-05) as compliance work since the handler is shared by every module. Real-DB integration test `import-error.int.test.ts` forces an unexpected throw inside `advanceImport` and asserts the response is the generic envelope with no error detail or stack. Behavior change: API clients previously received the raw error message on a 500; they now receive the generic one. Not covered: browser click-through of a failure (not producible through the product).
- AC3 roundtrip coverage (2026-12-05, test-only, Refs #142): real-DB integration test `import-roundtrip.int.test.ts` exports an organization's units to CSV through the export job route, re-imports that file as a new job in UPSERT mode, and asserts every row matches an existing record (no CREATE, no REJECT), the run completes, and the organization's unit count is unchanged. The external id unique constraint part of AC3 is not covered. AC9's "preview counts no-change matches as UNCHANGED" is deliberately not asserted: the validate path never emits UNCHANGED today (a matched row is always UPDATE and the update service runs even when nothing changed), which contradicts import.md "Upsert update rules" ("a no-change update is counted as unchanged, not updated") - filed on #479 for an owner decision.
- AC6 permission-guard coverage (2026-12-05, test-only, Refs #142): real-DB integration test `import-permissions.int.test.ts` creates managed members with real role statements and asserts a member with `import:item` but no `create:item` is refused job creation with DATA_EXCHANGE_FORBIDDEN, a member with import + create can stage a CREATE_ONLY job but is refused UPSERT (which also needs `update:item`), and a member with all three passes. The guard sits at job creation, not per-row, so the TEST-PLAN row's "row failures FORBIDDEN" mechanism is noted as job-creation refusal.
- AC9 no-change updates count as UNCHANGED (2026-12-05, Refs #142): the import validate path now compares a matched UPDATE row's mapped updatable input against the existing record (`createExistingUpdatableValues`, keyed by natural and match keys); when nothing the write would touch differs, the row is UNCHANGED. Execution skips UNCHANGED rows entirely - no service call, no activity event, no `updated_at` bump, no external id recording - and counts them in the previously unused `unchanged_count` column, so the preview and the run summary agree. Rows matched only by external id stay UPDATE (the id is not a comparison key), as do rows whose stored value representations differ (string comparison: a doubtful row stays an update, which is the old behavior). Behavior change per the spec (import.md "Upsert update rules"), scoped with Bot-001 on #479. Covered by `import-roundtrip.int.test.ts`: export, re-import in UPSERT, every row UNCHANGED, summary counts agree. Not covered: the item money-field round trip; a person click-test.

## AC29 50,000-row export checksum (2026-12-06, test-only, Refs #142)
- Real-DB integration test in `export-large.int.test.ts`: seeds 50,000 units, runs the CSV export through its 2,000-row advance steps (25 advances plus the finalizing step), downloads the file and asserts the stored sha256 equals an independently computed hash of the served bytes (BOM restored; `res.text()` strips it), the header appears once and all 50,000 rows are present. Passes locally against Postgres; CI is the authority. AC29's "without exceeding Worker limits" part is not measured - no Cloudflare deployment exists.
