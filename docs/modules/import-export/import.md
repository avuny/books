# Import specification

Rules are in SPEC.md (R1 to R25, R34 to R40). Architecture in architecture.md. Mapping in field-mapping.md. Tables and endpoints in data-and-api.md.

## 1. Sources and formats

| Source | How it arrives | Mechanism | Phase |
|---|---|---|---|
| Generic CSV, TSV | File picked in the browser | Generic profile plus user mapping and template | 2 to 4 |
| XLSX | File picked in the browser, sheet chosen | Same pipeline after sheet to rows conversion | 2 |
| JSON | Array of objects, or package manifest | Same pipeline, nested lines allowed | 8 |
| QuickBooks Online | Online CSV/XLSX per list, Desktop IIF lists | Source profile plus IIF adapter | 11 |
| Zoho Books | CSV, TSV, XLS (convert to XLSX or CSV), module exports and backup CSVs | Source profile | 12 |
| Odoo | CSV or XLSX with External ID (`id`), `/id` columns | Source profile plus one2many row adapter | 13 |
| Direct APIs | none | Not in scope. Evaluate after phase 14 (OAuth, rate limits, incremental sync are separate projects). | later |

Approach: reusable transformation pipeline (shared engine) + source profiles (data) + small adapters only where the file structure differs (IIF multi-line records, Odoo one2many rows). Mapping templates cover the user level. Reason: most differences are names, formats and value maps, which are data. Code adapters multiply test cost.

## 2. Wizard (web feature `data-exchange-module/import`)

Uses `blocks/multi-step`. State is kept server side in the job, so a refresh resumes at the current step (`GET /imports/{id}`).

| Step | Screen and interaction | Backend | Blocking states |
|---|---|---|---|
| 1 Entity | Cards grouped by class with labels, dependency hints ("import categories first"), link to download a template file (CSV with headers and one example row). Shows only entities the user may create. | `GET /data-exchange/entities` (permission filtered) | none available |
| 2 Upload | Drop zone, accepts `.csv .tsv .txt` (later `.xlsx`, `.json`, `.iif`). Browser computes SHA-256, size, row count. Limits shown. | `POST /imports` creates the job (UPLOADED) with file metadata | file over limit, empty, binary, unsupported type |
| 3 Format | Detected encoding, delimiter, header row, quote char, decimal and date hints shown and editable. For XLSX: sheet select and header row. | none, browser; result sent as `ParseSettings` with the rows | cannot decode |
| 4 Source | Source profile picker: Generic, QuickBooks Online, Zoho Books, Odoo, or a saved template. Auto suggestion from headers (profile fingerprints). | `PUT /imports/{id}/source` | none |
| 5 Preview | First 20 rows, column types guessed, header list, empty column warning, duplicate headers flagged. | rows pages sent (`POST /imports/{id}/rows`), job ANALYZED | duplicate header names need rename |
| 6 Mapping | See section 4. Auto map with confidence, manual searchable dropdowns, skip column, required fields listed first. | `PUT /imports/{id}/mapping` | required field unmapped |
| 7 Transform and defaults | Per field: transform pipeline (field-mapping.md), static default, date and number formats, value maps. Live before/after on sample rows. | none (shared engine in browser), saved with mapping | transform error on sample |
| 8 References | Table of every reference field: strategy chooser, count matched, ambiguous, missing; resolve ambiguous and missing by choosing a record, mapping a value, or enabling create-missing (if supported). | `POST /imports/{id}/resolve-preview`, `PUT /imports/{id}/reference-maps` | ambiguous or missing without decision |
| 9 Behavior | Mode (R7), error policy (R8), update field set (checkboxes from `updatable`), blank handling (R4), dry run toggle default on. | `PUT /imports/{id}/options` | invalid combination (for example UPDATE_ONLY with create-missing) |
| 10 Validate | Run validation (VALIDATING), progress bar, results by layer. | `POST /imports/{id}/validate` | none (shows errors) |
| 11 Review | Counts and samples (section 7). User can go back to steps 6 to 9 and revalidate without re-uploading. | `GET /imports/{id}/preview` | STRICT with errors: confirm disabled |
| 12 Confirm | Summary sentence plus checkbox "I understand imports cannot be undone" (opening balances: second checkbox naming the date and totals). | `POST /imports/{id}/start` with idempotency key | validation stale (R2) |
| 13 Progress | Counters, current chunk, ETA, pause/cancel, "keep this page open for faster processing". Drives `advance` (architecture 4). | `POST /imports/{id}/advance`, `/cancel` | stalled banner with Resume |
| 14 Summary | Totals, duration, created and updated links, warnings, download buttons (section 9). | `GET /imports/{id}/results` | none |

