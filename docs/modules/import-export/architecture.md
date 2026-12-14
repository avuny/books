# Architecture

Applies decisions D1 to D14 in SPEC.md. Keep the design small: three subsystems, one registry, one job model.

## 1. Subsystems

```
                       packages/contracts/src/data-exchange
   entity descriptors | field metadata | transforms | profiles | error codes | zod schemas
        |                     |                |            |
  +-----+------+       +------+------+   +-----+-----+  +---+---+
  | IMPORT     |       | SHARED      |   | EXPORT    |  | WEB   |
  | pipeline   |<----->| mapping,    |<->| pipeline  |  | wizard|
  | (server)   |       | resolve,    |   | (server)  |  | + preview
  +-----+------+       | templates,  |   +-----+-----+  +---+---+
        |              | ext ids     |         |            |
        v              +-------------+         v            v
  module services (create/update)        module read paths (list/get)
```

Import subsystem: ingest rows, detect headers and types, map, transform, resolve references, validate, detect duplicates, preview and stage, execute, report, monitor and recover.
Export subsystem: choose entity and scope, filter, select fields and related data, transform, apply destination profile, serialize, generate file, track job, download, audit.
Shared interoperability: entity descriptors, field aliases, mapping templates, value maps, external identifiers, format definitions, versioned compatibility profiles.

## 2. Where code lives (new)

| Layer | Path | Contents |
|---|---|---|
| Contracts | `packages/contracts/src/data-exchange/` | `constants.ts` (statuses, modes, limits), `errors.ts`, `schemas.ts` (API), `locales/en.json`, `ar.json`, `entities/<entity>.ts` (descriptor per entity), `transforms/` (pure transform functions), `mapping/` (engine: auto map, apply, validate mapping), `profiles/<system>/<version>.ts`, `formats/` (csv writer rules, date and number format tables) |
| DB | `packages/db/src/schema/data-exchange/` | `import-jobs.ts`, `import-rows.ts`, `mapping-templates.ts`, `external-identifiers.ts`, `export-jobs.ts`, `export-files.ts`, `relations.ts`; one migration per phase (number after the latest on dev) |
| Server | `apps/server/src/api/modules/data-exchange/` | `data-exchange.service.ts` (jobs), `import.runner.ts` (chunk executor), `export.runner.ts`, `resolver.ts` (reference resolution), `adapters/<entity>.adapter.ts` (calls module services), `hono-routes/*`, `*.repository.ts`, `deps.ts` |
| Web | `apps/web/src/features/data-exchange-module/` | `import/` wizard, `export/` wizard, `templates/`, `jobs/`, `lib/` (pure), `data-exchange-api.ts`; routes under `/organization/$orgId/data-exchange/...` |
| Docs | this folder | keep PROGRESS.md and the registry row current |

Follow `.agents/rules/*` for structure and names. The module also needs: `import` and `export` actions on each importable module in `modules/registry.ts` (permissions and activity events; no new permission modules), a sidebar entry, an i18n namespace `data_exchange`, and a row in `docs/features/REGISTRY.md`.

## 3. The entity descriptor (the central abstraction)

One object per entity, in contracts, no server imports:

```ts
type EntityDescriptor = {
  key: "item" | "party" | ...                     // matches registry module key
  class: "M" | "R" | "D" | "F" | "I" | "S"
  labels: { en; ar }
  fields: FieldDescriptor[]                       // see below
  naturalKeys: string[][]                         // ordered strategies, e.g. [["externalId"],["name"]]
  updatable: string[]                             // fields import may change (R5)
  createSchema: ZodSchema                         // the module Create*Schema
  updateSchema?: ZodSchema
  dependsOn: EntityKey[]                          // package order (R19)
  lockGroup?: string                              // R12
  rowShape: "single" | "document"                 // document = header + lines grouped by key
  documentKey?: string[]                          // grouping columns for document shape
  chunkWeight: number                             // service calls per row, drives chunk size
  permissions: { create; update; read; export }   // PermissionKey values
  exportable: ExportSpec                          // fields, relations, default sets, sensitive flags
}
type FieldDescriptor = {
  key: string; labels; type: "string"|"int"|"decimal"|"money"|"bool"|"date"|"datetime"|"enum"|"ref"|"json"
  required: boolean; nullable: boolean
  enum?: readonly string[]; ref?: { entity; strategies }  // reference fields
  aliases: string[]                               // header synonyms for auto map (en and ar)
  externalNames: Record<"layout_1"|"layout_2"|"layout_3", string[]>  // from profiles, verified only
  sensitive?: boolean; importable: boolean; exportable: boolean
}
```

The adapter (server) is the only code that knows which service method to call and how to turn a validated row into the service input. Adapters hold no business rules.

## 4. Jobs, chunks and the Worker limits

Facts (ANALYSIS section 2): Workers CPU limit and "too many subrequests" have already hit production; the app keeps each request small. No queue, no storage, no cron exists. So:

