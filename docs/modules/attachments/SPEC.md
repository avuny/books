# Attachments - Specification (draft for owner decisions)

Status: draft, no code. Companion to `docs/modules/saas-architecture/FEATURES-SPEC.md` (features, limits, usage counters). The owner wants file uploads on documents and records (invoices, bills, items, parties and more). Many modules are touched, so one shared service comes first and each module then adds a thin hook.

> **Owner decision 2026-12-01 (Khaled, WhatsApp 19:37), supersedes the R2 recommendation below.** Keep a database-backed adapter as the current provider behind the provider-independent `AttachmentStore`. Do not add R2 now, no R2 binding or migration for it. Provider-specific code stays inside its adapter so a later switch is adapter, configuration and credentials only. Other defaults accepted: 10 MB default and 25 MB paid, strict allow-list (no SVG, HTML, archives), all plans with configurable quotas, 30-day recovery, no external malware scan at first, export with 30 days after organization closure, legal holds override deletion. Note: today only export chunks are stored in the database, so the user-file database adapter is new work. See `docs/decisions/DECISIONS-ANSWERS-2026-12-01.md`.

## 1. What exists today (verified on dev)

- No upload or attachment feature exists. The server has no multipart upload route.
- The only stored bytes are generated export chunks (`export_files`, bytea) behind an `ExportFileStore` interface with a Postgres store and an R2 store written against a minimal bucket interface. They are temporary and removed by retention, so they are not user storage.
- `apps/server/wrangler.jsonc` has no R2 binding yet. The R2 store is code only, never run against a real bucket.
- `limit.storage_bytes` is in the catalog and `consumeUsage` / `releaseUsage` (migration 0063) can count bytes atomically. Nothing calls them yet.
- Money problems never suspend an organization, and a downgrade never deletes data (D5). Both rules apply here.

## 2. Storage backend options

| Option                                      | Fit                                                                                                              | Notes                                                                                                                                                          |
| ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| R2 bucket bound to the Worker (recommended) | Native to the Cloudflare setup, no egress fee, private by default, works with the existing `R2BucketLike` shape. | Needs a bucket and a binding (owner action: Cloudflare account). Max single Worker request body is limited by plan, so large files need direct upload (below). |
| Postgres bytea                              | Zero setup.                                                                                                      | Bloats the database, slows backups, hits Worker memory limits. Fine only for a tiny dev fallback behind the same interface.                                    |
| Third-party object store                    | Possible.                                                                                                        | Adds a vendor, keys and egress. No reason while R2 is available.                                                                                               |

Recommendation: one `AttachmentStore` interface (put, get stream, delete, signed URL) with an R2 implementation, an in-memory fake for tests, and no Postgres fallback in production. The bucket name and limits are config, not code. Share nothing publicly: the bucket has no public domain.

Upload paths:

1. **Small files (up to a configured size, default 10 MB):** the client sends the file to our API, the Worker checks it and writes to R2.
2. **Large files:** the API creates a pending record and returns a short-lived signed upload URL to R2. The client uploads directly. The API then confirms (size and type read back from R2) before the record becomes active. A sweep deletes pending records and objects that never confirmed.

Phase 1 ships path 1 only. Path 2 is added when the owner needs files above the cap.

## 3. Data model (shared, tenant isolated)

One table, `attachments`:

| Column                                                   | Meaning                                                                                                                                                     |
| -------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `id`, `org_id`                                           | Org first in every query and in the object key. Row level isolation like every other tenant table.                                                          |
| `target_type`, `target_id`                               | What it is attached to (`sales_invoice`, `item`, `party`...). A registry of allowed target types, each with its own permission and its own existence check. |
| `object_key`                                             | `attachments/<org_id>/<attachment_id>`. Never built from the file name.                                                                                     |
| `file_name`, `content_type`, `size_bytes`, `sha256`      | Name is display only. Type is detected from content, not trusted from the client.                                                                           |
| `status`                                                 | `pending`, `active`, `deleted` (soft, see section 7).                                                                                                       |
| `uploaded_by`, `uploaded_at`, `deleted_by`, `deleted_at` | Audit.                                                                                                                                                      |

