# Mobile App — Implementation Plan

Status: plan, not implemented. Scaffold only.
Branch: `dev` is the recent branch.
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

## Phase 1 — MVP sync (scaffold → working)

- Local SQLite as sole UI source (Drizzle `useLiveQuery` on
  expo-sqlite); outbox (or PowerSync upload queue).
- Server: `POST /sync/mutations` with `applied_mutations` + server
  re-validation; `GET /sync/pull` with checkpoint + tombstones;
  `change_log`, `applied_mutations`, `sync_state` tables in Drizzle.
- Mobile: wire `src/lib/db/outbox.ts` drain, `src/lib/sync/mutations.ts`,
  `src/lib/sync/checkpoint.ts`, per-record sync state in the UI
  (`pending / synced / failed` + "last synced …"), SQLCipher.
- Generate the mobile API client from OpenAPI
  (`scripts/generate-openapi-client.ts`, Orval, mirroring web
  `api:generate`).
- Wire the four example features (auth, item, dashboard, sales-order)
  end to end, online first, then offline.
- Deliverable: a phone that works offline for items and sales-order
  drafts, and syncs without double-posting.

## Phase 2 — Partial sync, conflicts, attachments

- PowerSync Sync Streams for partial sync by tenant / warehouse
  (or the equivalent scope filter in the pull endpoint).
- Bootstrap + 410 resync (`GET /sync/bootstrap`).
- Conflict endpoint + human-resolution UI
  (`GET /sync/conflicts/:mutationId`,
  `POST /sync/conflicts/:mutationId/resolve`).
- Attachment queue (signed URLs, `POST /sync/attachments/presign`).
- Background sync as a bonus — foreground + reconnect triggers are
  the reliable ones (Android min 15 min, iOS system-chosen,
  swiping away stops iOS tasks).
- Add the remaining web features one module at a time, in web order:
  party, warehouse, purchase-order, sales-invoice, customer-payment,
  vendor-bill, stock-movement, inventory-adjustment, and so on.
- Deliverable: full feature parity for the field workflows, with
  conflict UI.

## Phase 3 — Hardening

- Reconciliation job (server compares `change_log` / ledger against
  derived balances and flags drift), sync-health dashboard.
- Hash-chained audit log.
- RLS test suite, cross-tenant sync tests.
- EAS builds, OTA updates, store submission.
- Deliverable: launch-ready, with the test matrix green.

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
