# Sync module — SPEC (Phase 1)
## Update 2026-11-30 — Option A (rebase onto current dev)

- Base: dev head `569137b` ("feat(web): dashboard restyle and widgets (#318)").
- Route: fresh branch `feat/sync-phase1-v2` from current dev, Phase 1 files re-applied (NOT an API merge into `feat/sync-phase1`, and NOT merged into dev). Old PR #313 is superseded; a new PR is opened from `feat/sync-phase1-v2`.
- Why fresh branch: dev landed `0055_crm_opportunities.sql` (journal idx 55) after Phase 1 branched, colliding with Phase 1's `0055_sync_tables.sql`, which also had NO journal entry and NO snapshot. A plain merge would have left two 0055 files and a migration drizzle would never apply.
- Fix: migration renumbered to `0056_sync_tables.sql`, journal entry idx 56 (`when` 1796040303840, tag `0056_sync_tables`), snapshot `meta/0056_snapshot.json` added (129 tables).
- Bugs found and fixed in verification (see §8): `tables.ts` imported `orgRef` from `../_helpers.js`, which does not export it — fixed to `../organization/organizations.js` (the pattern used by `crm-opportunities.ts`). SQL rendered the three `uniqueIndex()` as inline UNIQUE constraints and omitted the five `org_id` FKs — fixed to `CREATE UNIQUE INDEX` + FK constraints, matching `tables.ts` and the snapshot. `relations.ts` clarified: org FKs are real, domain entity_id refs are soft.
- Verification (parse-only, this VM): 30 TS files, 0 syntax errors; all JSON valid, en/ar parity exact; cross-checks pass (syncRoutes, 11 service imports, registry permissions, SQL = 5 tables). NOT run: build/typecheck/lint/vitest/migration apply — see §8. `drizzle-kit generate` MUST still be run locally before merging to confirm the hand-built 0056 snapshot, especially the `bigserial` change_id representation (no serial/bigserial column exists elsewhere in the repo to copy from).


Status: implemented in this PR, **not run** — no build, typecheck, lint,
migration, or test run was possible in the authoring VM (API-only
access, no clone). See §8 before merging.

## 1. What this module is

The offline-sync surface: the phone never writes through the ordinary
CRUD endpoints while offline. It writes to a durable local outbox and
replays it here:

- `POST /organizations/{orgId}/sync/mutations` — replay outbox entries.
- `GET /organizations/{orgId}/sync/pull?checkpoint=&limit=` — delta pull from `change_log`.
- `GET /organizations/{orgId}/sync/status?deviceId=` — per-device state.

Full protocol: `docs/modules/mobile/OFFLINE-SYNC-PLAN.md` §§4–7.

## 2. Capture vs posting (the corrected scope)

Offline POS **captures**; it never posts:

| Offline capture | Server state after replay (Phase 1) | Posted? |
| --- | --- | --- |
| Sales-order draft | Real `sales_order` row, status DRAFT (delegated to the sales-order service) | No — confirm is a separate server step |
| Sales-invoice draft | `sync_captures` row, status CAPTURED | No |
| Customer-payment capture | `sync_captures` row, status CAPTURED, `expires_at` = capturedAt + 72h | No — never Paid |
| Stock movement | `sync_captures` row, status CAPTURED (append-only delta, never "new stock = N") | No — no stock deducted |

The phone shows every capture as **pending, not paid**, with its sync
time; local available stock = server stock minus pending reservations.

**Why invoice/payment/stock are captures, not domain rows (verified
against the code, not assumed):** the existing sales-invoice `create`
rejects DRAFT orders and requires POSTED delivery lines
(`sales-invoice.service.ts` `createFor`); the customer-payment `create`
only allocates against POSTED invoices (`customer-payment.service.ts`
`buildAllocations`). There is no honest domain row to write for an
offline POS sale in Phase 1. Phase 2 adds offline-draft paths to those
services and a promotion step that, per capture, in one server
transaction: re-validates at replay (stock at replay, price/tax
snapshot vs current master, credit limit, period open, duplicate
invoice number, double-entry balance, RBAC), posts, and flips the
capture to PROMOTED with the posted document id. If validation fails
then, the capture is marked FAILED with a visible reason — never
silently dropped, never retried forever.

## 3. Idempotency (Stripe contract, 90-day retention)

- One UUIDv7 per outbox entry, generated on the phone before the first
  attempt; it IS the idempotency key, sent as the entry `id` and (for
  single-entry batches) as the `Idempotency-Key` header.
- Claim: `INSERT ... ON CONFLICT DO NOTHING RETURNING` inside the same
  transaction as the apply. Replay returns the stored result with
  status `duplicate`. Same key + different operation (hash over
  entity/entityId/op/patch/baseVersion/schemaVersion/deviceId — a
  retry that refreshes only `clientTimestamp` is the same operation)
  → per-entry `failed` / `SYNC_IDEMPOTENCY_CONFLICT` (422).
- A claim whose first attempt crashed mid-flight stores a placeholder
  result; a replay re-runs the apply instead of returning the
  placeholder forever. A concurrent identical request loses the claim
  race and gets `SYNC_IDEMPOTENCY_IN_FLIGHT`.
- Keys are scoped to the tenant (`org_id` on every row).

## 4. Versions and conflicts

- The server version of an entity is the `version` on its latest
  `change_log` row — **not** a column on the domain tables (no version
  column on domain rows was verified in this repo). First change = 1.
