# Export specification

Rules R26 to R30, R34, R38 in SPEC.md. Export is its own pipeline, not the reverse of import. Same descriptors, mapping engine, profiles and job table family.

## 1. Formats and serialization

| Format | Use | Phase | Notes |
|---|---|---|---|
| CSV | simple tables, compatibility, import into other systems | 5 | R29 defaults. Options: delimiter (comma, semicolon, tab), BOM on or off, line ending, quote all or minimal. |
| JSON | integrations, nested documents | 5 | UTF-8, array of objects (`application/json`), or NDJSON for jobs over 2,000 rows. Money as strings in minor units plus a `currency` field; quantities as decimal strings; dates ISO 8601. |
| XLSX | business readers, multiple sheets | 5 (single sheet), 10 (multi-sheet) | One sheet per entity or per header and lines. Real date and number cell types. Header row frozen. Max 1,048,576 rows per sheet; split at 1,000,000 and say so in the manifest. |
| ZIP | migration packages | 14 | Manifest plus one file per entity. |
| PDF or print | not an export format here (reports own it) | none | |

Serialization rules shared by all formats (configurable, defaults in bold):
- Encoding **UTF-8**. Null: **empty** for CSV and XLSX, `null` for JSON. Booleans: **true/false** (options: 1/0, yes/no, localized).
- Dates **ISO `YYYY-MM-DD`**; datetimes ISO with UTC offset, converted to the organization time zone unless "UTC" is chosen. Options: `DD/MM/YYYY`, `MM/DD/YYYY`, `YYYY/MM/DD`.
- Decimals: **plain with dot, no thousands separator**. Option: comma decimal. Precision: quantities up to 6 dp as stored; money in **major units with the currency exponent** for CSV and XLSX (readable) and minor units in JSON. Option to export minor units in CSV. Never format money through floats; use the exact decimal formatter in contracts.
- Enums: **raw value** (`POSTED`) or label (localized en or ar) or a destination value map.
- Arabic text and right-to-left content are exported as is; the file contains no bidi control characters added by us.
- Formula injection (R28): leading `= + - @`, tab, CR in text cells get a leading apostrophe in CSV and XLSX. Numeric cells that are real numbers stay numbers. Documented caveat: re-import strips the apostrophe only for the template option "unescape formulas".

## 2. Wizard (web feature `data-exchange-module/export`)

| Step | Interaction | Backend |
|---|---|---|
| 1 Entity | Pick entity (only those where the user holds `export:<entity>` and `read:<entity>`). Also reachable as an "Export" button from each list screen that preselects the entity and the current filters. | `GET /data-exchange/entities` |
| 2 Format | CSV, XLSX, JSON, ZIP package (phase 14). Short guidance per format. | none |
| 3 Destination | Generic (our field names), or a profile: QuickBooks Online, Zoho Books, Odoo (versions listed, support level badge FULL, PARTIAL, BEST_EFFORT). Picking a profile pre-sets columns, names and value maps and shows limits and omitted data. | `GET /data-exchange/profiles` |
| 4 Scope and filters | All authorized records, selected records (ids from the list), filter set (entity filters from the descriptor: date range, status, party, warehouse, location, active flag, category), saved filters. Shows live count. | `POST /exports/count` |
| 5 Fields | Checkbox tree of fields and related fields (see section 4), drag to reorder, rename header, readable vs technical names toggle, include external ids, include internal ids (only if the user has `manage` on export). Default sets: Minimal, Standard, Everything allowed. Forbidden fields are not listed. | descriptor |
| 6 Related data | One-to-many layout choice per format (section 4), nested depth (1 by default). | descriptor |
| 7 Formatting | Dates, decimals, booleans, enums, null, units, timezone. | none |
| 8 Preview | First 20 rows exactly as the file will look, header included, with warnings (omitted records, unsupported fields in the profile). | `POST /exports/preview` |
| 9 Generate | Sync for up to 2,000 rows (response is the file). Otherwise job. Option "save as template". | `POST /exports` |
| 10 Progress | Counters and cancel. | `GET /exports/{id}` |
| 11 Download | Button, size, expiry time, checksum. History link. | `GET /exports/{id}/download` |

## 3. Scope, filters, permissions