Every step has loading, empty and error states, uses logical CSS properties for RTL, strings in `data_exchange` namespace en and ar, `aria-busy` skeletons, buttons with `loading` on their own mutation.

## 3. Detection details

- Encoding: BOM check, then UTF-8 validity, then fall back to the user chosen set. The preview shows decoded text so mojibake is visible. Arabic text decoded as Windows-1252 is the common failure, so the wizard offers Windows-1256 as one click.
- Delimiter: count candidates across the first 20 lines; require a consistent column count; ties go to the user.
- Header row: first row is header unless more than 60 percent of its cells parse as numbers or dates; user can override. QuickBooks Online drops the first row without a header (verified, QB common questions), so a header is always required here.
- Types per column: sample 200 non-empty cells. Infer integer, decimal (note separators), date (candidate formats listed with counts), boolean, enum-like (few distinct values). Inference only proposes (R23).
- BOM, trailing empty lines, trailing empty columns, and Excel's `="0123"` text forcing are normalized and counted in a warnings list.

## 4. Mapping step behavior

Defined in field-mapping.md. Summary: each destination field shows required badge, type, and the mapped source column; each source column shows sample values and its destination. A destination can have one source (or a combine/split transform); a source can feed several destinations only through transforms. Incompatible type pairs are disabled with a reason. Confidence levels: exact 100, alias 90, profile name 95, fuzzy 60 to 80, type-only 40. Anything under 90 needs a click to confirm.

## 5. Layered validation (R-mapped)

Layer, where it runs, blocking:

| # | Layer | Examples (error code) | Level |
|---|---|---|---|
| 1 | File | too many rows (`IMPORT_FILE_TOO_LARGE`), empty (`IMPORT_FILE_EMPTY`), duplicate headers (`IMPORT_HEADER_DUPLICATE`) | file, blocking |
| 2 | Format | row with extra or missing cells (`IMPORT_ROW_SHAPE`), unterminated quote | row, blocking per row |
| 3 | Header | required header missing in profile (`IMPORT_HEADER_MISSING`) | file, blocking |
| 4 | Mapping | required field unmapped (`IMPORT_MAPPING_REQUIRED_FIELD`), two sources one target | file, blocking |
| 5 | Field | contract schema field errors (`IMPORT_FIELD_INVALID` with field and zod code) | row, blocking |
| 6 | Type | not a number, bad date (`IMPORT_VALUE_NOT_NUMBER`, `IMPORT_VALUE_NOT_DATE`) | row, blocking |
| 7 | Required | empty required value (`IMPORT_VALUE_REQUIRED`) | row, blocking |
| 8 | Reference | missing, ambiguous (`IMPORT_REF_MISSING`, `IMPORT_REF_AMBIGUOUS`) | row, blocking |
| 9 | Duplicate | in file, in db, created in job (`IMPORT_DUPLICATE_IN_FILE`, `IMPORT_DUPLICATE_EXISTING`) | row, depends on mode |
| 10 | Business | read-only domain pre-checks: closed period, inactive item, unit not in item's collection, location not stockable (`IMPORT_RULE_*` mapping the module error code) | row, blocking |
| 11 | Cross record | document totals, debit equals credit across a journal group, parent before child, unique within group (`IMPORT_GROUP_UNBALANCED`, `IMPORT_PARENT_CYCLE`) | group, blocking |
| 12 | Permission | user lacks create or update permission for the entity (`IMPORT_FORBIDDEN`) | file, blocking |

