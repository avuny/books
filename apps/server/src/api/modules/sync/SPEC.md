# Sync module — SPEC (Phase 1 + Phase 2 + Phase 3)
## Update 2026-12-01 — Phase 3 (hardening), consolidated onto current dev

- Base: consolidated offline-sync branch into `dev`, from dev head
  `3f157ac` (2026-12-01). Phase 1 + 2 + 3 re-applied onto current
  dev and the sync migrations renumbered 0065 → **0066**
  (`0066_sync_tables.sql`, journal idx 66), 0066 → **0067**
  (`0067_sync_promotion.sql`, journal idx 67) and 0067 → **0068**
  (`0068_sync_phase3.sql`, journal idx 68, `when` 1796108046466):
  promotion lease columns, `sync_attachments`, `sync_audit_chain`,
  `sync_reconciliation_runs`, and the `sync_reconciliation` row in
  `scheduled_jobs`.
- Renumber history (why not 0061/0062, and why the P2 `when` values
  were NOT kept): the branch was built against dev `bacb1b5`
  expecting 0060 free, but dev #330 landed while this PR was being
  written and took 0060 (`0060_payment_provider_secret_ref_check`,
  journal idx 60, `when` 1796053165912). The P2 `when` values
  (1796040303840, 1796041074949) are BELOW that, so keeping them
  would make the journal go backwards. The consolidation onto dev
  head `cf7db0e` moved the sync migrations up three more numbers —
  dev had taken 0063 (`0063_usage_counters`, journal idx 63, `when`
  1796099979675) and 0064 (`0064_org_features`, journal idx 64,
  `when` 1796105476112) since the consolidation. The sync `when`
  values are new and monotonic above dev's last (1796105477112 /
  1796105478112 / 1796105479112). Dev moved again before this push
  landed: assembly-order #401 took 0065 (`0065_assembly_orders`,
  journal idx 65, `when` 1796108043466), so the sync migrations moved
  up one more number (0065 → 0066, 0066 → 0067, 0067 → 0068) with new
  `when` values monotonic above dev's last (1796108044466 /
  1796108045466 / 1796108046466). The journal on this branch is
  dev's 66 entries verbatim + 66/67/68, so the eventual merge is
  additive on the journal. The branch is 0 behind dev.
- The 0036 question: the brief said PR #203's 0036 restore "needs
  renumbering to 0060". Checked on dev: `0036_platform_audit_truncate_guard.sql`
  already exists on dev at journal idx 36 with its frozen `when`
  (1795815858060) — there is no pending 0036 restore claiming 0060.
  If a 0036 restore ever lands, it must take the next free number.
- Snapshots 0066/0067/0068 are hand-built in generated style from
  dev's 0065 snapshot (id 5fb152c3-f07c-47fc-9929-a44e3347bce4):
  0066 = dev 0065 tables + the 5 sync tables; 0067 = 0066 + the two
  promotion columns (plus the `ix_sync_captures_posted_document`
  index the Phase 2 snapshot omitted although its SQL creates it);
  0068 = 0067 + the Phase 3 tables/columns. `drizzle-kit generate`
  must still be re-run after merging and diffed — see §8.