No file bytes in Postgres. An activity-log event on upload and delete. Attachments belong to the target: a user who cannot read the target cannot list or download its files.

## 4. Which modules, in what order

Order by how often a business needs a scan or photo, and by how little the module changes.

1. **Shared service, table, permissions, the `attachments` feature switch, limits.** No module hook yet.
2. **Sales invoice and vendor bill** (proof, signed copy, supplier scan). Highest value.
3. **Items** (product images and spec sheets). Images may later feed lists and documents.
4. **Parties** (customers, vendors: contracts, tax certificates).
5. **Sales order, purchase order, receipts, deliveries, returns, credit notes.**
6. **Payments, expenses, journal entries, opening data.**
7. **CRM leads and opportunities.**

Other bots own sales, purchasing and inventory screens. Each hook (a route group plus a panel on the detail screen) needs a note on #117 and agreement with the owning bot first. The service itself lives in its own module and package so those bots only call it.

## 5. Security

- **Private always.** No public bucket, no public URL. Downloads go through the API with a permission check, then either stream through the Worker or redirect to a signed R2 URL that expires in minutes and is not logged.
- **Size.** Per-file cap (config, default 10 MB). Total per organization is the storage limit. Both checked before any byte is stored.
- **Type.** Allow list of types (PDF, common images, office documents, CSV, plain text), set in config. The type is detected from the first bytes, not from the file name or the client header. The extension is normalized to the detected type.
- **Dangerous types refused:** executables, scripts, HTML, SVG (it can carry script) and archives, unless the owner later decides otherwise.
- **Downloads** carry `Content-Disposition: attachment` and `X-Content-Type-Options: nosniff`, so a file never runs in our origin.
- **Malware scanning.** Not in phase 1. Cloudflare has no built-in scanner for R2 objects, so this needs an outside service. Listed as an open decision. Until then files are never rendered inline except images and PDFs shown through the browser's own viewer.
- **Names.** File names are stored for display only, length capped, control characters stripped, and never used in paths.
- **Rate limits** on upload and download routes per user and per organization.
- **Tenant isolation test.** An integration test proves organization A cannot read, list or delete organization B's file by id guessing.

## 6. Storage limit hook and usage counting

- On upload, inside the same request: `consumeUsage(orgId, "limit.storage_bytes", size, limit)`. Over the limit the upload is refused with `LIMIT_REACHED` and the bytes are not stored. If the R2 write then fails, `releaseUsage` gives the bytes back.
- On delete (when the object is really removed, section 7): `releaseUsage`.
- The counter is a running total (no monthly period). A nightly reconcile job sums `size_bytes` of active and soft-deleted rows and corrects drift, so a crash between the counter and R2 never leaves the number wrong for long.
- Frozen state (downgrade, D5): reading and downloading keep working. New uploads are refused with `FEATURE_FROZEN` or `LIMIT_REACHED`. Nothing is deleted because a plan got smaller.
- The limit value comes from the plan entitlements (null is unlimited). The owner sets real numbers in the admin app.

## 7. Retention and delete behavior

- **Soft delete first.** A user delete marks the row `deleted` and hides it. The object stays for a grace period (default 30 days, config) so a mistake can be undone. After that a sweep deletes the object and releases the bytes.
- **Posted documents.** Deleting an attachment on a posted document is allowed but always leaves the audit event. The document itself is never changed by it.
- **Deleting the target.** Drafts that are deleted take their attachments with them (soft delete, same grace). Posted documents cannot be deleted, so their files stay.
- **Organization closed.** The files stay for 30 days after the organization closes, so they can still be downloaded and nothing is lost if the organization is reopened. After 30 days a cleanup removes every file of that organization and gives the bytes back. A reopen inside the window cancels it. (Owner decision, Dec 2, 2026.)
- **The sweep.** One bounded pass in the daily 03:17 UTC cron (the same one that expires old import rows and export files) removes soft deleted files older than 30 days and the files of organizations closed for more than 30 days. Each run handles up to 500 files, and the next run continues. The rows are removed first and the stored bytes second, then `limit.storage_bytes` is released by the freed size. Legal holds are not built.
- **Export.** Attachments are never part of the records export (CSV or spreadsheet). Admins get a separate "download attachments" ZIP of all files on invoices, bills and items, organized by document (phase AT6, next PR). (Owner decision, Dec 2, 2026.)

