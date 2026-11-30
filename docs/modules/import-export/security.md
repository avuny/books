# Permissions, security and data isolation

Backend enforcement is mandatory (R34). UI hiding is only a convenience (`.agents/rules/60-rbac.md`).

## 1. Permission model

Owner decision (2026-11-28): no new permission modules. Import and export use the repo's existing per-entity permission pattern (`action:resource`, see `.agents/rules/60-rbac.md`), granted to roles the normal way. The owner wrote it as `item:import`; the stored key in this repo is `import:item` (action first). Same thing.

Add two actions to every importable or exportable module in `packages/contracts/src/modules/registry.ts` (no migration; the seed syncs the catalog):

```ts
import: { permission: true, event: "imported" },   // logged as <module>.imported
export: { permission: true, event: "exported" },   // logged as <module>.exported
```

| Resource (registry module) | New keys | Covers |
|---|---|---|
| `item` | `import:item`, `export:item` | items, item opening stock (import also needs `create:inventory-adjustment` or the opening stock permission, see below) |
| `item_category`, `unit`, `unit_collection` | `import:` / `export:` each | categories, units, unit collections |
| `customer`, `vendor` | `import:customer`, `export:customer`, `import:vendor`, `export:vendor` | parties by role |
| `payment_term` | `import:payment_term`, `export:payment_term` | payment terms |
| `warehouse`, `warehouse_location` | `import:` / `export:` each | warehouses and locations |
| `sales_order`, `purchase_order` | `import:` / `export:` each | draft documents (phase 8) |
| `inventory_adjustment` | `import:` / `export:` | stock adjustment drafts (phase 9) |
| `accounting` | `import:accounting`, `export:accounting` | accounts, opening balances, journal drafts |
| other modules (invoices, bills, payments, stock movements) | `export:` only, added when the entity gets an export descriptor | export is read-only; no import |

Rules:
1. An import of entity E needs `import:E` and the entity's own write permission (`create:E`, plus `update:E` in UPSERT mode). The service checks the second one as the importing user on every row (R1, R15). Opening stock also needs the permission the stock service demands. Opening balances need `create:accounting`.
2. An export of entity E needs `export:E` and `read:E`. Sensitive fields (cost, tax number) need the extra permission named in the descriptor (for example `read:inventory-costing`); otherwise they are omitted and listed in the manifest.
3. There are no job-level permissions. Jobs are scoped through the entity keys: a user sees their own jobs; a user holding `import:E` (or `export:E`) also sees all org jobs for entity E; a package job is visible to users who hold the keys of every entity in it, plus its creator. Cancel and take over: the creator, or a holder of `import:E` / `export:E` for that entity.
4. Mapping templates have no own permission. Using, creating and editing a template for entity E needs `import:E` (import templates) or `export:E` (export templates). PRIVATE templates are visible to their owner; ORG templates to every holder of that key; editing an ORG template needs the same key (owner or any holder, audit logged).
5. Listing entities, profiles and history screens require at least one `import:*` or `export:*` key and returns only entities the user holds.
6. The sidebar gets no new group. Phase 4 adds a "Data" entry (import and export history) shown when the user holds any `import:*` or `export:*` key, plus Import and Export buttons on each entity list screen shown by the entity key. Check `sidebar` and permission-catalog tests; the seed adds nothing else.

Defaults: owner has implicit full access. Existing roles do not gain the new keys automatically (the seed does not grant new actions); phase 1 ships a seed or migration step that grants `import:*` and `export:*` to the admin system role only if the seed has such defaults, otherwise the owner grants them in the roles screen. Check how the seed grants today and follow it.
Events: `<module>.imported` and `<module>.exported` (one per job, with job id, counts, file name and hash; never row content), plus `<module>.import_cancelled` is not logged separately: cancellation is on the job. Never rename shipped events.
Add `labels.actions.import` and `labels.actions.export` in both locales once (actions are shared across modules); resource labels already exist.

Escalation guard: a template cannot reference a field the creator cannot read (export) or write (import).

## 2. Tenant isolation

