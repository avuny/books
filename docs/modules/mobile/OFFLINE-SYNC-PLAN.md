# Offline Sync Plan — Avuny Books Mobile

Update 2026-11-30 (Option A): Phase 1 rebased onto dev 569137b as branch feat/sync-phase1-v2 (fresh re-apply, supersedes PR #313). Migration renumbered 0055 -> 0056_sync_tables.sql (dev took 0055 for crm_opportunities); journal idx 56 + snapshot 0056 added. Fixed orgRef import, unique-index SQL, and org FKs. Verification here was parse-only (30 TS files, 0 syntax errors); build/typecheck/lint/tests/migration apply still NOT run — drizzle-kit generate must confirm the hand-built snapshot before merging.

Status: plan, not implemented. Scaffold only.
Branch: `dev` is the recent branch. Server head for this plan: `dev`
at 2026-11-30, head `7251ac7` (merge PR #294), after `b97dfeb`.
Research: `workspace/research_notes/offline-sync-2026-20261130-0620/report.md`
(2026-11-30). Prices and vendor facts below are as stated there,
with its caveats. Verify pricing at purchase time.

## 1. Headline recommendation

PowerSync for read sync + your own Hono idempotent mutation API
for writes. Server-authoritative. Local SQLite is the UI source of
truth; writes go in a durable outbox and are replayed to your Hono
API; the server validates, posts to Postgres in one transaction, and
is the only authority that can create money or stock effects.

Fallback, if PowerSync is a blocker ($49/mo, an extra hosted service,
or its FSL licence): expo-sqlite + Drizzle + a hand-written outbox,
using the same mutation API below. Do not recommend Realm,
WatermelonDB, Firestore, Electric-alone, TanStack DB alone, or
Couchbase Lite as primary.

## 2. How large companies do this in 2026

The 2026 consensus is server-authoritative sync, not peer-to-peer
CRDT-everything. Local SQLite is the UI source of truth; writes go
in a durable outbox and are replayed to your API; the server
validates and posts. Electric, Zero and TanStack DB converged on
this shape in 2025–26: sync reads out of Postgres, run them locally,
hand writes back to a server that stays authoritative.

- Linear: local-first UX, server as source of truth. Full bootstrap
  `/sync/bootstrap`, delta `/sync/delta?lastSyncId`, writes via
  ordinary mutations, not the sync channel. OT for rich text, LWW
  for structured fields.
- Notion (Offline Mode, Aug 2025): SQLite cache as a persistent
  layer, push-based per-page snapshots, reconnect compares
  `lastDownloadedTimestamp` vs server `lastUpdatedTime`. Only expose
  a record offline if it is fully available — never half-missing data.
  Track why something is offline, reference-counted.
- Shopify POS: local product / price / stock copy, stops syncing
  stock until reconnect, advises reconnect within 24h. Server applies
  stock as a delta, not an overwritten count.
- Square POS: offline card payments stored, authorised only after
  reconnect. 72-hour hard expiry for pending offline payments
  (24h recommended), merchant cap $1–$50,000, seller bears expired /
  declined / disputed offline payments. Signing out, deleting the app
  or switching location while offline loses pending payments
  permanently. Lesson: an offline financial capture is a promise,
  with an expiry and a named risk owner.
- Stripe: `Idempotency-Key` on every POST. Client-generated V4 UUID
  (≤255 chars, no PII in key); server saves first status + body and
  replays it; validation failures / concurrent conflicts are not
  saved; v1 keys pruned after ≥24h — too short for offline-first.

Copy the split: sync channel for reads, ordinary mutations for writes.

## 3. Engine comparison (2026)

| Engine | Verdict for a financial app |
| --- | --- |
| PowerSync (recommended) | Best default. Postgres / Mongo / MySQL → SQLite via CDC, Sync Streams by tenant/user from JWT, FIFO upload queue, checkpoint does not advance while queue is non-empty. Client Apache-2.0; service FSL-1.1-ALv2 (source-available, converts to Apache-2.0 2y after release). Cloud Free $0/mo (2 GB synced, 500 MB hosted, 50 peak clients, deactivates after 1 week idle); Pro from $49/mo (30 GB, 10 GB hosted, 1,000 clients); Team from $599/mo (version locking, SLA, SOC 2 / HIPAA available); self-host Open Edition free. |
| SQLite + custom outbox (expo-sqlite / op-sqlite + Drizzle) | Credible alternative / fallback. $0 licence; cost is engineering + tests. Same stack, no new backend. |
| WatermelonDB | Avoid for new projects in 2026. Last stable 0.28.0 (2025-04-07), last main-branch commit 2025-08-11. Stalled. Its protocol spec remains a good design doc. |
| Realm | Do not start. Atlas Device Sync reached end-of-life 2025-09-30. |
| Couchbase Lite | Mature, but forces a Couchbase backend — a full stack swap for no financial benefit. |
| ElectricSQL | Read-path only. "Electric does not do write-path sync." PAYG $0 + $1/1M writes + $0.10/GB-mo retention, reads free, <$5/mo waived; Pro $249/mo. Cloud future uncertain in 2026 (secondary report: joined Neon, Cloud winding down — not verified against a primary announcement). |
| TanStack DB | Promising but beta. 0.13.0 in Oct 2026, still pre-1.0. Watch / prototype; do not bet a ledger on it yet. Best on top of PowerSync / Electric, not instead of them. |
| Firebase Firestore (offline) | Avoid for money/stock. LWW per document/field, silent; no Postgres, no relational integrity, no atomic multi-document posting. JS SDK in Expo Go is memory-only — offline data does not survive restart. |

Also noted, not changing the recommendation: Zero 1.0 (Jun 2026, defers offline writes), LiveStore (event-sourced, still in progress), Turso / libSQL sync (GA Jan 2026, one DB per user model).

## 4. Conflict avoidance first, resolution second

Avoid conflicts before resolving them:

1. Make most writes conflict-free by design. Model money/stock as
   append-only operations, not state overwrites: `stock_movements
   (+3 / −1, warehouse_id, reason)`, `journal_entries (debit/credit,
   balanced)`, `invoice_lines`. Two devices recording `+3` and `−1`
   must both count; deriving the total with SQL (`SUM`) is always
   correct. Never send "new balance = 42" or "new stock = 7".
2. One owner per record where possible. A draft invoice owned by
   one user + device rarely conflicts; shared master data (product
   price) is server-owned and read-only offline.
3. Send patches, not whole rows. `{answer: Fail}` vs `{note: …}` on
   the same record can both survive; a whole-row overwrite cannot.
4. Terminal states are server rules, not merges. `Delivered / Paid /
   Posted / Period-closed` — the server rejects later edits with a
   reason code; the phone shows the rejection.

When a conflict still happens — per entity, not global:

| Strategy | Use for |
| --- | --- |
| LWW, per-field, server-order (server receive time, never device clocks) | Notes, titles, descriptions, customer address, non-financial fields. Default in PowerSync's simplest backend. |
| LWW, whole-row | Avoid. Loses unrelated field edits. |
| Server-authoritative / version vectors (`version` + `baseVersion`, 409 on mismatch) | Invoices, payments, stock adjustments, prices, tax rates — anything financial. Recommended default for this app. |
| CRDTs (Yjs, Automerge) | Only collaborative long text / comments. Not for balances, quantities or statuses. |
| Operational transformation | Real-time collaborative editing only. Overkill here. |
| Explicit user resolution | High-value records where both edits are meaningful. Keep it rare. |

### Decision table per entity

| Entity | Offline | Conflict rule | Notes |
| --- | --- | --- | --- |
| Items, item categories, units, warehouses, parties (reference) | Read, create draft | Per-field LWW, server-order; price is server-owned, read-only offline | Reference data via PowerSync |
| Sales orders, purchase orders (drafts) | Create / edit draft | Version-409, one owner per draft | Posting is a separate server step |
| Sales invoices, customer payments, vendor bills / payments | Create as pending, never "paid" offline | Append-only + version-409; re-validate at replay | Offline capture is a promise, with expiry + "pending, not paid" state |
| Stock movements, inventory adjustments, transfers | Append-only operations only | Append-only, no conflict possible if modelled as operations | Never overwrite a stock count |
| Journal entries, accounting postings | No offline posting | Server-only, immutable | Corrections are reversing entries |
| Dashboard, reports | Read-only offline | n/a — derived from server data | Stale data must be labelled with its sync time |
| Leads (CRM) | Create / edit | Per-field LWW, version-409 on status change | Status is a lifecycle, not a free field |
| Attachments (photos, PDFs) | Queue separately | Own queue, signed URLs | Never block small writes behind a 5 MB photo |

## 5. Idempotency and the outbox

Copy Stripe's contract, with a longer retention:

- Client generates one UUIDv7 per outbox entry (time-ordered,
  offline-safe, no coordination, no temp-ID swap later) before the
  first attempt; sends it as `Idempotency-Key` on every retry.
- Server: claim the key in a unique-indexed `applied_mutations`
  table in the same Postgres transaction as the posting.
  `INSERT … ON CONFLICT DO NOTHING RETURNING` — exactly one request
  wins a race. Replay returns the stored result; same key +
  different payload → 422; key still in-flight → 409. Scope the key
  to the tenant so one tenant can never be served another's stored response.
- Retention: Stripe prunes v1 keys after ≥24h — too short for
  offline-first. Keep keys at least as long as the outbox can live:
  90 days, then archive. Tombstones use the same horizon.
- Never reuse a key for a different operation.
- Effectively-once = at-least-once delivery (durable outbox, retry
  until server confirms) + idempotent server (dedupe). Exactly-once
  delivery does not exist on an unreliable network.

Outbox (local SQLite, `apps/mobile/src/lib/db/outbox.ts`):

```sql
CREATE TABLE outbox (
  seq INTEGER PRIMARY KEY AUTOINCREMENT,
  id TEXT NOT NULL UNIQUE,
  entity TEXT NOT NULL, entity_id TEXT NOT NULL,
  op TEXT NOT NULL,
  patch TEXT NOT NULL,
  schema_version INTEGER NOT NULL,
  attempts INTEGER NOT NULL DEFAULT 0,
  status TEXT NOT NULL DEFAULT 'pending',
  error TEXT
);
```

- Write the local change and its outbox entry in one local
  transaction.
- Drain with one worker at a time, in `seq` order; stop the whole
  flush on a non-permanent error; exponential backoff + jitter;
  permanent 4xx → `failed` + visible reason, not infinite retry;
  entry leaves the outbox only on server acknowledgement, never on send.
- Push before pull, then re-apply still-pending local patches on
  top of what was pulled. PowerSync does this by not advancing the
  checkpoint while the upload queue is non-empty.

## 6. Change vectors, checkpoints, tombstones

Do not use wall-clock `updated_at` as a cursor — timestamps are
assigned before commit, so a long transaction can commit with a
value older than a cursor a client already passed, and those rows
are never sent. Use a commit-ordered position: Postgres LSN / `xmin`,
or a monotonic `change_id BIGSERIAL` in a `change_log` table written
in the same transaction as the data change. The token the client
stores is opaque (`checkpoint` / `sync token`).

- Checkpoint advances only after pulled changes are durably applied
  in the same local transaction. Never advance it while the upload
  queue is non-empty. Per-tenant / per-warehouse checkpoints reduce
  fan-out; a single global checkpoint is simpler but forces a full
  re-pull when one scope changes.
- Tombstones: a deleted row is invisible to a delta query, so a
  client that cached it never learns to drop it. Record every delete
  as a tombstone and surface it in `pull` as `op: delete`. Retain
  tombstones 90–180 days; if a client's checkpoint predates the
  oldest tombstone, return `410 Gone` +
  `{"error":"checkpoint_expired","resync":"full"}` and force a
  bootstrap (same contract as Google Calendar / Microsoft Graph delta).
  Cleanup purges tombstones only after the retention window.
  With PowerSync, hard deletes are handled by CDC — but you still
  need a deleted-IDs record so a replayed `PUT` cannot resurrect a
  deleted row, and soft deletes for audit / undo.

## 7. New server APIs

Keep the existing Hono REST API for online reads/writes. Add a sync
surface alongside it — do not retrofit sync semantics into every
CRUD endpoint.

| Endpoint | Purpose |
| --- | --- |
| `POST /sync/mutations` | **Phase 1 — implemented** (this PR: `apps/server/src/api/modules/sync/`). The write path. Batch (or single) outbox entries: `{id, entity, entityId, op, patch, baseVersion, schemaVersion, deviceId, clientTimestamp}`. One Postgres transaction per entry: (1) check `applied_mutations` → return stored result on replay; (2) check tenant + RBAC + `baseVersion` → 409 on conflict; (3) re-validate everything server-side; (4) apply + write audit + bump `version`; (5) insert `applied_mutations` + append to `change_log`. Return per-entry `{id, status: applied\|duplicate\|conflict\|failed, serverVersion, serverEntity?, reason?}`. Never trust client-computed totals, balances, tax or prices — recompute from server master data / snapshots stored at capture time. |
| `GET /sync/pull?checkpoint=<opaque>&limit=500` | **Phase 1 — implemented** (this PR). Delta sync. Returns `{changes: [{entity, id, op: upsert\|delete, data, version, changeId}], checkpoint, hasMore, syncWindowEnd}`. Consistent snapshot in one transaction. Changes come from `change_log`, not `updated_at` scans. Filter by tenant + scope. Pull related tables together (invoice + lines in one response). |
| `GET /sync/bootstrap?tenantId=…` | **Phase 2 — implemented** (this PR: `apps/server/src/api/modules/sync/`). Full sync for a new device / expired cursor / new scope. Paginated snapshot of everything in scope + initial checkpoint. Never 410s. Counts per entity + pending-capture count. On the phone, `bootstrapDevice` pages it and the caller replaces its local store, then advances its checkpoint.
| `GET /sync/status` | **Phase 1 — implemented** (this PR). Per-device sync state: `{deviceId, tenantId, lastCheckpoint, lastSyncAt, pendingCount, schemaVersion, serverTime}`. |
| `GET /sync/conflicts/:mutationId` + `POST /sync/conflicts/:mutationId/resolve {resolution: keepMine\|keepTheirs\|merge, patch?}` | **Phase 2 — implemented** (this PR). Human resolution for 409s. Returns server version, base version, field-level diff, and the rule that fired. Resolution is itself an idempotent mutation (new key, `baseVersion` = server version). The phone's patch is stored with the failed result so the conflict view can show both sides. |
| `POST /sync/attachments/presign` + `PUT <signed URL>` | **Phase 2 — implemented** (this PR). Photos / PDFs / receipts. Separate from the outbox; attachment row created in the same local tx as its parent record; server verifies size / type / tenant on presign. Hand-rolled SigV4 presigned PUT (Web Crypto, no SDK); server-chosen tenant-scoped key, 15-minute expiry, 10 MiB cap, image/jpeg + image/png + image/webp + application/pdf only. No server-side confirm endpoint yet — uploaded objects are unreferenced until Phase 3. |
| Existing `POST /invoices`, `POST /payments`, `POST /stock-movements`, … | Make every money/stock POST idempotent. Accept `Idempotency-Key` header (same `applied_mutations` mechanism). This also protects online retries. |

### Server-side validation and re-posting

- Re-validate at replay time, not capture time. An offline invoice
  captured when stock was 10 may replay when stock is 2, the price
  changed, the fiscal period closed, or the customer's credit limit
  was exceeded. Re-check: stock availability (at replay), price/tax
  snapshot vs current master (reject or re-price explicitly — never
  silently re-price), credit limit, period open, duplicate invoice
  number (unique per tenant), double-entry balance (debits ==
  credits), and RBAC (can this user still post?).
- Re-posting: posting is a server transaction that (a) inserts the
  journal / stock movement, (b) updates derived balances from the
  movement log (`SUM`), (c) writes the audit row, (d) records the
  idempotency key — all or nothing. If the same mutation replays,
  return the original `postingId` (duplicate, not a second posting).
  If validation now fails, mark the mutation `failed` with a reason
  and surface it on the record — do not silently drop it, and do
  not retry it forever (it blocks the FIFO queue behind it).
- Corrections are reversing entries, never edits. A posted journal /
  stock movement is immutable.
- Schema evolution: accept `schemaVersion` N−1 / N−2 payloads for
  weeks; an `upgrade()` step on the server migrates old patches
  before applying them.

### Drizzle tables to add

```sql
change_log (change_id BIGSERIAL PK, tenant_id, entity, entity_id, op, payload JSONB, actor_id, device_id, created_at)
applied_mutations (idempotency_key TEXT PK, tenant_id, result JSONB, created_at)
tombstones (table_name, row_id, tenant_id, deleted_at) -- or soft-delete deleted_at on each table
sync_state (tenant_id, user_id, device_id PK, last_checkpoint TEXT, last_sync_at, schema_version INT)
audit_log (append-only; who, what, when, before/after, actor_id, device_id, tenant_id, idempotency_key, server timestamp)
```

`change_log` and `applied_mutations` are written in the same
transaction as the data change. `audit_log` is append-only; a
hash-chained log (each entry chained to the previous with SHA-256)
gives tamper evidence for fiduciary / accounting use.


## 7b. Phase 1 status — capture vs posting (2026-11-30, PR: sync Phase 1)

Agreed with the user: offline POS **captures**, it never posts.
Posting to the ledger is server-only, on replay.

POS flow (Phase 1): offline sale → pending invoice + pending payment
+ pending stock movement on the phone → reconnect → replay via
`POST /sync/mutations` → **captured** (or failed with a visible
reason). The phone shows every capture as pending, not paid, with its
sync time; local available stock = server stock minus pending
reservations.

What replay does in Phase 1, per entity:

- Sales-order draft → a real `sales_order` row, status DRAFT
  (delegated to the sales-order service, which re-validates and
  recomputes totals server-side).
- Sales-invoice draft → a `sync_captures` row, status CAPTURED. There
  is deliberately no posted invoice behind it: the existing
  sales-invoice create path rejects DRAFT orders and requires POSTED
  delivery lines, so no honest domain row exists yet.
- Customer-payment capture → a `sync_captures` row, status CAPTURED,
  `expiresAt` = capturedAt + 72h. A capture is a promise, like
  Square: after 72h it is EXPIRED, never posted, and the seller
  bears it. Sign-out / deleting the app with a pending outbox loses
  it — the phone warns before sign-out.
- Stock movement → a `sync_captures` row, status CAPTURED, as an
  append-only delta (e.g. −1, warehouse_id, reason), never
  "new stock = 7". No stock is deducted.

What replay re-validates in Phase 1: envelope (schema version,
writability, baseVersion), patch shape, customer active, item
exists + active, warehouse/location exists, payment 72h expiry.
What it does NOT yet re-validate (Phase 2 promotion must):
balance-level stock availability at replay, price/tax snapshot vs
current master, credit limit, fiscal period open, duplicate invoice
number, double-entry balance. A capture is therefore never a promise
that stock exists or that the price still holds.

Phase 2 (this PR): promotion of a capture to a posted domain
document — new offline-draft paths in sales-invoice /
customer-payment, the stock engine's locked-balance availability
check, then post in one server transaction and flip the capture to
PROMOTED with the posted document id; `GET /sync/bootstrap`,
conflict endpoints, attachment presigning. See
`apps/server/src/api/modules/sync/SPEC.md` §§2, 5, 7, 9.

## 7c. Phase 2 status — capture promotion (2026-11-30, PR: sync Phase 2)

Promotion is explicit, not automatic on replay:
`POST /sync/captures/:captureId/promote`. A failure is data
(payload status FAILED + domain `reasonCode`), not an HTTP error;
only a missing capture (404) or a forbidden caller (403) fails the
call. A replay of a PROMOTED capture returns its original
`posted_document_id`, never a second posting. Corrections are
reversing entries only.

Promotion path, per entity:

- Invoice capture → confirm the DRAFT order (re-validated by the
  sales-order service) → create + post a delivery (stock deducted
  by the stock engine's locked-balance check, COGS journal) →
  `createFromDelivery` + `post` the invoice (journal Dr AR / Cr
  revenue + VAT). The captured price/tax snapshot is compared
  exactly against the order lines — a mismatch fails with
  `SYNC_PROMOTION_PRICE_MISMATCH`, never silently re-priced.
  Recovery after a crash mid-saga uses the notes marker
  `Offline sync capture <captureId>` written on the delivery and
  the invoice: re-run reuses a POSTED delivery, posts a DRAFT
  delivery, or completes from a POSTED/DRAFT invoice.
- Payment capture → invoice-first (the invoice must be promoted
  before its payment), 72h expiry re-checked at promotion, then
  create + post with the captured amount as-is (a smaller amount
  is a partial payment; above outstanding is rejected by the
  payment service).
- Stock movement → one server transaction: `stockMovementService.post`
  with the sync transaction, `sourceType: "sync_capture"`,
  `sourceId`: capture id (source-once guard). Only unambiguous
  single-side types promote (sale, purchase_return,
  assembly_consume from-side; purchase, sale_return, opening,
  assembly_produce to-side). `transfer` (needs both sides) and
  `adjustment` (needs a direction) fail visibly with
  `SYNC_PROMOTION_UNSUPPORTED` — Phase 3 needs a direction / both
  sides in the capture schema.

Also in this PR: sales-order `create` now threads a transaction
through (helpers already accepted one), so sales-order delegation
commits in the same transaction as the idempotency claim +
`change_log` — the Phase 1 crash window is closed. `GET
/sync/bootstrap` (full snapshot, paginated, never 410s) and
`pullOrBootstrap` on the phone (410 from pull → bootstrap +
replace local store). Conflict endpoints + resolution UI
(keepMine / keepTheirs / merge; resolution is an idempotent
mutation). Attachment presign (SigV4 PUT, 15 min, 10 MiB, 4
types) + an in-memory upload queue on the phone — the queue is
not durable yet (no mobile migration was generated), and there is
no server-side confirm endpoint; uploaded objects are
unreferenced until Phase 3.

Known Phase 2 limits (see the SPEC before relying on this):
invoice/payment promotion is a saga, not one transaction — a
crash mid-saga leaves visible orphan DRAFTs (deletable online),
recovered via the notes marker, not prevented; concurrent promotes
of the same capture are not locked out. Credit limit and
fiscal-period-open are NOT verified by promotion (no such check
was found in the domain services). Migration 0056 renumbered to
0057 (dev took 0056 for purchase-return); Phase 2 adds 0058. The
branch is 2 behind dev — rebase before merging, then regenerate
the 0057/0058 snapshots with `drizzle-kit generate`. Nothing in
Phase 2 was build/test-run in the authoring VM — see SPEC §8 for
the merge checklist.

Known Phase 1 limits (see the SPEC before relying on this):
sales-order delegation is not atomic with the idempotency claim
(the sales-order service takes no transaction, so a crash between
its commit and the claim write can double-create on retry); Neon
HTTP has no real transactions in production (a WebSocket pool
stands in) and the local test proxy does not roll back; no RLS
was verified in this repo — tenant isolation is service-level
`org_id` scoping. Nothing in Phase 1 was build/test-run in the
authoring VM — see SPEC §8 for the merge checklist.

Route shape (lead-module pattern): the sync router is mounted at
`/sync` and each route carries its full path, e.g.
`POST /sync/organizations/{orgId}/sync/mutations` (final URL
`{EXPO_PUBLIC_API_URL}/sync/organizations/{orgId}/sync/mutations`,
with `/api` in the base URL). `EXPO_PUBLIC_API_URL` must include
the `/api` prefix.

## 7d. Phase 3 status — hardening (2026-11-30, PR: sync Phase 3)

Rebased onto current dev (migrations 0066/0067/0068; journal 69
entries, idx 0–68; no orphans — dev took 0065 (`0065_assembly_orders`) since the
consolidation, so sync moved up one more number and the P2 `when`
values could not be kept) and hardened:

- Promotion lease: a promote claims the capture (PROMOTING +
  15-minute lease, one atomic UPDATE … RETURNING); a second
  concurrent promote gets `SYNC_PROMOTION_IN_FLIGHT` (409).
  A stale lease is recoverable (`POST /sync/captures/:captureId/recover`
  → FAILED, retryable). The saga is still multi-transaction —
  the lease prevents double-promotion, it does not make promotion
  atomic; orphan DRAFTs stay visible online and deletable.
- `transfer` / `adjustment` promotion: both sides per transfer
  line, patch-level `direction` (`gain` / `loss`) for adjustments.
- Fiscal-period pre-check (`SYNC_PERIOD_CLOSED`, early, before
  the saga). Duplicate invoice number (5-attempt retry) and
  double-entry balance (`JOURNAL_ENTRY_UNBALANCED`) verified in
  the domain. Credit limit: deliberately NOT built — no such
  domain rule exists (no field, no threshold, no agreed rule),
  so promotion cannot invent one; see SPEC §2b.
- Attachment confirm (`POST /sync/attachments/:key/confirm`):
  signed HEAD verification (exists, size/type match) + parent
  link; presign persists a row, unconfirmed uploads are surfaced
  by health/reconciliation. Durable phone queue in the Phase 3
  mobile patch (the Phase 2 in-memory queue is replaced).
- PowerSync Sync Streams: SQL defined in `sync.powersync.ts`
  (verified against the real schema — no `stock_balances` table
  exists, balances are derived from movements) + token endpoint
  (`GET /sync/powersync/token`, HS256 JWT, 1h). NOT a live
  deployment: the streams must be created in PowerSync Cloud /
  self-hosted config and the key configured, or the endpoint
  503s and the phone uses checkpoint pull.
- Reconciliation job + `GET /sync/health` (counts, stale leases,
  unconfirmed attachments, last sync per device, latest run,
  audit-chain verdict). Hash-chained audit log
  (`sync_audit_chain`, best-effort appends; the activity log
  stays the primary trail).
- RLS test suite (`sync.isolation.spec.ts`): cross-tenant sync
  isolation proven at the service level. RLS itself is NOT
  enabled (see §8).

Known Phase 3 limits (see the sync SPEC §10 before relying on
this): nothing in Phases 1–3 was build/test-run in the
authoring VM; no live PowerSync deployment; no scheduled-job
runner loop yet (the reconciliation row is seeded but nothing
reads `scheduled_jobs` on schedule); no real S3 upload/confirm
run; promotion is still a saga, not one transaction; background
sync on the phone is not built.

## 8. PowerSync Sync Streams, RLS, security

- Sync Streams are SQL-like, with JWT params (tenant, user,
  warehouse). Scope every stream by the tenant in the JWT, evaluated
  server-side. A `pull` query missing a tenant filter syncs another
  tenant's ledger to a phone — test cross-tenant pull/upload
  explicitly (tenant A token must get 403 / empty for tenant B data,
  and its mutations must never land in B's `change_log`).
- Every table gets `tenant_id` (here: `org_id`); the plan's
  original RLS prescription was checked in Phase 3 and is NOT
  what ships: no RLS policy exists in any migration, and the
  opt-in policies (`packages/db/drizzle/rls/sync_rls.sql`) are
  not applied, because the server runs stateless Neon HTTP and
  cannot carry a per-connection `SET app.org_id` to the next
  query. Tenant isolation is service-level `org_id` scoping,
  proven by `sync.isolation.spec.ts` (cross-tenant pull /
  bootstrap / health / promote / recover / conflict return
  nothing or fail). If RLS is ever enabled, the app must set
  the setting per request/transaction first, and the isolation
  spec must gain a live-DB test — do not cite RLS as protection
  until then.
- Gaining / losing access: when a user leaves a tenant / warehouse,
  the delta query stops returning its rows — the device must be told
  to delete them (PowerSync removes data on access loss; a custom
  implementation needs an explicit purge instruction / tombstone).
  On logout, wipe the local DB; on role revocation, purge on next sync.
- Roles are server-enforced on the upload endpoint; a phone's cached
  role is a UI hint only, and it expires.
- Encryption at rest: SQLCipher (AES-256) via expo-sqlite
  `useSQLCipher` / op-sqlite; key in iOS Keychain / Android Keystore
  via `expo-secure-store` (never hard-code, never ship in the bundle).
  Attachments: store outside `Caches` / `tmp` (iOS can purge them).
- Tokens outlive offline periods: a refresh token may expire while
  the phone is offline for weeks. Keep the outbox, prompt re-auth,
  resume — never clear local data on a 401, and warn before sign-out
  deletes a DB that still has pending writes.
- Transport: TLS 1.3; certificate pinning if the threat model
  warrants it; signed URLs for attachments (short expiry,
  tenant-scoped path).
- Device time is untrusted: record `clientTimestamp` for UX, but
  order and date the books by server time. Clock drift is also why
  LWW must use server receive time / HLC.
- Reconciliation: a scheduled server job that compares `change_log` /
  ledger against derived balances and flags drift. Expose a
  per-tenant "sync health" view: pending count, last sync, failed
  mutations with reasons. Phase 3 ships this as
  `runReconciliation` + `GET /sync/health` (daily
  `scheduled_jobs` key `sync_reconciliation`, plus a manual run
  endpoint) — with one honest scope cut, documented in the sync
  SPEC §9: it checks PROMOTED-without-change_log, stale leases,
  old FAILED captures, the audit chain, unconfirmed attachments
  and tombstones past retention. It does NOT recompute derived
  ledger balances (no domain port exposes a recomputable
  balance), and it never auto-corrects: drift is flagged for a
  human.

## 9. Test matrix — before launch

1. 100 edits offline, reconnect — server and phone identical, zero lost.
2. Same record edited on two phones, both offline, then sync both —
   result matches the written conflict rule, and the loser can see
   what happened.
3. Kill the app mid-sync (mid-drain) — reopen, zero lost, zero duplicated.
4. 20 attachments on a slow network — small writes behind them still sync.
5. Cross-tenant pull/upload with tenant A's token — 403 / empty,
   nothing lands in B.
6. Device clock set +2 days / −2 days — no LWW inversion, no
   mis-dated ledger entries.
7. Sign out with pending outbox — warning shown, data not silently
   destroyed; re-login resumes.

## 10. What NOT to do

- Do not build bidirectional CRDT sync for ledgers.
- Do not overwrite balances or stock counts from a phone.
- Do not use device clocks for ordering or LWW.
- Do not use `updated_at` as a sync cursor.
- Do not retrofit sync semantics into every CRUD endpoint.
- Do not silently re-price, silently drop a failed mutation, or
  retry a permanent failure forever.
- Do not clear local data on a 401, and do not lose pending payments
  on sign-out.
- Do not start on Realm, WatermelonDB, Firestore, Electric-alone,
  TanStack DB alone, or Couchbase Lite as primary.

## 11. Open questions

- Number of tenants / users, expected offline duration (hours vs
  weeks — drives tombstone / idempotency retention; 90 days assumes
  weeks-long offline is possible; tighten to 30 days if offline is
  only ever hours).
- Whether card payments are taken offline (drives whether
  Square / Stripe-style decline-risk handling is needed).
- PowerSync Cloud region / data residency, and whether the FSL
  licence or $49/mo Pro tier is acceptable — if not, use the
  expo-sqlite + Drizzle fallback with the same mutation API.
- Electric Cloud future was not verified against a primary
  announcement; it does not affect the recommendation.

