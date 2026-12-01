import { PowerSyncDatabase } from '@powersync/react-native';
import { DrizzleAppSchema } from '@powersync/drizzle-driver';
import { schema as drizzleSchema } from '../db/schema';
import { getPowerSyncDrizzleDb, POWER_SYNC_DB_FILENAME, registerPowerSyncDrizzleDb } from '../db/client';
import { syncApi } from '../../api/sync';
import { ApiError } from '../../api/client';
import type { PowerSyncTokenResponse } from './types';

/**
 * PowerSync — read sync only. Writes go through POST /sync/mutations
 * in src/lib/sync/mutations.ts, never through the sync channel.
 *
 * Phase 3 — the token endpoint exists now
 * (GET /sync/powersync/token, HS256 JWT, 1h, org/user claims), and
 * the four Sync Streams are defined server-side in
 * apps/server/src/api/modules/sync/sync.powersync.ts
 * (sync_reference, sync_sales_orders, sync_documents, sync_stock —
 * tenant/user/warehouse-scoped from the JWT). What is still NOT a
 * live deployment: the streams must be created in PowerSync Cloud
 * (or the self-hosted config) and `POWERSYNC_PRIVATE_KEY` /
 * `POWERSYNC_ENDPOINT` set on the server. Until then the token
 * endpoint answers 503 SYNC_POWERSYNC_NOT_CONFIGURED and the phone
 * keeps using checkpoint pull — live sync is an addition, never a
 * requirement, and the fallback in src/lib/sync/checkpoint.ts
 * (expo-sqlite + pull) stays the path.
 *
 * Expo Go is NOT supported for the native adapter — use a dev build
 * (`pnpm dev`). @powersync/adapter-sql-js is Expo Go only, alpha.
 *
 * Single database (PowerSync readiness, Phase 1d): the PowerSync
 * file (avuny-books-powersync.db) IS the app database when the
 * engine is 'powersync' — see src/lib/db/client.ts (getDb routing)
 * and src/lib/db/migrate-to-powersync.ts (one-time migration of the
 * outbox / syncState / pending captures / attachment queue from the
 * expo-sqlite file). Never open both files as live databases at
 * once: one file, one owner at a time.
 */
export const AppSchema = new DrizzleAppSchema(drizzleSchema);

/**
 * Build a PowerSyncDatabase for the app file. The encryption key is
 * optional: when the app has a SQLCipher key in SecureStore, pass
 * the SAME key the expo-sqlite file uses, so data stays encrypted
 * under one key. Today no key is wired anywhere (the expo-sqlite
 * file is opened without one — see src/lib/db/client.ts), so the
 * default singleton below is unencrypted, matching the file it
 * replaces. Do not invent a key here; the app must supply the real
 * one before the first connect when encryption is turned on.
 */
export function createPowerSyncDatabase(encryptionKey?: string): PowerSyncDatabase {
  return new PowerSyncDatabase({
    database: {
      dbFilename: POWER_SYNC_DB_FILENAME,
      sqliteOptions: encryptionKey ? { encryptionKey } : undefined,
    },
    schema: AppSchema,
  });
}

export const powerSyncDb = createPowerSyncDatabase();

// Drizzle over the same PowerSync SQLite file — same schema,
// same queries as the expo-sqlite fallback in src/lib/db/client.ts.
export const powerSyncDrizzleDb = getPowerSyncDrizzleDb(powerSyncDb);

// Let getDb() route to this instance when the engine is 'powersync'.
registerPowerSyncDrizzleDb(powerSyncDrizzleDb);

export async function connectPowerSync(getToken: () => Promise<string>) {
  await powerSyncDb.connect({
    fetchCredentials: async () => ({
      endpoint: process.env.EXPO_PUBLIC_POWERSYNC_URL ?? '',
      token: await getToken(),
    }),
    uploadData: async () => {
      // Intentionally empty here: uploads are handled by
      // drainOutbox() in mutations.ts, not by PowerSync.
    },
  } as never);
}

/**
 * Phase 3 — fetch a PowerSync token from the server. Returns null
 * (not an exception) when PowerSync is not configured on the
 * server (503): the caller falls back to checkpoint pull.
 * Any other failure throws — it is a real connectivity/auth
 * problem, not "not configured".
 */
export async function getPowerSyncToken(
  orgId: string,
): Promise<PowerSyncTokenResponse | null> {
  try {
    return (await syncApi.getPowerSyncToken(orgId)) as unknown as PowerSyncTokenResponse;
  } catch (err) {
    if (err instanceof ApiError && err.status === 503) return null;
    throw err;
  }
}

export type PowerSyncConnectResult =
  | { connected: true; streams: string[] }
  | { connected: false; reason: 'not-configured' | 'no-endpoint' };

/**
 * Phase 3 — connect PowerSync with a server-issued token.
 * Endpoint priority: the token response's `endpoint`, then
 * `EXPO_PUBLIC_POWERSYNC_URL`. Returns `{ connected: false }`
 * (never throws) when PowerSync is not configured on the server
 * or no endpoint is known — the caller keeps using checkpoint
 * pull. Writes still go through POST /sync/mutations.
 *
 * Token refresh (readiness Phase 1c): `fetchCredentials` mints a
 * FRESH token from the server on EVERY invocation — it never closes
 * over the token issued at connect time. The SDK calls it again on
 * reconnect and on expiry, so a fresh mint is what keeps a
 * long-lived session alive without an app restart. On 401/403 the
 * token call throws and the error propagates, so the SDK backs off
 * and retries instead of presenting a stale token. A mid-session
 * 503 (server lost its PowerSync config) also throws — it must
 * surface as a connection error, never silently downgrade the
 * engine mid-sync; engine switching is an explicit orchestrated
 * action owned by the SyncEngine seam (src/lib/sync/engine.ts).
 * The 503 → null → checkpoint-fallback behaviour lives at connect
 * time only, in the `getPowerSyncToken` call below.
 */
export async function connectPowerSyncWithServer(
  orgId: string,
): Promise<PowerSyncConnectResult> {
  const issued = await getPowerSyncToken(orgId);
  if (!issued) return { connected: false, reason: 'not-configured' };
  const endpoint =
    issued.endpoint ?? process.env.EXPO_PUBLIC_POWERSYNC_URL ?? '';
  if (!endpoint) return { connected: false, reason: 'no-endpoint' };
  await powerSyncDb.connect({
    fetchCredentials: async () => {
      const fresh = await getPowerSyncToken(orgId);
      if (!fresh) {
        // Mid-session 503: PowerSync became unconfigured while
        // connected. Throw so the SDK reports a connection error;
        // never fall back to the stale token or silently switch
        // engines here.
        throw new Error('POWERSYNC_NOT_CONFIGURED');
      }
      return {
        endpoint: fresh.endpoint ?? endpoint,
        token: fresh.token,
      };
    },
    uploadData: async () => {
      // Intentionally empty here: uploads are handled by
      // drainOutbox() in mutations.ts, not by PowerSync.
    },
  } as never);
  return { connected: true, streams: issued.streams };
}