- Every query is `org_id = :org` and runs through the entity's read path with the caller's permission checks (R26). Soft-deleted or inactive rows follow the entity's list defaults unless the user ticks "include inactive".
- Selected-records export accepts up to 5,000 ids per request.
- Filters are the same typed filters the list endpoints already accept (`*OffsetListQuerySchema`); the export reuses those schemas so a list screen's filters work unchanged. Entity filters that do not exist in list queries are added to the descriptor with the repository support in the same phase.
- Saved filters are part of the export template (section 7).

## 4. Fields, relations and one-to-many

- A field path syntax: `partyName`, `lines.itemName`, `lines.unit.symbol`. The descriptor lists allowed paths; any other path is rejected (no free-form joins).
- Relationship loading is explicit and batched: the export runner loads a page of parents by keyset (`id > :last ORDER BY id LIMIT 500`), then loads each requested relation with one `WHERE parent_id IN (...)` query per relation per page. Never per-row queries (no N+1). Max depth 2 and max 3 relations per export in the MVP; more is rejected with `EXPORT_RELATION_LIMIT`.
- One-to-many (document header with lines):

| Format | Representation |
|---|---|
| CSV flat | One row per line, header fields repeated. A header-only mode (one row per document) exists too. Default for generic and for Odoo and Zoho Books profiles. |
| CSV split | Two files in a ZIP: `<entity>.csv` (headers) and `<entity>_lines.csv` (lines with parent id and line number). |
| XLSX | Two sheets, joined by document id. |
| JSON | Nested `lines` array. |

- Many-to-many (party roles, item categories path): joined with `|` in one cell for CSV by default; separate sheet or array for XLSX and JSON.
- Circular references (account parent, category parent, location parent) are exported as parent id and a computed path string (`Assets:Cash`), never nested.
- Missing related records (deleted or hidden by permission): the cell is empty, the id stays, and the manifest counts `missingRelations`.
- Stable identifiers: every exported row has `id` (internal, optional) and `externalId` (generated stable id of the form `avuny:<entity>:<uuid>` when no source external id exists), identical across files in a package so rows re-join.

## 5. Destination profiles

Profiles live in `packages/contracts/src/data-exchange/profiles/<system>/<version>.ts`. A profile for an entity defines: file layout and sheet names, column names in order, value maps (status, type, boolean), required references, transformations (for example tree to `A:B:C` path), and `supportLevel` with notes. Details and verified facts are in interoperability.md. The export engine applies a profile after field selection: the user can add columns the profile allows but cannot remove columns the profile marks required.

Never rename-only: a profile can change structure (flatten, split, join, convert type) and values (map enum, convert units, round money to the target's exponent).

## 6. Large exports and jobs

- Synchronous path: up to 2,000 rows and 5 MB, streamed as `Response` with keyset pages (no job row).
- Job path: `export_jobs` row, runner writes the file chunk by chunk into `export_files`. One `advance` call produces one or more pages within the budget (default 2,000 rows per call), keeps `last_key` as the cursor, appends serialized bytes. The final call writes checksum and size. Memory per call stays under one page.
- Lifecycle: QUEUED, GENERATING, READY, FAILED, CANCELLED, EXPIRED. Retry restarts from `last_key` (appends are idempotent by `(job, chunk_no)` unique).
- Limits MVP: 100,000 rows, 50 MB per file, 2 active export jobs per org, file expiry 24 hours (configurable up to 7 days), concurrency per user 1.
- Download: authenticated `GET /exports/{id}/download` that streams chunks, checks org and ownership (or holder of `export:<entity>`), sets `Content-Disposition` with a sanitized file name `<entity>-<yyyymmdd-hhmm>.<ext>`, `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`. No public or unauthenticated link in the MVP. A short-lived signed token URL is allowed in phase 15 for R2.
- Cleanup: expired files deleted by the cleanup routine (security.md section 6).

## 7. Templates, history, scheduling

- Export template = entity, profile and version, format and format options, field list with order and renamed headers, filters, relation layout, formatting options. Same table as import templates (`mapping_templates`, `kind = EXPORT`). Same visibility rules.
- History: `export_jobs` rows list with who, entity, format, rows, size, status, expiry, template used. Users see their own; holders of `export:<entity>` see all org jobs of that entity. History keeps the metadata 90 days after file expiry. The audit event for download stores job id and user.
- Scheduled recurring exports: useful for backups and BI feeds but they need a scheduler, a destination (email or storage) and stored credentials. They belong to phase 15 after queues and R2. Not in the MVP.