Warnings (non-blocking, shown, counted): value trimmed, value truncated never (truncation is an error), unmapped optional columns, unsupported source field dropped (R32), currency blank assumed org currency, date format assumed from template, name match used instead of external id, rounding applied.
Each issue record: `{ rowNo, fileRowNo, field, code, severity, message (localized), params, technical? }`. `technical` carries a safe diagnostic (zod path, constraint name) and is shown only to users with `manage`. Messages must name the field and the value in plain words ("Row 14: Unit 'kgs' does not exist. Map it to an existing unit or add it.").
Correction loop: download the rejected file (section 9) which has the original columns plus `error_code`, `error_message`, fix and import it again as a new job (the template reapplies by header). Mapping corrections do not need a new upload (revalidate, R2).
The business layer reuses services by calling a read-only `precheck` function in the adapter that uses repository reads and the module's pure rule functions (for example `*.rules.ts`). It must not duplicate rules: import the rule function; if the rule is only inside the service, move it to a `*.rules.ts` function in a small refactor PR first (phase 0 list).

Money columns (marked `money` on the descriptor) are typed in major currency units and converted to minor units at this boundary with the organization currency precision. An explicit `toMinorUnits` step in the mapping is not converted again. See PROGRESS.md "Money in imports".

## 6. Duplicate detection and modes

Scopes: in file (key repeated), existing (natural key or external id exists), in job (key created earlier in this job), previous jobs (external id table has the same `(source_system, external_id)` for another job: warns "already imported on <date> by job X").
Matching keys per entity are in entity-matrix.md. Composite examples: location `(warehouse code, location path)`, party `(role set, tax number)` only when tax number present, category `(parent path, name)`.
Mode behavior on a row whose key exists:

| Mode | Existing found | Not found |
|---|---|---|
| CREATE_ONLY | row rejected (DUPLICATE_EXISTING) | create |
| UPDATE_ONLY | update | row rejected (NOT_FOUND) |
| UPSERT | update allowed fields | create |
| SKIP_EXISTING | row skipped, counted | create |
| STOP_ON_DUPLICATE | job blocked at validation | create |

Upsert update rules: only fields in `updatable` and only those the user ticked in step 9 and that are mapped. Unmapped fields are untouched. A no-change update is counted as "unchanged", not "updated". Update calls the module `update` service as the user; the service decides what state allows (for example an item with stock refuses valuation method change).

## 7. Preview and staging

Staging: `import_rows` stores each source row, the transformed input, the resolution result (record id or create), the planned action (CREATE, UPDATE, SKIP, UNCHANGED, REJECT) and issues. Validation fills these; execution reads them.
The preview shows: total rows, valid, invalid, per action counts, warnings by code, unresolved references, potential duplicates, 20 sample transformed records (before and after), and an "estimated effects" list per entity (for example "will create 120 items, 3 categories (missing, create-missing on), 0 stock movements").
Revalidate without re-upload: the rows are staged, so changing mapping or options reruns layers 4 to 12 on staged source rows (server, chunked). Mapping versions: `mapping_version` increments; `validated_mapping_version` must equal it to start (R2).
Retention and security: R14, R40. Staged rows are visible only to the job owner and holders of `import:<entity>`. Staging is deleted when the job reaches a final state plus 7 days, or on expiry.
Resource management: MVP caps 5,000 rows, 200 columns, 10,000 characters per cell, 5 MB payload; per org at most 3 open (non final) jobs.

## 8. Transactional integrity (documents, inventory, accounting)