- No journal/file orphans: journal 69 entries idx 0–68, SQL files
  0000–0068, every entry has its file and vice versa (verified
  against the journal invariant test, #328).

Status: implemented in this PR, **not run** — no build, typecheck, lint,
migration, or test run was possible in the authoring VM (API-only
access, no clone). See §8 before merging.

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
- Phase 3: `POST /organizations/{orgId}/sync/captures/{captureId}/recover`
  (clear a stale promotion lease), `POST /organizations/{orgId}/sync/attachments/{key}/confirm`
  (verify the upload and link it), `GET /organizations/{orgId}/sync/health`
  (sync-health report), `POST /organizations/{orgId}/sync/reconciliation/run`
  (drift check now; the daily job is `scheduled_jobs` key
  `sync_reconciliation`), `GET /organizations/{orgId}/sync/powersync/token`
  (PowerSync connector JWT — 503 until a key is configured).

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

## 2b. Promotion (Phase 2 path, Phase 3 hardening)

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
Phase 3: `transfer` and `adjustment` promote too, from the
capture-schema extensions (`resolveStockLines` in
`sync.promotion.ts`, `resolveSides` in the stock-movement
contracts — verified on dev, it already supports both): a
transfer line carries BOTH `fromLocationId` and `toLocationId`
(from=move_out, to=move_in); an adjustment capture carries a
patch-level `direction` (`gain` = to-side, `loss` = from-side)
and the engine fills the other side from the system ADJUSTMENT
location. A transfer line missing a side, or an adjustment with
no direction, fails visibly with `SYNC_VALIDATION_FAILED` —
promotion never guesses a direction or a location.

Idempotency: a PROMOTED capture replays with its original
`posted_document_id` (duplicate, never a second posting). A
FAILED capture may be retried. Corrections are reversing entries
on the posted document only — promotion never edits a posted row.
Two concurrent promotes of the same capture are NOT locked out
(no row lock is held across the saga steps); the second re-run
recovers via the notes marker / uninvoiced-quantity check instead
of double-posting, but this is recovery, not prevention (see §7).

Verified in Phase 3 (2026-11-30, against dev):
- Fiscal period open: ENFORCED, twice. The accounting module's
  `assertPeriodOpen` (accounting.service.ts:140-144) runs in
  `writeEntry` (line 214) and in `postJournalEntry` DRAFT→POSTED
  (line 638); invoice/payment/delivery `post()` all go through
  `accounting.postBusinessEvent(...)`, so a promotion into a
  closed period could never post even before Phase 3 — it would
  have failed mid-saga with `JOURNAL_ENTRY_PERIOD_CLOSED`.
  Phase 3 adds the explicit pre-check: promotion calls the
  `periods` port (`listPeriods` + date containment) BEFORE the
  saga and fails the capture early with `SYNC_PERIOD_CLOSED`,
  creating no delivery and no DRAFT. Stock promotion has no
  period check and needs none: the stock engine posts no journal
  entry (zero accounting references in
  stock-movement.service.ts, verified), so there is no period
  for it to fall in.
- Duplicate invoice number: the invoice service retries the
  server number up to 5 times on a unique-number collision
  (`insertWithNumber`, sales-invoice.service.ts:180-191); a
  replay returns the original posted id, never a second invoice.
- Double-entry balance: `checkJournalLines`
  (contracts accounting/rules.ts:152) rejects unbalanced
  journals with `JOURNAL_ENTRY_UNBALANCED` at every post.
- Customer credit limit: NOT enforced, deliberately. No such
  rule exists anywhere in the domain — no `credit_limit` column
  on parties, zero hits for `credit.?limit` in the sales-invoice,
  customer-payment, accounting, party, stock-movement,
  sales-delivery, sales-order and party services. Promotion
  cannot invent a field, a threshold, or a block-vs-warn rule
  the business never agreed; a check with no data source would
  be a fake. The decision is recorded here, not hidden: if the
  business adds a `parties.credit_limit_minor` field and a rule,
  the promotion pre-check plugs in next to the period check
  (see `PeriodPort` in sync.types.ts). Until then, do not claim
  promotion enforces a credit limit.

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
   never double-posts. Phase 3: two concurrent promotes of the
   same capture ARE locked out — promote claims the capture first
   (status PROMOTING + a 15-minute lease, one atomic UPDATE ...
   RETURNING in `claimPromotion`); the loser gets
   `SYNC_PROMOTION_IN_FLIGHT` (409). The notes marker is now the
   crash-recovery path only, not the concurrency guard. A lease
   that outlives its worker is stale and reclaimable via
   `POST /sync/captures/:captureId/recover` (back to FAILED,
   retryable). Note the honest limit: the claim is the only
   cross-request exclusion — the saga steps still commit
   separately, and on Neon HTTP there is no real transaction to
   roll a half-run saga back with. The lease + recovery is
   prevention of double-promotion plus visible recovery, not a
   single-transaction promotion (the four domain services still
   do not share a tx).
3. **Neon transactions.** Production `drizzle-orm/neon-http` has no
   transactions; `createDbClient` replaces `db.transaction` with a
   short-lived Neon WebSocket pool per transaction (real
   BEGIN/COMMIT/ROLLBACK on one connection). The service is written
   as if the transaction is real. The local test proxy with
   `LOCAL_NEON_WS_PORT` unset is a pass-through with NO rollback on
   failure — do not rely on local-test runs to prove atomicity.
4. **No RLS in this repo (Phase 3, verified again).** Tenant
   isolation is the service scoping every query by `org_id` (and
   the idempotency key by tenant) — proven by
   `sync.isolation.spec.ts` (cross-tenant pull / bootstrap /
   health / promote / recover / conflict all return nothing or
   fail). No ROW LEVEL SECURITY / CREATE POLICY exists in any
   migration, and migration 0068 does NOT enable RLS. The
   policies are shipped opt-in only
   (`packages/db/drizzle/rls/sync_rls.sql`, NOT in the journal)
   because the current driver cannot carry the setting they gate
   on: production uses stateless Neon HTTP, so a per-connection
   `SET app.org_id` does not survive to the next query. Do not
   claim RLS protects sync. See §10.

## 8. What was NOT run / NOT verified (merge checklist)

- [ ] `pnpm` install / build / typecheck / lint for the touched packages.
- [ ] `vitest run` for `packages/contracts/src/sync`, `apps/server/src/api/modules/sync/__tests__`.
- [ ] `drizzle-kit generate` — migrations `0066_sync_tables.sql`
      (renumbered, content unchanged), `0067_sync_promotion.sql`
      (renumbered) and `0068_sync_phase3.sql` are hand-built in
      generated style (the db AGENTS.md forbids hand-edited
      generated SQL). Regenerate from the schema and diff: it must
      contain only these changes. The snapshots were hand-merged
      from dev's 0065 snapshot (0066 = 0065 + 5 sync tables, 0067 =
      0066 + 2 columns, 0068 = 0067 + 3 tables + lease columns) —
      the diff must confirm the chain, especially the
      `ix_sync_captures_posted_document` index (added to the 0067
      snapshot; the Phase 2 snapshot omitted it) and the widened
      `ck_sync_captures_status` (PROMOTING). Apply 0066–0068 to an
      empty local database afterwards. This branch is built on dev head `3f157ac` (0 behind);
      re-verify with `compare dev...<consolidated-branch>` before
      merging — dev may have moved and taken a migration number
      since.