## 8. Feature and plan entry

- Feature key `feature.attachments` (boolean), module `core`, `needsOptIn` false, class `none` (turning it off hides the panels and refuses new uploads, existing files stay and stay downloadable, nothing moves). It follows the shared rules in FEATURES-SPEC section 6 and the freeze policy in section 7.
- Limits: `limit.storage_bytes` (already in the catalog) and a new `limit.attachment_max_bytes` (per-file cap per plan). Both are plan data in the admin app, not code.
- Permissions: a new resource `attachment` with `create`, `read`, `delete`, granted by role. Reading a file also needs read on its target.
- The starter matrix in FEATURES-SPEC section 8 gets one new row for `attachments` once the owner picks the plan split (open decision).

## 9. Implementation phases

| Phase | Work                                                                                                                                                                                                     |
| ----- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| AT0   | This spec and the owner decisions below. Bucket created and bound (owner).                                                                                                                               |
| AT1   | Store interface, R2 and fake implementations, `attachments` table and migration, service (upload, list, download, delete), permissions, usage hook, feature entry, tenant isolation tests. No module UI. |
| AT2   | Sales invoice and vendor bill routes and detail panel (notes on #117 first).                                                                                                                             |
| AT3   | Items, then parties.                                                                                                                                                                                     |
| AT4   | Remaining documents, CRM.                                                                                                                                                                                |
| AT5   | Direct signed uploads for large files, retention sweep and reconcile jobs, optional export, scanner if decided.                                                                                          |

## 10. Open decisions for the owner

- **A1.** Storage backend: R2 as recommended? (Needs a Cloudflare R2 bucket and binding, an owner action.)
- **A2.** Per-file size cap for the default plan, and for paid plans.
- **A3.** Allowed file types: the list in section 5, with SVG, HTML and archives refused. Agree?
- **A4.** Plans: which plans include attachments and what storage each gets (placeholder numbers are fine, set real ones in the admin app).
- **A5.** Delete: 30 day grace before the file is really removed, then the space is given back. Agree, or a different period?
- **A6.** Malware scanning: skip for now, or add an outside scanning service early?
- **A7.** Module order in section 4. Anything that must come before invoices and bills?
- **A8.** Decided Dec 2, 2026: attachments are not in the records export; a separate admin ZIP covers them (AT6). Files are kept 30 days after an organization closes, then removed. Import renames are still undecided.

## 11. Download all files (AT6)

Owner decision (Dec 2, 2026): administrators can download all attachments as a ZIP, separate from the records export (CSV or spreadsheet), which never contains files.

- **What is included.** Every active file on sales invoices, vendor bills and items. Deleted files are not included. Folders are `Sales invoices/<invoice number>/`, `Vendor bills/<bill number>/` and `Items/<sku - name>/`, with the original file names (a second file with the same name becomes `name (2).pdf`).
- **Who.** An organization administrator (`update:organization`), and only for kinds of document the person may read. Others get 403 `ATTACHMENT_ARCHIVE_FORBIDDEN`.
- **How.** `GET /attachment/organizations/:orgId/attachments/archive` returns the manifest: total files, total bytes and the list of parts (about 20 MB each, a file larger than that has its own part). `GET .../archive/:part` returns that part as a ZIP with an `index-part-N.csv` (path, document, file name, type, size, checksum, upload time, included or missing). Parts are cut from a fixed order and do not overlap. If files are added while a download runs, take the manifest again.
- **Why parts.** A Worker cannot hold a multi-gigabyte ZIP in memory. Each part is built from a bounded set of files and downloaded on its own.
- **Not built.** A background job that bundles everything into one ZIP, a notification when it is ready, and an activity log entry for the download.
