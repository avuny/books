# Mobile App — Implementation Plan

Update 2026-11-30 (Option A): Phase 1 rebased onto dev 569137b as branch feat/sync-phase1-v2 (fresh re-apply, supersedes PR #313). Migration renumbered 0055 -> 0056_sync_tables.sql (dev took 0055 for crm_opportunities); journal idx 56 + snapshot 0056 added. Fixed orgRef import, unique-index SQL, and org FKs. Verification here was parse-only (30 TS files, 0 syntax errors); build/typecheck/lint/tests/migration apply still NOT run — drizzle-kit generate must confirm the hand-built snapshot before merging.

Status: Phase 0 + Phase 1 (code) done; Phase 1 not yet run — see the
Phase 1 section and the sync SPEC §8 merge checklist.
Branch: `dev` is the recent branch; Phase 1 work is on
`feat/sync-phase1` into `dev`.
Related: `docs/modules/mobile/SPEC.md`,
`docs/modules/mobile/OFFLINE-SYNC-PLAN.md`,
research report `workspace/research_notes/offline-sync-2026-20261130-0620/report.md`.

## Phase 0 — Design (about 1 week)

- Decide the conflict rule per table first, then the library.
  Write the one-page table in `OFFLINE-SYNC-PLAN.md` section 4
  into the repo and get it reviewed before choosing a library.
- Classify every entity: reference vs financial vs terminal-state.
- Design the idempotency + `change_log` + `audit_log` schema in
  Drizzle (`change_log`, `applied_mutations`, `tombstones`,
  `sync_state`, `audit_log`).
- Decide sync-token / tombstone retention: 90 days (assumes
  weeks-long offline is possible; tighten to 30 days if offline
  is only ever hours).
- Decide offline scope: which tenants / warehouses sync to which
  device, and the purge-on-revoke rule.
- Decide PowerSync Cloud vs fallback (expo-sqlite + Drizzle +
  hand-written outbox). PowerSync Cloud Pro from $49/mo (Free $0
  to prototype, deactivates after 1 week idle) — verify pricing
  at purchase time. If $49/mo, an extra hosted service, or the FSL
  licence is a blocker, use the fallback with the same mutation API.
- Deliverable: this plan + the decision table, reviewed.

## Phase 1 — MVP sync (implemented 2026-11-30, NOT yet run — see below)

Status: code written in the sync Phase 1 PR (branch
`feat/sync-phase1`, into `dev`). No build, typecheck, lint,
migration, or test run was possible in the authoring VM — the merge
checklist in `apps/server/src/api/modules/sync/SPEC.md` §8 must be
worked through first (drizzle-kit generate + diff of migration
0055, seed the registry `sync` module, run the contract + server
unit tests, run the integration tests against a database, mobile
`db:generate` + typecheck + tests + a dev-build smoke test).

Capture vs posting (agreed 2026-11-30): offline POS captures a
pending invoice + pending payment (never Paid) + append-only stock
movements/reservations; posting is server-only, on replay. Pending
payments expire 72h after capture (Square rule, seller bears it);
sign-out with a pending outbox warns and must not wipe silently.

- Local SQLite as sole UI source (Drizzle `useLiveQuery` on
  expo-sqlite); outbox (or PowerSync upload queue).
- Server: `POST /sync/mutations` with `applied_mutations` + server
  re-validation; `GET /sync/pull` with checkpoint + tombstones;
  `change_log`, `applied_mutations`, `sync_state`, `sync_captures`,
  `tombstones` tables in Drizzle (migration `0056_sync_tables.sql`).
  Sales-order drafts delegate to the sales-order service (real DRAFT
  rows); invoice drafts, payment captures and stock movements land
  as `sync_captures` (status CAPTURED) — promotion to posted
  documents is Phase 2, because the existing invoice/payment create
  paths reject DRAFT orders and unposted invoices.
- Mobile: wired `src/lib/db/outbox.ts` drain (batch post,
  Idempotency-Key, attempts + backoff, 72h expiry check before
  send), `src/lib/sync/mutations.ts`, `src/lib/sync/checkpoint.ts`
  (Drizzle getCheckpoint + atomic apply + checkpoint advance, 410
  handling), per-record sync state in the UI (`pending / synced /
  failed` + "last synced …", pending-not-paid labelling), new
  offline tables (sales_orders, sales_invoices, customer_payments,
  stock_movements, item_categories, units, unit_collections,
  warehouses, warehouse_locations), `uuid` v7 for ids, Bearer auth
  on the API client. The mobile migration SQL still has to be
  generated (`pnpm db:generate`) — never hand-edit it. The mobile
  changes are delivered as `apps/mobile/phase1-sync.patch` in this
  PR (apply on `feat/mobile-scaffold`, PR #299, after it merges);
  they are not separate files on `dev`, where the mobile app does
  not exist yet.
- Generate the mobile API client from OpenAPI
  (`scripts/generate-openapi-client.ts`, Orval, mirroring web
  `api:generate`). — NOT done in Phase 1; the hand-written client in
  `src/api/sync.ts` targets the new endpoints until then.
- Wire the four example features (auth, item, dashboard, sales-order)
  end to end, online first, then offline. — NOT done in Phase 1.
- Deliverable: a phone that works offline for items and sales-order
  drafts, and syncs without double-posting. (Sales-order drafts:
  yes, via delegation. Invoices/payments/stock: captured, not
  posted — see OFFLINE-SYNC-PLAN.md §7b.)

Known Phase 1 limits: sales-order delegation is not atomic with
the idempotency claim (crash window can double-create on retry);
balance-level stock availability at replay is NOT re-validated yet;
no RLS verified; nothing was run. See the sync SPEC §§7–9.

## Phase 2 — Partial sync, conflicts, attachments — implemented (2026-11-30, PR: sync Phase 2)

- PowerSync Sync Streams for partial sync by tenant / warehouse
  (or the equivalent scope filter in the pull endpoint). — NOT
  done; scope filtering in pull is still the Phase 1 tenant +
  scope filter, no Sync Streams yet.
- Bootstrap + 410 resync (`GET /sync/bootstrap`). — Implemented
  on the server (paginated snapshot, never 410s) and the phone
  (`bootstrapDevice`, `pullOrBootstrap` in
  `src/lib/sync/promotion.ts`). The caller replaces its local
  store and advances its checkpoint only after durably applying a
  page.
- Conflict endpoint + human-resolution UI
  (`GET /sync/conflicts/:mutationId`,
  `POST /sync/conflicts/:mutationId/resolve`). — Implemented on
  the server (resolution is an idempotent mutation) and the phone
  (`src/features/sync/conflict-view.tsx`, keepMine / keepTheirs /
  merge).
- Attachment queue (signed URLs, `POST /sync/attachments/presign`).
  — Implemented on the server (hand-rolled SigV4 PUT presign,
  15 min, 10 MiB, 4 types) and the phone (in-memory queue in
  `src/lib/sync/attachments.ts`). NOT durable: no mobile
  migration was generated, and there is no server-side confirm
  endpoint yet — uploaded objects are unreferenced until Phase 3.
- Capture promotion (`POST /sync/captures/:captureId/promote`) —
  implemented on the server (confirm → delivery → invoice saga,
  invoice-first payment, single-tx stock) and the phone
  (`promotePendingCaptures`, `drainAndPromote`, promotion status
  in the sync status view). See OFFLINE-SYNC-PLAN.md §7c and the
  sync SPEC §§2, 5, 7, 9.
- Mobile changes are delivered as `apps/mobile/phase2-sync.patch`
  in this PR (apply on `feat/mobile-scaffold`, PR #299, AFTER the
  Phase 1 patch). It also reconciles the duplicated sync status
  view: Phase 1 added `features/sync/sync-status-view.tsx` while
  `lib/sync/sync-status-view.tsx` already existed on the scaffold;
  Phase 2 makes the lib copy canonical and the features copy a
  re-export shim.
- Background sync as a bonus — foreground + reconnect triggers are
  the reliable ones (Android min 15 min, iOS system-chosen,
  swiping away stops iOS tasks). — NOT done.
- Add the remaining web features one module at a time, in web order:
  party, warehouse, purchase-order, sales-invoice, customer-payment,
  vendor-bill, stock-movement, inventory-adjustment, and so on. —
  NOT done.
- Deliverable: full feature parity for the field workflows, with
  conflict UI. — Partial: conflict UI and promotion are done;
  feature parity is still open.

## Phase 3 — Hardening — implemented (2026-11-30, PR: sync Phase 3)

Server (branch `feat/sync-phase3`, rebased onto dev head `bacb1b5`;
migrations 0061/0062/0063; journal 64 entries — dev #330 took 0060
while this PR was being written):

- Promotion lease + recover endpoint (`SYNC_PROMOTION_IN_FLIGHT`,
  stale-lease recovery to FAILED). The saga is still
  multi-transaction — the lease prevents double-promotion, it
  does not make promotion atomic.
- Transfer / adjustment promotion (both sides per transfer line,
  `direction` for adjustments).
- Fiscal-period pre-check (`SYNC_PERIOD_CLOSED`); duplicate
  invoice number and double-entry balance verified in the domain.
  Credit limit deliberately NOT built (no domain rule exists).
- Attachment confirm endpoint + `sync_attachments` rows; signed
  HEAD verification; unconfirmed uploads surfaced by health.
- PowerSync Sync Streams (SQL in `sync.powersync.ts`) + token
  endpoint (`GET /sync/powersync/token`). NOT a live deployment:
  streams must be created in PowerSync Cloud / self-hosted
  config and the key configured.
- Reconciliation job (`runReconciliation`,
  `runSyncReconciliationJob`, daily `scheduled_jobs` seed) +
  `GET /sync/health` + manual run endpoint. Read-only: drift is
  flagged, never auto-corrected.
- Hash-chained audit log (`sync_audit_chain`; best-effort
  appends, activity log stays the primary trail).
- RLS test suite (`sync.isolation.spec.ts`) — service-level
  isolation proven. RLS itself NOT enabled (opt-in SQL only;
  stateless Neon HTTP cannot carry `app.org_id`).

Mobile (`apps/mobile/phase3-sync.patch`, applies on scaffold →
Phase 1 → Phase 2): promotion status (incl. PROMOTING +
stale-lease recovery), conflict UI updates, durable attachment
queue + confirm, bootstrap handling, PowerSync connector stub
(token endpoint when configured, checkpoint pull otherwise).

Still open: EAS builds, OTA updates, store submission; the
SPEC §8 merge checklist (build, typecheck, tests, migration on
a real DB, real S3, live PowerSync, job-runner wiring).
Deliverable: hardening complete in code, NOT launch-ready
until that checklist runs.

## Rough effort

These are rough, small-team estimates, not commitments. Phase 0:
about 1 week. Phase 1: several weeks — the mutation API and
re-validation are the bulk of the work, not the phone UI. Phase 2:
several weeks, dominated by feature parity and conflict UI.
Phase 3: 1–2 weeks. The sync protocol is about 2 endpoints, but
the edge cases are real — budget the test matrix in
`OFFLINE-SYNC-PLAN.md` section 9, do not cut it.

## What NOT to do

- Do not start on Realm, WatermelonDB, Firestore, Electric-alone,
  TanStack DB alone, or Couchbase Lite as primary.
- Do not build bidirectional CRDT sync for ledgers.
- Do not invent a third sync protocol — use PowerSync, or the
  expo-sqlite + outbox pattern with WatermelonDB's protocol as the spec.
- Do not retrofit sync semantics into every CRUD endpoint.
- Do not ship without the kill-mid-sync / two-phones / 100-edits
  tests passing.