- D1, D6, D10: call services, one transaction per document, DRAFT only.
- Sales and purchase orders: adapter groups rows by document key, builds `CreateSalesOrderInput` (lines max 500), calls `salesOrderService.create(actor, org, input)`. Totals, tax and discounts are computed by the service from unit price, discounts and `taxRateBps`; the file's totals are compared and a mismatch above rounding tolerance (1 minor unit per line) is a warning `IMPORT_TOTAL_MISMATCH`, never overwritten. Account and tax mapping: tax code to bps through the template value map; account mapping is not needed for drafts (posting uses account mappings).
- Posting is not allowed in the MVP. A later opt-in "confirm after import" per document entity (phase 9) calls the module confirm service, runs in its own chunk, and its failure leaves the draft intact and is reported separately.
- Inventory: stock changes only through opening stock rows (item service with cost) and, in phase 9, adjustment drafts. No quantity update. Locations must be stockable. Batches in opening stock follow `BatchSpec`. Costing method comes from the item; the import never sets cost layers directly.
- Opening balances: `postOpeningBalances` posts one balanced entry. Validate that the sum of debits equals credits across the whole file (layer 11) and that every account allows posting. This is all-or-nothing (STRICT forced).
- Dependency ordering inside a package: R19. Package jobs hold one child job per entity, executed in order; a failed STRICT child blocks the next children (`BLOCKED_BY_DEPENDENCY`).
- Failure isolation: a failed row never rolls back earlier rows (PARTIAL). In STRICT mode validation must pass entirely first; a runtime failure after validation (for example a concurrent change) fails that row, marks the job COMPLETED_WITH_ERRORS, and lists compensation options: since nothing was posted, created drafts can be cancelled or deleted using the normal screens. The summary offers a "created records" CSV for that purpose.
- Rollback limits: an import cannot be undone as a whole. Compensation is per entity: delete draft documents, deactivate master data. Opening balances can be reversed through `reverseJournalEntry`. This is stated on the confirm step.
- Reconciliation: after a job, the summary shows counts per entity created, updated, skipped, rejected, equal to rows total; for opening balances, total debits and credits and the journal number; for opening stock, quantity and value totals compared with the file totals. A mismatch is flagged `RECONCILIATION_MISMATCH`. Built for opening stock as a read only report per job (see HOWTO and PROGRESS phase 15 part 6); the flag on the job summary and the screen are not built.

## 9. Results and error reports

Summary fields: job id, entity, mode, policy, file name, started, finished, duration, totals (rows, created, updated, unchanged, skipped, failed), warnings count, links to created records (entity route plus id), per-row results.
Per-row result: `fileRowNo`, action, status, record id and number (for documents), issues.
Downloads (authorized, org scoped, expiring): (a) rejected rows CSV: original columns + `error_code`, `error_message`, `field`; same encoding and delimiter as the upload so it re-imports; (b) full results CSV: every row with action and record reference; (c) warnings CSV. Generated on demand from staged rows (while retained) and cached as export files for 30 days.
Technical ids: each issue has a stable `code`; each failed row stores `traceId` (the request id of the advance call) so support can find the log line.

## 10. Lifecycle

States and allowed transitions (server enforces, 409 `IMPORT_INVALID_STATE` otherwise):

```
UPLOADED -> ANALYZED -> MAPPED -> VALIDATING -> READY -> PROCESSING -> COMPLETED
                ^          ^          |  ^         |          |        COMPLETED_WITH_ERRORS
                |          +----------+  +---------+          |        FAILED
                +--- back to MAPPED on mapping or option change +-----> PAUSED -> PROCESSING
any non final state -> CANCELLED ; UPLOADED..READY after retention -> EXPIRED
```

- VALIDATING and PROCESSING are resumable: state lives in rows. A job with no advance for 5 minutes shows stalled and can be resumed by its owner.
- FAILED is only for job level failures (permission revoked, database unavailable for N attempts, internal error). Row failures give COMPLETED_WITH_ERRORS.
- Retry of failed rows: owner can start a retry that moves FAILED and RETRY-eligible rows back to PENDING (not DONE rows), max 3 attempts per row. DONE rows are never touched (R10).

## 11. Reliability

- Idempotency: `POST /imports` takes an `Idempotency-Key` header stored on the job (unique per org and key). Same file hash plus entity plus mapping within 24 hours triggers a warning "this file was already imported by job X" and requires an explicit "import again".
- Duplicate submission of `start` and `advance` is safe: `start` is a state transition guarded by compare-and-set; `advance` claims rows with SKIP LOCKED so two callers split work, never repeat it.
- Crash recovery: an expired lease makes CLAIMED rows reclaimable. Before re-running a reclaimed row, the runner looks for an external id or result reference of that row. If the domain record exists but the row is not DONE (cannot happen with D6 on real transactions, possible on HTTP driver fallback), the row is marked DONE with the found reference and flagged `RECOVERED`.
- Failed batch handling: a chunk-level exception (not row-level) releases the claim, increments `job.errorCount`, backs off (client waits 2, 4, 8 seconds), and after 5 consecutive chunk exceptions the job moves to PAUSED with `lastError` (a safe code).
- Audit: job events in the activity log (started, paused, cancelled, completed); module events for each created record are written by the services as usual, so the audit trail shows the import user and the originating job id in event metadata when the service supports a `meta` argument (phase 4 refactor if not).
