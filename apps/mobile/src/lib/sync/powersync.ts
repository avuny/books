import { PowerSyncDatabase } from '@powersync/react-native';
import { DrizzleAppSchema } from '@powersync/drizzle-driver';
import { schema as drizzleSchema } from '../db/schema';
import { getPowerSyncDrizzleDb } from '../db/client';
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
 */
export const AppSchema = new DrizzleAppSchema(drizzleSchema);

export const powerSyncDb = new PowerSyncDatabase({
  database: { dbFilename: 'avuny-books-powersync.db' },
  schema: AppSchema,
});

// Drizzle over the same PowerSync SQLite file — same schema,
// same queries as the expo-sqlite fallback in src/lib/db/client.ts.
export const powerSyncDrizzleDb = getPowerSyncDrizzleDb(powerSyncDb);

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
    fetchCredentials: async () => ({ endpoint, token: issued.token }),
    uploadData: async () => {
      // Intentionally empty here: uploads are handled by
      // drainOutbox() in mutations.ts, not by PowerSync.
    },
  } as never);
  return { connected: true, streams: issued.streams };
}
