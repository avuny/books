# Import / export data platform: specification

Version 1.1, 2026-11-28 (owner decisions applied: per-entity import/export permissions, XLSX in the MVP, item SKU and barcode). Status: proposed. Depends on: all module services listed in entity-matrix.md, accounting, inventory-costing (for phase 9), module registry, role permissions.

## 1. Goals and non-goals

Goals
- Move data in and out of the ERP safely: master data, draft documents, opening balances, and read-only exports of everything that is reportable.
- One mapping engine, one validation pipeline, one job model, shared by import and export.
- Repeatable: saved templates, external ids, idempotent retry.
- Compatible with QuickBooks Online, Zoho Books and Odoo files, claimed only where verified (interoperability.md).

Non-goals (first release)
- Direct API integrations and sync (OAuth, webhooks, incremental sync).
- Importing posted invoices, bills, payments, stock movements, cost layers (blocked by domain rules, see ANALYSIS.md G6).
- Multi-currency conversion, serial numbers, tax rate master.
- Undo of a completed import (only compensating actions the domain already offers, such as cancel or reverse).

## 2. Decisions (D#)

| # | Decision | Why |
|---|---|---|
| D1 | Imports call module services, never tables. | Keeps permissions, numbering, costing and accounting rules. |
| D2 | A shared entity descriptor registry in `packages/contracts/src/data-exchange/entities/` describes every entity once. Import, export, mapping UI and profiles read it. | One place to add an entity; no duplicated field lists. |
| D3 | Row validation reuses the existing `Create*Schema` / `Update*Schema` contract schemas plus a read-only domain pre-check. The real service call is the final authority. | Reuse validation, never fork it. |
| D4 | Parse files in the browser in the first release; the server receives JSON rows (capped) and stages them in Postgres. | Worker CPU and subrequest limits (1102 history). No file storage exists. |
| D5 | Execute in chunks. One chunk per request, claimed with `FOR UPDATE SKIP LOCKED` and a lease. Drivers: client advance loop, `scheduleBackground` continuation, later queues. | Works today with zero new infrastructure; survives tab close through continuation and resume. |
| D6 | One database transaction per row for master data, one per document (header plus lines) for documents. The row status and external id are written in the same transaction as the domain write. | Idempotent retry, no half-created records. |
| D7 | Mapping templates and value maps are data in the DB (org scoped); compatibility profiles for QuickBooks Online, Zoho Books and Odoo are versioned code in contracts, tested with fixtures. | Profiles must be reviewed and tested like code; user templates must be editable. |
| D8 | External ids live in `external_identifiers (org, entity, source_system, external_id) -> internal id`. | No external id column exists on any record. |
| D9 | Ambiguous or missing references never auto-resolve. They block the row until the user maps them or the template says create-missing for that entity. | Never silently select an ambiguous reference. |
| D10 | Documents import as DRAFT only. Posting, confirming and receiving stay explicit user actions in the app, or a later opt-in step per entity. | Financial and stock side effects must not hide inside a file load. |
| D11 | Opening balances use the existing opening workflows (`postOpeningBalances`, item opening stock), not a generic journal import. | They already handle accounting plus stock. |
| D12 | Permissions use the existing per-entity pattern: new actions `import` and `export` on each importable module (`import:item`, `export:item`, ...). No new permission modules. Every row also needs the entity's own `create` or `update` permission, checked by the service as the importing user. Owner decision 2026-11-28. | UI hiding is never security. |
| D13 | Exports run as the requesting user, read through the entity's read path (never raw table dumps), and omit fields the user cannot see. | Tenant isolation and permission safety. |
| D14 | Large file support (server side parse, R2, Queues) is phase 15 and needs owner steps in Cloudflare. | Current token is read-only; no bindings exist. |

## 3. Business rules (R#)