- `baseVersion` must equal the latest server version for updates /
  deletes, and be absent (or 0) for creates. Mismatch → per-entry
  `failed` / `SYNC_VERSION_CONFLICT` (409) with `serverVersion`.
- Reference data (item, party) is server-owned and read-only offline:
  mutations for it → `SYNC_ENTITY_NOT_WRITABLE` (422), failed with a
  visible reason.
- A batch always returns 200 with one result per entry (auth/tenant
  failures aside). Entries are processed sequentially, in outbox
  order — a delete never overtakes its create.

## 5. Re-validation at replay (Phase 1 — what is actually checked)

- Envelope: schema version (must be 1), entity writability, baseVersion shape.
- Sales order: fully delegated — the sales-order service re-validates
  customer, lines, warehouse/location, unit, prices, tax, and
  recomputes totals server-side. Client totals are ignored.
- Invoice/payment/stock captures: patch shape (contracts schemas),
  customer active (party service `assertActiveRole`), item exists +
  active, warehouse/location exists.
- Payment expiry: 72h hard expiry from `capturedAt`
  (patch → `clientTimestamp` → server receive time). Expired → capture
  stored with status EXPIRED + per-entry `SYNC_PAYMENT_EXPIRED`.
- **NOT checked in Phase 1 (Phase 2 promotion must check):**
  balance-level stock availability at replay (on-hand minus
  reservations, under the stock engine's locked-balance read);
  price/tax snapshot vs current master; credit limit; fiscal period
  open; duplicate invoice number; double-entry balance. The capture
  is therefore never a promise that stock exists or that the price
  still holds.

## 6. Pull / checkpoints / tombstones

- Pull reads `change_log` ordered by monotonic `change_id BIGSERIAL`,
  never `updated_at` scans. The checkpoint is that id, opaque to
  clients. `limit` defaults to 500, max 500; `hasMore` pages.
- Deletes are change_log rows (`op: "delete"`) plus a `sync_tombstones`
  row. A checkpoint older than the oldest retained tombstone → 410
  `SYNC_CHECKPOINT_EXPIRED` (the phone must bootstrap — Phase 2
  endpoint, not built here).
- `sync_state` stores the checkpoint the device *reports* (its last
  applied position), updated on pull — never the position just pulled.
- `GET /sync/status` `pendingCount` = server-side captures still
  awaiting promotion. It is NOT the phone's outbox size.

## 7. Atomicity limits (read before relying on this)

1. **Sales-order delegation is not atomic with the sync claim.**
   The sales-order service has no `tx` parameter, so its row commits
   separately from the claim + `change_log` write that follows it. A
   crash in that window leaves a committed order whose mutation key
   was never finalised, and a retry creates a SECOND order (new SO-
   number). Phase 2 must thread the transaction through the domain
   services (or add a server-side dedupe key) before this path
   carries money. Captures do not have this hole: capture row +
   change_log + final idempotency result commit in one transaction.
2. **Neon transactions.** Production `drizzle-orm/neon-http` has no
   transactions; `createDbClient` replaces `db.transaction` with a
   short-lived Neon WebSocket pool per transaction (real
   BEGIN/COMMIT/ROLLBACK on one connection). The service is written
   as if the transaction is real. The local test proxy with
   `LOCAL_NEON_WS_PORT` unset is a pass-through with NO rollback on
   failure — do not rely on local-test runs to prove atomicity.
3. **No RLS verified in this repo.** Tenant isolation is the service
   scoping every query by `org_id` (and the idempotency key by
   tenant). Do not claim RLS protects sync until it is verified/added
   (Phase 3).

## 8. What was NOT run / NOT verified (merge checklist)

- [ ] `pnpm` install / build / typecheck / lint for the touched packages.
- [ ] `vitest run` for `packages/contracts/src/sync`, `apps/server/src/api/modules/sync/__tests__`.
- [ ] `drizzle-kit generate` — migration `0056_sync_tables.sql` is
      hand-written in generated style (the db AGENTS.md forbids
      hand-edited generated SQL). Regenerate from the schema and diff:
      it must contain only this change.
- [ ] Apply 0056 to an empty local database.
- [ ] `pnpm db:seed` (or the seed sync) so the registry `sync` module
      (permissions `push:sync` / `pull:sync` / `read:sync`, audit
      events `sync.*`) lands in `role_permissions`; grant the sync
      permissions to the roles that should sync, or every push/pull
      returns 403.
- [ ] Integration test run (`sync.routes.int.test.ts` needs a database
      and the seeded sync permissions).
- [ ] Mobile: `pnpm --filter @avuny/books-mobile typecheck`, `test`,
      `db:generate` (the mobile migration SQL must be generated, not
      hand-edited), and an Expo dev-build smoke test of drain + pull.
- [ ] OpenAPI client regeneration (`openapi:generate`) once the server
      is up — the mobile client is hand-written against the new
      endpoints until then.

## 9. Explicitly Phase 2 (stubs, not half-working endpoints)

- `GET /sync/bootstrap` (full sync / 410 resync), conflict endpoints
  (`GET/POST /sync/conflicts/:mutationId`), `POST /sync/attachments/presign`.
- Capture promotion → posted invoice / payment / stock movement
  (needs offline-draft paths in sales-invoice / customer-payment and
  the stock engine's locked-balance availability check).
- PowerSync Sync Streams / connector + token endpoint; background sync.
- Reconciliation job, hash-chained audit log, RLS test suite.
