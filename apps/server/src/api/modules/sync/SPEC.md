# Sync module — SPEC (Phase 1 + Phase 2)
## Update 2026-11-30 — Phase 2 (capture promotion) on the Phase 1 v2 base

- Base: branch `feat/sync-phase1-v2` (PR #324 into `dev`, migration
  `0056_sync_tables.sql`), head `12b1c8d5`.
- Collision on rebase: dev has since taken 0056 for
  `0056_purchase_return.sql` (journal idx 56, `when` 1796026033975).
  This branch renumbers the sync-tables migration 0056 → **0057**
  (`0057_sync_tables.sql`, journal idx 57, tag `0057_sync_tables`,
  snapshot `meta/0057_snapshot.json` — content unchanged, still 129
  tables; `drizzle-kit generate` must be re-run after rebasing onto
  current dev, because the snapshot chain is now
  0055 → 0056_purchase_return → 0057 and the 0057 snapshot's
  `prevId` still points at the 0055 snapshot). The branch journal
  carries dev's idx-56 purchase-return entry verbatim so the merged
  journal stays sequential; the branch itself does NOT contain
  `0056_purchase_return.sql` (it is 2 behind dev) — rebase onto dev
  before merging, or the journal will conflict at merge time.
  Phase 2's own migration is **0058** (`0058_sync_promotion.sql`,
  journal idx 58): `sync_captures.posted_document_id` (uuid) +
  `promotion_error_code` (text) + index on `posted_document_id`.
  Its snapshot `meta/0058_snapshot.json` is hand-built from the
  0057 snapshot (same two columns added); regenerate it too.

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
- Phase 2: `POST /organizations/{orgId}/sync/captures/{captureId}/promote`
  (capture → posted document), `GET /organizations/{orgId}/sync/bootstrap`
  (full snapshot), `GET|POST /organizations/{orgId}/sync/conflicts/:mutationId[/resolve]`
  (version conflicts), `POST /organizations/{orgId}/sync/attachments/presign`
  (S3 presigned upload).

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
offline POS sale in Phase 1. Phase 2 promotes a capture (see §2b):
per capture, in server steps that each re-validate at promotion
time (stock at replay, price/tax snapshot vs current master, credit
limit, period open, duplicate invoice number, double-entry balance,
RBAC), posts, and flips the capture to PROMOTED with the posted
document id. If validation fails then, the capture is marked FAILED
with a visible reason — never silently dropped, never retried forever.

## 2b. Promotion (Phase 2 — the chosen path)

There is deliberately NO delivery reference in an invoice capture
(an offline POS sale has no posted delivery), and the ordinary
invoice `create` cannot be used for promotion: `createFor` rejects
DRAFT orders (`SALES_INVOICE_SALES_ORDER_CANCELLED`) and
`buildLines` requires POSTED delivery lines
(`SALES_INVOICE_DELIVERY_NOT_POSTED`) — and `post()` re-runs
`buildLines` from the stored lines' `salesDeliveryLineId`, so an
invoice created without delivery lines could never post either.
Bypassing those checks would silently invent a fulfilment that
never happened. The chosen path is therefore **confirm → delivery
→ invoice** (`sync.promotion.ts`, `promoteInvoice`):

1. Resolve the capture's `salesOrderId` (client UUIDv7) to the
   server order via `change_log` (`resolveServerId`). The order's
   create must have replayed first — otherwise FAILED /
   `SYNC_ENTITY_NOT_FOUND` ("sync its create first").
2. Check the captured price snapshot against the order lines
   (unit price, tax rate, discount amount/rate, warehouse, and
   quantity vs open-to-deliver, in base units, exact decimal
   strings). ANY mismatch → FAILED /
   `SYNC_PROMOTION_PRICE_MISMATCH`. The server never silently
   re-prices: invoice prices come from the order lines, never from
   the phone.
3. DRAFT order → `salesOrderService.confirm` (reserves stock under
   lock; insufficient stock fails here with the domain code).
   CONFIRMED → skip. CLOSED/CANCELLED → FAILED.