Import
- R1 Every import job belongs to one org, one user, one entity (or one ordered package of entities).
- R2 A job never executes before a successful validation of its current mapping version. Changing the mapping invalidates validation.
- R3 Row numbers in reports are the 1-based row numbers of the original file (header row = 1).
- R4 Empty cell vs missing column: a missing column means "do not touch" on update. An empty cell means "set to null" only if the field is nullable and the template says so (default: ignore empty on update, store null on create).
- R5 Updates may change only fields in the descriptor's `updatable` list. System generated, status, number, accounting and costing fields are never updatable by import.
- R6 Duplicate detection runs in four scopes: within the file, against existing records, against records created earlier in the same job, against previous jobs (external id table).
- R7 Modes: CREATE_ONLY, UPDATE_ONLY, UPSERT, SKIP_EXISTING, STOP_ON_DUPLICATE. Error policy: STRICT (any invalid row blocks the job) or PARTIAL (invalid rows are rejected, valid rows run).
- R8 STRICT is the default for documents and opening balances. PARTIAL is the default for master data.
- R9 A document import maps header and lines from one or many rows (grouped by a document key); one invalid line rejects the whole document.
- R10 Retry never re-creates a record: before executing a row, the runner checks the row status and the external id table inside the row transaction.
- R11 Job lifecycle: UPLOADED, ANALYZED, MAPPED, VALIDATING, READY, PROCESSING, then one of COMPLETED, COMPLETED_WITH_ERRORS, FAILED, CANCELLED; EXPIRED for abandoned jobs. Transitions are listed in import.md section 10.
- R12 One active executing job per (org, entity) by default; concurrent jobs on different entities are allowed unless the descriptor declares a lock group (for example items and opening stock).
- R13 Cancel stops claiming new chunks; rows already done stay done.
- R14 Staging data expires 7 days after the last activity (configurable), results summary lives 90 days, error files 30 days.
- R15 Authorization is re-checked at execution time per chunk, as the job owner. If the user lost permission, the job pauses with PERMISSION_REVOKED.

References
- R16 Matching strategies per reference field are configurable in this order: external id, unique code, exact name (case-insensitive, trimmed), composite key.
- R17 More than one match is AMBIGUOUS and blocks the row. Zero matches is MISSING and blocks the row unless create-missing is enabled for that entity and that entity supports create.
- R18 References to records created earlier in the same job resolve by job-local registry (external id or key from the file) before the database.
- R19 Dependency order for packages: units, unit collections, item categories, payment terms, accounts, warehouses, locations, parties, items, opening stock, opening balances, then drafts (sales orders, purchase orders), in that order. Circular references (account parent, category parent, location parent) are resolved by topological order inside the entity, and a cycle is a file error.
- R20 Currency: a row currency must equal the organization currency, or be blank. Anything else is a blocking warning CURRENCY_NOT_SUPPORTED.

Mapping and transforms
- R21 Mapping rules are pure functions over a source row: no network, no clock, no randomness. The same mapping runs in the browser preview and on the server and must give identical output (shared code in contracts).
- R22 Money is parsed to integer minor units with exact decimal arithmetic (no floats). The currency minor-unit exponent comes from the org currency. Rounding mode is half up and is shown in the preview.
- R23 Dates are normalized to ISO `YYYY-MM-DD`. Ambiguous formats (01/02/2026) require an explicit format in the template; auto detect only proposes.
- R24 Unknown enum values never map silently. They need an entry in the value map.
- R25 Every transform step is recorded in the preview so the user sees before and after.

Export
- R26 Exports read through the entity read path with the user's permissions and org scope. A forbidden field is omitted and listed in the manifest.
- R27 One-to-many data is exported flat (one row per child, parent fields repeated) for CSV, as separate sheets for XLSX, nested for JSON. Every file carries stable ids so rows can be re-joined.
- R28 Spreadsheet formula injection: any text cell starting with `=`, `+`, `-`, `@`, tab or carriage return is prefixed with an apostrophe for CSV and XLSX (not JSON).
- R29 CSV default: UTF-8 with BOM off, comma delimiter, `\r\n`, quoted when needed, ISO dates, plain decimals with a dot, empty string for null. Excel-friendly variant: BOM on, optional semicolon. Both are selectable.
- R30 Exports of more than 2,000 rows run as jobs. Download links require authentication and expire (default 24 hours).