- Every new table has `org_id` and composite foreign keys `(org_id, id)` like the rest of the schema. Every query filters by `org_id` from the authenticated context, never from the request body.
- Job id alone never authorizes: repository functions take `(orgId, jobId)`. A job of another org returns 404, not 403.
- Reference resolution queries are scoped by `org_id`. A file that carries our UUIDs for `internalId` resolution is checked against the org (a foreign id is MISSING).
- External ids are unique per `(org_id, entity, source_system, external_id)`.
- Staging and export file chunks are keyed by job id and filtered by org on every read and delete.

## 3. File and input safety

| Threat | Control |
|---|---|
| Oversized or hostile files (zip bombs, huge rows) | Limits enforced on the server on rows per page (500), total rows (5,000 MVP), columns (200), cell length (10,000), request body (6 MB). Browser parser also caps, but server limits decide. XLSX (phase 10): reject when uncompressed size exceeds 50 MB or compression ratio exceeds 100, reject macros (`.xlsm`), external links and embedded objects; parse with no formula evaluation. |
| Malformed files | Parse errors become `IMPORT_FILE_UNREADABLE`, not 500. Fuzz tests on the CSV and XLSX readers (TEST-PLAN). |
| Formula injection | On export (R28). On import, values starting with formula characters are stored as text and a warning is shown when the target is a free text field; they are never evaluated. |
| Path traversal | No file system paths exist in the design. File names are metadata only, sanitized (strip path separators and control characters, max 120 chars) and never used to open anything. Download names are generated by the server. |
| Malware | The server never stores or serves the uploaded file in the MVP (rows only). Phase 15 with R2 raw retention adds a scan step or keeps raw files off by default. State this in the wizard. |
| Injection through values | Values reach services through typed zod schemas and parametrized queries only. No SQL built from file content. Template `replace` is literal. |
| Resource exhaustion | Per org open job limit (3), per user concurrent export (1), chunk size limits, pause on repeated chunk exceptions, rate limit on `advance` (one in flight per job, 429 otherwise), plan limits (`limit.import_rows_per_month`, `limit.export_rows_per_month`) when entitlements ship. |
| CSV/JSON DoS in preview | Preview runs on at most 200 rows in the browser. |

## 4. Download authorization

- `GET /exports/{id}/download` and `GET /imports/{id}/reports/{kind}`: authenticated, org scoped, job owner or holder of `export:<entity>` (or `import:<entity>` for import reports), status READY and not expired. Response headers: `Cache-Control: no-store`, `X-Content-Type-Options: nosniff`, `Content-Disposition: attachment`.
- No public links. No tokens in URLs in the MVP. Each download writes an activity event with job id and user.

## 5. Job ownership, visibility and authorization over time

- Owner = `created_by`. Visibility and cancel: owner or holder of the entity key (section 1 rule 3).
- Background authorization (R15): `advanceJob` loads the owner's membership and permissions at every chunk. If membership is inactive or the permission is gone, the job moves to PAUSED with `PERMISSION_REVOKED`. A user with `manage` may not resume as the owner; the owner (or a new owner via a "take over" action requiring `manage` and the entity permissions) resumes. Take over changes `created_by` for execution and writes an event.
- Service calls run with the owner's id as actor so module audit events and `createdBy` fields show the real user.
- An org that loses the module entitlement stops its jobs (PAUSED `FEATURE_DISABLED`) once feature gating exists.

## 6. Retention and cleanup

| Data | Retention | Mechanism |
|---|---|---|
| Staged rows (source and transformed) | 7 days after the job reaches a final state, or 7 days after last activity for non final jobs | `cleanupDataExchange(orgId)` runs at the start of any job creation for that org, and from a cron when phase 15 provides one; deletes in batches of 1,000 |
| Job metadata and counters | 90 days after final state | same routine |
| Issue lists (errors and warnings) | 30 days | same routine |
| Export files | 24 hours default, up to 7 days | same routine; expired jobs show EXPIRED |
| Templates | until archived or deleted | user action |
| Activity log events | per organization audit policy (append only) | none |

Cleanup is idempotent and safe to run concurrently (delete by id ranges with `SKIP LOCKED`).

## 7. Audit

Activity log events per section 1 carry job id, entity, counts, file name (sanitized) and hash; never row content. Module events for each created or updated record come from the services. The job record keeps `created_by`, `started_at`, `finished_at`, `cancelled_by`, template id and version, mapping version, option set.
