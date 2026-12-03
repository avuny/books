import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import type { SyncApi } from './api.js';
import type { SyncEngineName } from './types.js';
import type { PowerSyncConnectResult, PowerSyncTokenResponse } from './types.js';
import type { attachmentUploads, syncState } from './schema.js';
import type { Schema } from './schema.js';

/**
 * A SQLite run result — structurally expo-sqlite's
 * `SQLiteRunResult` (`{ lastInsertRowId, changes }`), mirrored
 * here so the package never imports expo-sqlite. The two shapes
 * are identical, so the app's `ExpoSQLiteDatabase<Schema>` is
 * assignable to `SyncDb` with no cast.
 */
export interface SyncRunResult {
  lastInsertRowId: number;
  changes: number;
}

/**
 * The Drizzle database the sync engine runs against. Both local
 * drivers expose this surface (select / insert / update / delete /
 * transaction, all awaited): the expo-sqlite driver on mobile and
 * the PowerSync Drizzle wrapper when the PowerSync engine owns the
 * store — the app's `getDb()` returns the instance for the
 * currently active engine, and the package never sees which file
 * it is. A bare union of the two driver types does NOT work here:
 * their transaction/select signatures are not jointly callable.
 * (The PowerSync instance is cast to the expo type at the app's
 * return site — that cast is the seam, mirroring client.ts.)
 */
export type SyncDb = BaseSQLiteDatabase<'sync', SyncRunResult, Schema>;

/** The transaction object Drizzle passes to a `db.transaction()` callback. */
export type SyncTx = Parameters<Parameters<SyncDb['transaction']>[0]>[0];

/**
 * PowerSync port — the only PowerSync surface the engine needs.
 * The SDK itself lives in the host app (React Native on mobile);
 * the package only knows this interface, so the checkpoint-pull
 * fallback works with no PowerSync at all. `subscribeStatus`
 * reports the SDK's download state; the engine fires its remote-
 * change listeners when a download finishes (downloading true →
 * false). `status()` is the live connection state for the
 * engine's `status()` mapping.
 */
export interface PowerSyncPort {
  getToken(orgId: string): Promise<PowerSyncTokenResponse | null>;
  connect(orgId: string): Promise<PowerSyncConnectResult>;
  disconnect(): Promise<void>;
  isInitialized(): boolean;
  subscribeStatus(
    listener: (status: { downloading: boolean }) => void,
  ): () => void;
  status(): { connected: boolean; connecting: boolean };
}

/**
 * Everything the sync engine needs from its host app, injected
 * once via `configureSync`. The package imports no app code, no
 * Expo / React Native code and no PowerSync SDK — the host
 * supplies:
 *
 * - `getDb` — the Drizzle SQLite database for the active engine.
 *   Called fresh on every use: the active file flips on an engine
 *   switch, so the package must never cache the instance.
 * - `api` — a `SyncApi` built with `createSyncApi(http)` over the
 *   app's HTTP client (auth, base URL and error mapping live in
 *   the app; errors surface as `SyncApiError`).
 * - `newId` — UUIDv7 for client ids / idempotency keys.
 * - `tables` — the `sync_state` and `attachment_uploads` tables.
 *   Their definitions live in this package's `schema.ts` (single
 *   source of truth) and are re-exported by the app's schema —
 *   the sync logic receives the table objects through the host,
 *   never by importing the app.
 * - `powerSync` — the PowerSync port (above).
 * - `setActiveDbEngine` — flip `getDb()` routing between the
 *   checkpoint file and the PowerSync file. Owned by the engine
 *   registry's claim path, never called directly from features.
 * - `ensurePowerSyncMigration` — the app's one-time single-DB file
 *   migration (expo file → PowerSync file), run before the first
 *   PowerSync connect.
 * - `powerSyncEndpointFallback` — env endpoint fallback for the
 *   token response (mobile: `EXPO_PUBLIC_POWERSYNC_URL`).
 */
export interface SyncHost {
  getDb: () => SyncDb;
  api: SyncApi;
  newId: () => string;
  tables: {
    syncState: typeof syncState;
    attachmentUploads: typeof attachmentUploads;
  };
  powerSync: PowerSyncPort;
  setActiveDbEngine: (name: SyncEngineName) => void;
  ensurePowerSyncMigration: () => Promise<unknown>;
  powerSyncEndpointFallback?: string;
}

let configuredHost: SyncHost | null = null;

/** Wire the host app into the package. Call once, before any sync function runs. */
export function configureSync(host: SyncHost): void {
  configuredHost = host;
}

/** The configured host. Throws until the app calls `configureSync`. */
export function getSyncHost(): SyncHost {
  if (!configuredHost) {
    throw new Error(
      'SYNC_NOT_CONFIGURED: call configureSync(host) before using @avuny/sync — see packages/sync/README.md',
    );
  }
  return configuredHost;
}

/** Test-only: drop the configured host (vitest isolates per file, not per test). */
export function resetSyncHost(): void {
  configuredHost = null;
}

/** The Drizzle database for the currently active engine. */
export function getDb(): SyncDb {
  return getSyncHost().getDb();
}

/** The configured sync API. */
export function getSyncApi(): SyncApi {
  return getSyncHost().api;
}

/** Fresh UUIDv7 for a client id / idempotency key. */
export function newId(): string {
  return getSyncHost().newId();
}

/** The injected `sync_state` / `attachment_uploads` tables. */
export function getSyncTables(): SyncHost['tables'] {
  return getSyncHost().tables;
}

/** The injected PowerSync port. */
export function getPowerSyncPort(): PowerSyncPort {
  return getSyncHost().powerSync;
}