Interoperability
- R31 A profile states `supportLevel` per entity: FULL, PARTIAL, BEST_EFFORT, UNSUPPORTED, plus the product version it was verified against and the date.
- R32 Data the target cannot represent is reported in the manifest or warnings. It is never dropped silently.
- R33 No claim of "importable into X" without a fixture file proving a successful import round trip described in TEST-PLAN.md.

Security
- R34 Backend enforces permissions on every endpoint and every row. Job ownership: a user sees their own jobs; holders of `import:<entity>` or `export:<entity>` also see the org jobs of that entity.
- R35 Input limits (rows, columns, cell length, payload size) are enforced on the server, not only in the browser.
- R36 No raw error text from the database or stack traces in reports. Error codes plus localized messages only.
- R37 Audit: every job start, cancel, completion and download writes an activity log event. Row level audit is the module's own event (the service writes it as for a manual create).
- R38 Sensitive fields (cost price, tax number, bank and contact data) need their own export field permission flag in the descriptor.
- R39 Templates can hold no secrets and no personal data samples (samples are not stored).
- R40 Staging rows are deleted by retention cleanup; the cleanup is idempotent and runs on a schedule or at the start of any job for that org.

## 4. Acceptance criteria (AC#)

Each maps to tests in [TEST-PLAN.md](./TEST-PLAN.md).

- AC1 A 1,000 row item CSV imports in under 10 minutes of wall time with no request over the CPU and subrequest budget, and the result counts add up to the row count.
- AC2 A row that fails validation never reaches a service call and appears in the rejected file with row number, code and message.
- AC3 Re-running the same completed job creates no duplicate records (idempotent).
- AC4 A crash between claim and finish leaves no record without a DONE row and no DONE row without a record.
- AC5 Ambiguous party names block the row; the user can resolve by mapping and the job proceeds.
- AC6 A user without `create:item` cannot create items through import even with `import:item`.
- AC7 Export contains only rows of the caller's org and only fields the caller may read.
- AC8 CSV and XLSX cells that start with a formula character are neutralized.
- AC9 Round trip: export items to CSV, import the same file in UPSERT mode: zero changes reported.
- AC10 Changing a mapping after validation forces revalidation before the job can start.
- AC11 A saved template reapplies to a new file with the same headers and gives the same mapping.
- AC12 Updating an existing record by import cannot change status, number, accounting or costing fields.
- AC13 Dates and decimals in ambiguous formats are never guessed without confirmation.
- AC14 Draft sales orders import with lines grouped by document key; one bad line rejects the whole document.
- AC15 No import path posts, confirms or receives a document in the MVP.
- AC16 Opening balances import posts through `postOpeningBalances` and the job fails whole if debits and credits differ.
- AC17 Cancel stops processing within one chunk.
- AC18 Staging data older than the retention window is removed and its job shows EXPIRED.
- AC19 A QuickBooks Online chart of accounts sample file imports with the QuickBooks Online profile and a correct type mapping for every row of the fixture.
- AC20 A Zoho Books items sample and an Odoo partners sample import with their profiles (fixtures checked in).
- AC21 A migration package ZIP contains a manifest with entity order, row counts, omitted records and a checksum per file.
- AC22 Every unsupported or lossy mapping in a profile appears in the preview as a warning.
- AC23 Job history shows who ran what, when, with counts, and respects visibility rules.
- AC24 Download of an export requires auth, belongs to the same org and expires.
- AC25 All new UI strings exist in en and ar with parity, and screens work in RTL.
- AC26 No import or export endpoint returns a stack trace or database message.
- AC27 Concurrent jobs on the same entity are refused with a clear code (R12).
- AC28 Permission revoked mid-job pauses the job (R15).
- AC29 Large export (50,000 rows CSV) completes as a job without exceeding Worker limits and downloads intact (checksum matches).
- AC30 Documentation per phase is updated in PROGRESS.md and the registry row in docs/features/REGISTRY.md.

## 5. Decisions to preserve

D1, D4, D6, D9, D10. Changing any of them needs a note in docs/proposals/ and Bot-001 review.
