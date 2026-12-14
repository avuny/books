import { configureSync } from '@avuny/sync';
import { getDb, setActiveDbEngine, ensurePowerSyncMigration } from '../db/client';
import { syncState, attachmentUploads } from '../db/schema';
import { syncApi } from '../../api/sync';
import { newId } from '../ids';
import { powerSyncPort } from './powersync';

/**
 * Host adapter — the one place the app wires itself into
 * `@avuny/sync`. Runs at module load (imported as a side effect
 * by every `lib/sync/*` re-export below), so any sync import
 * configures the package before any sync function runs.
 *
 * - `getDb` — the Drizzle SQLite database for the active engine
 *   (expo file, or the PowerSync file after a switch).
 * - `api` — the sync API over the app's HTTP client (api/sync.ts).
 * - `newId` — UUIDv7 for client ids / idempotency keys.
 * - `tables` — `sync_state` / `attachment_uploads`; their
 *   definitions live in the package schema and are re-exported
 *   by the app's `lib/db/schema.ts`.
 * - `powerSync` — the PowerSync port (powersync.ts): the only
 *   place the PowerSync SDK is touched.
 * - `powerSyncEndpointFallback` — `EXPO_PUBLIC_POWERSYNC_URL`.
 */
configureSync({
  getDb,
  api: syncApi,
  newId,
  tables: { syncState, attachmentUploads },
  powerSync: powerSyncPort,
  setActiveDbEngine,
  ensurePowerSyncMigration,
  powerSyncEndpointFallback: process.env.EXPO_PUBLIC_POWERSYNC_URL,
});