4. `salesDeliveryService.createForOrder` + `post` for the capture
   lines (quantities in the order unit, capture location or the
   order line's). Delivery post is what deducts stock, through the
   stock engine's locked-balance check
   (`STOCK_MOVEMENT_INSUFFICIENT_STOCK`), and posts the COGS
   journal. No separate stock movement is posted for invoice lines
   — that would double-deduct.
5. `salesInvoiceService.createFromDelivery` (uninvoiced quantity
   of the posted delivery, at the order's agreed prices) +
   `post` (journal Dr AR / Cr revenue + VAT; double-entry balance
   enforced by the accounting module; duplicate invoice numbers
   handled by the number-retry loop + unique constraint).
6. Flip the capture to PROMOTED with `posted_document_id` +
   a `change_log` upsert row (client id → server id remap, so the
   payment step can find the invoice), in one transaction.

Crash recovery: each step commits separately (a saga, not one
transaction — the four domain services do not share a tx; see
§7). A re-run finds what a crashed attempt already created by the
notes marker `Offline sync capture <captureId>` written on the
delivery and the invoice: a POSTED delivery is reused, a DRAFT
delivery is posted, a POSTED invoice with the marker completes
the promotion, a DRAFT invoice with the marker is posted. The
same marker is why a second invoice is not created for the same
delivery (`createFromDelivery` would otherwise see uninvoiced
quantity only on POSTED invoices and create a second DRAFT).

Payment promotion (`promotePayment`) runs invoice-first: the
payment service only allocates against POSTED invoices, so the
capture's `salesInvoiceId` (client uuid) is resolved through the
promotion's own `change_log` row; unresolved → FAILED /
`SYNC_ENTITY_NOT_FOUND` ("promote the invoice first"). Expiry is
re-checked at promotion (72h). The captured amount is used as-is;
the payment service rejects anything above the outstanding amount
(a smaller amount is a partial payment, not an error). Then
`create` + `post` (journal Dr cash/bank / Cr AR).

Stock promotion (`promoteStock`) is the only single-transaction
promotion: `stockMovementService.post(..., tx)` takes the
promotion transaction, so the movement, the capture flip and the
`change_log` write commit together. The locked-balance check runs
inside it. `sourceType`/`sourceId` are `sync_capture` / the
capture id — the engine posts a source once, so a replay can
never double-deduct. Only types whose real side is unambiguous
from the capture's single location promote: `sale`,
`purchase_return`, `assembly_consume` (from-side) and `purchase`,
`sale_return`, `opening`, `assembly_produce` (to-side).
`transfer` (needs both sides) and `adjustment` (needs a
direction) cannot be promoted from the current capture schema —
they fail visibly with `SYNC_PROMOTION_UNSUPPORTED` (Phase 3:
add a direction to adjustment captures).

Idempotency: a PROMOTED capture replays with its original
`posted_document_id` (duplicate, never a second posting). A
FAILED capture may be retried. Corrections are reversing entries
on the posted document only — promotion never edits a posted row.
Two concurrent promotes of the same capture are NOT locked out
(no row lock is held across the saga steps); the second re-run
recovers via the notes marker / uninvoiced-quantity check instead
of double-posting, but this is recovery, not prevention (see §7).

NOT verified / NOT enforced by promotion: a customer credit
limit, and a fiscal-period open check — no such check was found
in the sales-invoice, customer-payment, delivery, or stock
services, so promotion cannot claim to enforce them. If the
accounting module enforces period-open on journal posting, that
is where it would surface (as a posting failure); it was not
verified. Do not claim otherwise until it is checked.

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
- **NOT checked in Phase 1 (Phase 2 promotion checks):**
  balance-level stock availability at replay (on-hand minus
  reservations, under the stock engine's locked-balance read —
  via delivery confirm + delivery post for invoices, and via
  `stockMovementService.post(..., tx)` for stock captures);
  price/tax snapshot vs current master (promotion fails with
  `SYNC_PROMOTION_PRICE_MISMATCH`, never silently re-prices);
  duplicate invoice number (number-retry + unique constraint);
  double-entry balance (the invoice/payment post journals).
  Credit limit and fiscal-period open are NOT checked anywhere
  found — see §2b. The capture is therefore never a promise that
  stock exists or that the price still holds.

## 6. Pull / checkpoints / tombstones

- Pull reads `change_log` ordered by monotonic `change_id BIGSERIAL`,
  never `updated_at` scans. The checkpoint is that id, opaque to
  clients. `limit` defaults to 500, max 500; `hasMore` pages.
- Deletes are change_log rows (`op: "delete"`) plus a `sync_tombstones`
  row. A checkpoint older than the oldest retained tombstone → 410
  `SYNC_CHECKPOINT_EXPIRED` (the phone must bootstrap — Phase 2
  `GET /sync/bootstrap`, which never 410s).
- `sync_state` stores the checkpoint the device *reports* (its last
  applied position), updated on pull — never the position just pulled.
- `GET /sync/status` `pendingCount` = server-side captures still
  awaiting promotion. It is NOT the phone's outbox size.

## 7. Atomicity limits (read before relying on this)

1. **Sales-order create is atomic with the sync claim (Phase 2 —
   fixed).** `salesOrderService.create` gained an optional
   `opts: { tx }` (its helpers `buildLines` / `resolvePaymentTerm`
   / `assertCustomer` / `loadDto` and `repo.insertAggregate`
   already accepted `tx` — verified in the code, including that
   `insertAggregate` returns `number_taken` on a unique-number
   violation instead of throwing, so the number-retry loop is safe
   inside a tx). The sync service passes its claim transaction, so
   the order row, the `change_log` write and the final idempotency
   result commit together. When no tx is supplied the service
   behaves exactly as before (including its own audit; with a tx
   the caller audits). `update`/`delete` are NOT threaded — the
   domain service wraps them in its own transaction — but both are
   safe to re-apply by server id, and the claim still returns the
   stored result on replay.
2. **Promotion is a saga, not one transaction (invoice/payment).**
   Confirm, delivery create/post, invoice create/post, and payment
   create/post each commit in their own transaction; only the
   stock promotion runs in one transaction with its capture flip
   (the stock engine accepts a tx). A crash between steps leaves a
   posted delivery / DRAFT invoice / DRAFT payment behind; a re-run
   recovers via the notes marker (§2b), and an orphaned DRAFT is
   visible online and deletable — it is never silently dropped and
   never double-posts. Two concurrent promotes of the same capture
   are not locked out; recovery (not prevention) is what stops the
   double-post. A row lock / advisory lock on `sync_captures` is
   Phase 3.
3. **Neon transactions.** Production `drizzle-orm/neon-http` has no
   transactions; `createDbClient` replaces `db.transaction` with a
   short-lived Neon WebSocket pool per transaction (real
   BEGIN/COMMIT/ROLLBACK on one connection). The service is written
   as if the transaction is real. The local test proxy with
   `LOCAL_NEON_WS_PORT` unset is a pass-through with NO rollback on
   failure — do not rely on local-test runs to prove atomicity.
4. **No RLS verified in this repo.** Tenant isolation is the service
   scoping every query by `org_id` (and the idempotency key by
   tenant). Do not claim RLS protects sync until it is verified/added
   (Phase 3).

## 8. What was NOT run / NOT verified (merge checklist)

- [ ] `pnpm` install / build / typecheck / lint for the touched packages.
- [ ] `vitest run` for `packages/contracts/src/sync`, `apps/server/src/api/modules/sync/__tests__`.
- [ ] `drizzle-kit generate` — migrations `0057_sync_tables.sql`
      (renumbered, content unchanged) and `0058_sync_promotion.sql`
      are hand-written in generated style (the db AGENTS.md forbids
      hand-edited generated SQL). Regenerate from the schema and diff:
      it must contain only these changes. **Rebase onto current dev
      first**: this branch is 2 behind dev and its journal carries
      dev's idx-56 purchase-return entry without the file — the
      journal will conflict at merge time otherwise, and the 0057
      snapshot's `prevId` chain is only correct after the rebase.
      Apply 0057+0058 to an empty local database afterwards.
- [ ] `pnpm db:seed` (or the seed sync) so the registry `sync` module
      (permissions `push:sync` / `pull:sync` / `read:sync`, audit
      events `sync.*` — now including `capture_promoted`,
      `capture_promotion_failed`, `conflict_resolved`,
      `attachment_presigned`) lands in `role_permissions`; grant the
      sync permissions to the roles that should sync, or every
      push/pull is 403. **Plus**: the syncing user also needs the
      delegated domain permissions (`confirm:sales_order`,
      `create/post:sales_delivery`, `create/post:sales_invoice`,
      `create/post:customer_payment`) or promotion fails with
      `ROLE_PERMISSION_DENIED` per capture.
- [ ] Integration test run (`sync.routes.int.test.ts` needs a database
      and the seeded sync permissions; extend it for the promote /
      bootstrap / conflict / presign routes — only service specs
      exist for Phase 2 so far).
- [ ] Real S3 upload against the configured S3-compatible endpoint
      with a presigned URL from `POST /sync/attachments/presign`
      (the SigV4 signer is unit-tested for determinism only — that
      does NOT prove the store accepts the signature).
- [ ] Mobile: `pnpm --filter @avuny/books-mobile typecheck`, `test`,
      `db:generate` (the mobile migration SQL must be generated, not
      hand-edited), and an Expo dev-build smoke test of drain +
      promote + bootstrap + conflicts + attachment upload.
- [ ] OpenAPI client regeneration (`openapi:generate`) once the server
      is up — the mobile client is hand-written against the new
      endpoints until then.

## 9. Explicitly Phase 2 (implemented here) and Phase 3 (not built)

Phase 2, implemented in this PR:

- Capture promotion → posted invoice / payment / stock movement
  (§2b), idempotent replay, corrections by reversing entries only.
- Sales-order `create` tx threading (§7.1).
- `GET /sync/bootstrap` (full sync / 410 resync — a pull from the
  beginning, never 410s, plus per-entity counts).
- Conflict endpoints (`GET /sync/conflicts/:mutationId`,
  `POST /sync/conflicts/:mutationId/resolve`): the phone's patch is
  stored with the failed version-conflict result (under
  `_clientPatch` — not part of the wire `MutationResult`), the
  field-level diff is shallow/JSON-compared, and the resolution is
  itself an idempotent mutation (new key, `baseVersion` = server
  version; keepMine/merge re-apply through `postMutations`,
  keepTheirs claims the resolution id with no write).
- `POST /sync/attachments/presign`: hand-rolled SigV4 presigned PUT
  (Web Crypto, no SDK in the repo), tenant-scoped server-chosen
  key, 15-minute expiry, 10 MiB cap, photos/PDFs only. No
  server-side confirm endpoint yet — an uploaded object is
  unreferenced until Phase 3.
- Sync ports for invoice / payment / stock / delivery in `deps.ts`
  (`SyncServiceDeps` now has `deliveries`, `invoices`, `payments`,
  `stock` alongside `salesOrders` + `references`).

Phase 3 (stubs, not half-working endpoints):

- PowerSync Sync Streams / connector + token endpoint; background sync.
- Attachment confirm endpoint (verify the object exists, size/type
  match, and attach it to its document) + attachment rows.
- Promotion row lock / advisory lock for concurrent promotes of
  the same capture; orphan-DRAFT cleanup job.
- `transfer` / `adjustment` capture promotion (needs a direction /
  both sides in the capture schema).
- Credit-limit and fiscal-period-open checks at promotion (no such
  check was found in the domain services — verify where they live
  before claiming them).
- Reconciliation job, hash-chained audit log, RLS test suite.