- Staging in Postgres: `import_rows` holds the transformed, validated row (JSON), its status, error list, result reference and attempt count.
- A chunk is a bounded set of rows (default `ceil(40 / chunkWeight)` rows, never more than 100). `chunkWeight` is the number of service calls and DB round trips a row costs (master data 1, item with opening stock 4, document with 10 lines 6). Tune from measurements in phase 4, record in PROGRESS.md.
- Claim: `UPDATE import_rows SET status='CLAIMED', locked_until=now()+interval '2 minutes', attempt=attempt+1 WHERE id IN (SELECT id FROM import_rows WHERE job_id=$1 AND status IN ('PENDING','RETRY') ORDER BY row_no LIMIT $n FOR UPDATE SKIP LOCKED) RETURNING *`. Expired leases (`locked_until < now()`) are reclaimable.
- Driver 1, client advance: while the progress screen is open, the browser calls `POST /imports/{id}/advance` in a loop (one chunk per call), 1 call at a time.
- Driver 2, continuation: after `start` and after each advance, `scheduleBackground` runs one more chunk when `BACKGROUND_RUNNER=waituntil`. Closed tab keeps going until `waitUntil` budget ends, then waits for the next advance, a manual "resume" or driver 3.
- Driver 3 (phase 15): Cloudflare Queue or cron trigger calls the same `advanceJob(jobId)` function. Needs owner steps (Workers write token, queue creation); see docs/ops/platform-deploy.md for the pattern used for the admin apps.
- All drivers call the same function `advanceJob(orgId, jobId, actor)`. It claims a chunk, runs rows, updates counters, finishes the job when no rows remain. It is idempotent.
- Row execution (D6): inside `repo.transaction`: re-check row status = CLAIMED, check external id table for this `(job, row)` result, call the adapter, insert external id and result reference, set row DONE. A thrown error rolls back the domain write and the row is marked FAILED in a second statement. Rows never fail the whole chunk.
- Real transactions are required. The adapter tests must run with `LOCAL_NEON_WS_PORT` (PR #124). If a service uses the HTTP driver without a real transaction, the adapter must be idempotent by external id lookup first, and the phase notes it.
- Do not run several `postBusinessEvent` composing services in one request beyond the measured budget (vendor-bill-payment D14).

## 5. Storage and retention

- First release: no file storage. The browser parses the file, sends rows in pages of up to 500 rows (`POST /imports/{id}/rows`), total capped at 5,000 rows and 5 MB JSON for MVP (config constants in contracts). Original file name, size and SHA-256 (computed in the browser) are stored as metadata for audit and duplicate-job detection.
- Staging rows hold personal data, so retention is short (R14) and cleanup is a batch delete by job.
- Export files: small exports stream directly. Job exports are written as ordered byte chunks into `export_files` (`bytea`, 256 KB per chunk) and read back by chunk for download; capped at 50 MB per file in MVP. R2 replaces this in phase 15 behind an interface `ExportFileStore` so only the store changes.
- Raw file retention in R2 (phase 15) is optional and off by default.

## 6. Format and parsing choices

| Format | Import | Export | Notes |
|---|---|---|---|
| CSV | yes, phase 2 | yes, phase 5 | Encoding UTF-8 default with detect for UTF-8 BOM, UTF-16, Windows-1256 and Windows-1252 (Arabic and Western Excel exports). Delimiter detect among comma, semicolon, tab, pipe; user can override. |
| XLSX | phase 2 | phase 5 (hardening and multi-sheet in phase 10) | Sheet selection, first sheet default. Dates arrive as serial numbers: convert with the workbook date system, not as text. |
| XLS (legacy) | not supported, ask for XLSX or CSV | no | Zoho Books accepts XLS (verified), but legacy binary parsing is not worth a dependency. State it in the wizard. |
| JSON | yes (array of objects, or the package manifest format), phase 8 | yes, phase 5 | Nested lines allowed for documents. |
| TSV | yes (CSV with tab) | optional | Zoho Books accepts TSV (verified). |
| IIF | phase 11, QuickBooks Online Desktop lists only | no | Verified: IIF exports lists but not transactions; tab delimited, multi line records (TRNS, SPL). |
| ZIP | package import and export, phase 14 | yes | Manifest plus one file per entity. |

## 7. Dependencies

Approved by the owner on 2026-11-28: an XLSX library (CSV and XLSX are both required). Recommended packages, licenses and what still has to be measured are in IMPLEMENTATION-PLAN.md section "XLSX library": `read-excel-file` and `write-excel-file` (MIT) and `fflate` for ZIP (MIT). CSV: write a small reader and writer in the repo (RFC 4180 quoting, encodings, delimiters) unless the phase 2 ADR shows a maintained MIT or Apache-2.0 library that works in the browser and is small. Selection criteria: license compatible with a commercial closed product, no Node-only APIs that fail in the browser build, bundle size, maintained. Parsing runs in the browser first.

## 8. Concurrency and locking

- R12: one executing job per (org, entity or lock group), enforced by a partial unique index on `(org_id, lock_key) WHERE status IN ('PROCESSING')`.
- Row level duplicates inside a job are prevented by `unique(job_id, row_no)`.
- Document numbering retries (`number_taken`) are handled inside the service. The runner processes document rows of one entity sequentially, never in parallel.

## 9. Observability

- Each `advance` logs job id, chunk size, durations, counts (structured logger). The probe in docs/ops/prod-monitoring.md watches Workers outcomes; add the `advance` route to the watched set in phase 4.
- A job exposes `startedAt`, `finishedAt`, `lastAdvanceAt`, and `stalled` (processing with no advance for 5 minutes) for the UI.