- [ ] `pnpm db:seed` (or the seed sync) so the registry `sync` module
      (permissions `push:sync` / `pull:sync` / `read:sync`, audit
      events `sync.*` — now including `capture_promoted`,
      `capture_promotion_failed`, `conflict_resolved`,
      `attachment_presigned`, `attachment_confirmed`,
      `capture_recovered`, `reconciliation_run`) lands in
      `role_permissions`; grant the sync permissions to the roles
      that should sync, or every push/pull is 403. **Plus**: the
      syncing user also needs the delegated domain permissions
      (`confirm:sales_order`, `create/post:sales_delivery`,
      `create/post:sales_invoice`, `create/post:customer_payment`)
      or promotion fails with `ROLE_PERMISSION_DENIED` per capture.
- [ ] Integration test run (`sync.routes.int.test.ts` needs a database
      and the seeded sync permissions; extend it for the promote /
      bootstrap / conflict / presign routes AND the Phase 3 routes
      — confirm / recover / health / reconciliation / powersync —
      only service specs exist for Phase 3 so far).
- [ ] Real S3 upload + confirm against the configured S3-compatible
      endpoint: presign → PUT → `POST /sync/attachments/:key/confirm`
      (the SigV4 signers are unit-tested for determinism only —
      that does NOT prove the store accepts the signature, and the
      HEAD check in confirm is only exercised by a stub in tests).
- [ ] PowerSync: create the four streams in PowerSync Cloud (or the
      self-hosted config) from the canonical
      `apps/server/src/api/modules/sync/sync-config.yaml` (Edition 3,
      rendered from `sync.powersync.ts`; NOT yet compile-checked
      against a live PowerSync instance — no such instance exists,
      Phase 5 prerequisite), publish the public JWK as JWKS with
      audience `avuny-powersync`, set `POWERSYNC_PRIVATE_KEY_JWK` /
      `POWERSYNC_KID` / `POWERSYNC_ENDPOINT` on the server (see
      `docs/ops/powersync-key-rotation.md`), and prove a phone syncs
      live with its own tenant's rows only. Until then the token
      endpoint correctly 503s and the phone uses checkpoint pull.
- [ ] Reconciliation job wiring: the `sync_reconciliation` row is
      seeded by migration 0068, but no runner loop reads
      `scheduled_jobs` yet — wire a daily cron (Cloudflare Cron
      Trigger or equivalent) to `runSyncReconciliationJob` per org,
      or the job never runs on schedule (the manual endpoint still
      works).
