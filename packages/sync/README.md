# @avuny/sync

Reusable offline-sync engine for Avuny apps — the client side of the
server-authoritative sync in `apps/server/src/api/modules/sync/`
(`POST /sync/mutations`, `GET /sync/pull`, `GET /sync/bootstrap`,
captures + promotion, conflicts, presigned attachments, PowerSync
token). Extracted from `apps/mobile/src/lib/sync/` so other mobile
(and Electron) apps can use the same sync logic.

## What lives here

- `types.ts` — sync wire types (mutations, changes, captures, conflicts,
  health, PowerSync token).
- `schema.ts` — the offline SQLite schema for the synced domain
  (entity tables, `outbox`, `sync_state`, `attachment_uploads`).
  The app's `src/lib/db/schema.ts` re-exports these, so drizzle-kit
  migrations, `client.ts` and `migrate-to-powersync.ts` are untouched.
- `outbox.ts` — durable outbox (enqueue + local record in one tx).
- `checkpoint.ts` — checkpoint / delta pull + bootstrap replace
  (`applyChange`, `pullSince`, `replaceLocalStore`).
- `mutations.ts` — outbox drain (`drainOutbox`).
- `promotion.ts` — capture promotion, stale-lease recovery, bootstrap.
- `conflicts.ts` — version-conflict shapes + resolution bodies.
- `attachments.ts` — durable presign → PUT → confirm upload queue.
- `pos.ts` — pure POS helpers (72h payment expiry, local available qty).
- `engine.ts` — the `SyncEngine` seam: checkpoint engine + PowerSync
  engine, persisted-owner registry, one-owner switch.
- `signout.ts` — sign-out guard (never wipe with a pending outbox).
- `api.ts` — the sync API surface (`createSyncApi`), parameterised
  over an injected HTTP client.
- `host.ts` — the `SyncHost`: everything the engine needs from its
  host app, injected once via `configureSync`.

## The host contract

The package imports NO app code, NO Expo / React Native code and NO
PowerSync SDK. Everything platform- or app-specific arrives through
`SyncHost` (`configureSync` in `host.ts`):

- `getDb` — the Drizzle SQLite database (expo-sqlite on mobile,
  better-sqlite3 on Electron later). The engine flips routing between
  the checkpoint file and the PowerSync file via `setActiveDbEngine`.
- `api` — a `SyncApi` built with `createSyncApi(http)` over the app's
  HTTP client (auth, base URL, error mapping live in the app).
- `newId` — UUIDv7 generator for client ids / idempotency keys.
- `tables` — the `sync_state` and `attachment_uploads` tables. Their
  definitions live in this package's `schema.ts` (single source of
  truth) and are re-exported by the app's schema — the sync logic
  receives the table objects through the host, never by importing
  the app.
- `powerSync` — a `PowerSyncPort`: token mint, connect/disconnect,
  status subscription, live status. The React Native SDK lives in
  the app (`apps/mobile/src/lib/sync/powersync.ts`); the package
  only knows the port. The checkpoint-pull fallback needs no
  PowerSync at all.
- `ensurePowerSyncMigration` — the app's one-time single-DB file
  migration (expo file → PowerSync file), run before the first
  PowerSync connect.
- `powerSyncEndpointFallback` — env endpoint fallback for the token
  response (mobile: `EXPO_PUBLIC_POWERSYNC_URL`).

Errors from the HTTP layer surface as `SyncApiError` (with
`status`); the transport adapter maps the app's own error type
onto it. `getSyncHost()` throws `SYNC_NOT_CONFIGURED` until the
app calls `configureSync` — the app wires this in
`apps/mobile/src/lib/sync/host.ts`.

## Deliberately NOT in this package

- **Startup wiring** — `initSyncEngines` / `switchEngine` /
  `drainOutbox` / `promotePendingCaptures` still have zero app call
  sites. Wiring them into app startup is the next step, on top of
  this package.
- **Quota** — the POS `consumeDocumentQuota` call is a separate
  small server-side PR after this extraction.
- **Attachments storage** — the presign → PUT → confirm flow is
  unchanged here; whether the database-backed attachments decision
  covers sync's upload path is still an open question on #479.
- **UI** — `features/sync/` views and `sync-status-view.tsx` stay
  in the app.