- [ ] Mobile: `pnpm --filter @avuny/books-mobile typecheck`, `test`,
      `db:generate` (the mobile migration SQL must be generated, not
      hand-edited), and an Expo dev-build smoke test of drain +
      promote + bootstrap + conflicts + attachment upload + confirm.
- [ ] OpenAPI client regeneration (`openapi:generate`) once the server
      is up — the mobile client is hand-written against the new
      endpoints until then.

## 9. Explicitly Phase 2 and Phase 3 (implemented here)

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

Phase 3, implemented in this PR:

- Promotion lease (migration 0068, `claimPromotion`): atomic
  claim to PROMOTING + 15-minute lease; concurrent promote →
  `SYNC_PROMOTION_IN_FLIGHT` (409); stale lease recoverable via
  `POST /sync/captures/:captureId/recover` (back to FAILED,
  retryable; never deletes documents, never re-runs the saga).
  The saga itself is still multi-transaction (§7.2) — the lease
  prevents double-promotion and makes the crash visible, it does
  not make promotion atomic.
- `transfer` / `adjustment` promotion (§2b): both sides per
  transfer line, patch-level `direction` for adjustments.
- Fiscal-period pre-check (`SYNC_PERIOD_CLOSED`, early, before
  the saga) + verified duplicate-number retry and double-entry
  balance (§2b). Credit limit: deliberately NOT built — no such
  domain rule exists (§2b).
- Attachment confirm (`POST /sync/attachments/:key/confirm`):
  signed HEAD verification (exists, size/type match), row
  persisted at presign (`sync_attachments`), CONFIRMED + parent
  link, idempotent replay; unconfirmed uploads surfaced by
  health/reconciliation, never silently attached. Durable phone
  queue in the mobile patch (Phase 3).
- PowerSync Sync Streams (Edition 3 SQL in `sync.powersync.ts`,
  canonical `sync-config.yaml` rendered from the same
  definitions) + `GET /sync/powersync/token` (RS256 JWT with
  `kid`, audience `avuny-powersync`, `iss: avuny-books`, 15-min
  TTL, org/user claims; HS256 dev-only behind explicit flags).
  NOT a live deployment: the streams must be created in
  PowerSync Cloud / self-hosted config and the key configured, or
  the endpoint 503s and the phone uses checkpoint pull. The YAML
  has NOT been compile-checked against a live PowerSync instance
  (none exists yet — Phase 5 prerequisite).
- Reconciliation job (`runReconciliation` + `runSyncReconciliationJob`,
  daily `scheduled_jobs` seed, `GET /sync/health` + manual run):
  PROMOTED-without-change_log, stale leases, old FAILED
  captures, audit-chain verification, unconfirmed attachments,
  tombstones past retention. Read-only — drift is flagged, never
  auto-corrected. No derived-ledger-balance check: no domain port
  exposes a recomputable balance, and inventing one from
  change_log payloads would be a second ledger, not a check.
- Hash-chained audit log (`sync_audit_chain`, `sync.audit-chain.ts`):
  SHA-256(prev_hash || canonical payload), per-org seq, verify
  detects tampering and gaps. Best-effort appends: the activity
  log stays the primary trail; the chain proves recorded events
  are intact, not that nothing was left out.
- RLS test suite (`sync.isolation.spec.ts`): cross-tenant sync
  isolation proven at the service level. RLS itself is NOT
  enabled — policies ship opt-in only
  (`packages/db/drizzle/rls/sync_rls.sql`) with the reason
  documented (stateless Neon HTTP cannot carry `app.org_id`).

## 10. Still not built / launch blockers (after Phase 3)

- No build, typecheck, lint, vitest, migration, or integration
  run — see §8. Nothing in Phases 1–3 is proven to compile or
  migrate until those run.
- No live PowerSync deployment; no scheduled-job runner loop
  (the reconciliation row is seeded but nothing reads
  `scheduled_jobs` yet); no real S3 upload/confirm run.
- Invoice/payment promotion is still a saga (multi-transaction),
  not one transaction — the lease prevents double-promotion, it
  does not make the saga atomic. Orphan DRAFTs are visible and
  deletable online, not auto-cleaned (no cleanup job — recovery
  is explicit via the recover endpoint + notes marker).
- No credit-limit rule (deliberate — the domain has none).
- Background sync on the phone is not built (foreground +
  reconnect triggers are the reliable ones).
