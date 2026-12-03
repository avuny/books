import { PowerSyncDatabase } from '@powersync/react-native';
import { DrizzleAppSchema } from '@powersync/drizzle-driver';
import type { PowerSyncSQLiteDatabase } from '@powersync/drizzle-driver';
import { schema as drizzleSchema } from '../db/schema';
import type { Schema } from '../db/schema';
import { getPowerSyncDrizzleDb, POWER_SYNC_DB_FILENAME, registerPowerSyncDrizzleDb } from '../db/client';
import { getDbKey } from '../db/db-key';
import { syncApi } from '../../api/sync';
import { ApiError } from '../../api/client';
import type {
  PowerSyncConnectResult,
  PowerSyncPort,
  PowerSyncTokenResponse,
} from '@avuny/sync';

export type { PowerSyncConnectResult } from '@avuny/sync';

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
 * Build a PowerSyncDatabase for the app file. The encryption key
 * is required: it is the SAME per-device key the expo-sqlite
 * file uses (db-key.ts, via `PRAGMA key`), so data stays
 * encrypted under one key across the single-DB migration. Pass
 * the key explicitly — `createPowerSyncDatabase()` with no key
 * builds an UNENCRYPTED database and must only be used in
 * tests. Production callers go through `initPowerSyncDb()`,
 * which fetches the key from SecureStore.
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

/**
 * Lazy PowerSync singletons. The encryption key lives in
 * SecureStore (async), so the database cannot be created at
 * module load. `initPowerSyncDb()` is the only constructor:
 * it fetches the key once, builds the database + Drizzle
 * wrapper, registers the Drizzle instance for getDb() routing,
 * and memoizes both. `getPowerSyncDb()` is the synchronous
 * accessor for code that only runs after a connect (engine.ts)
 * and throws until init ran. Nothing here opens the file twice:
 * init is idempotent and concurrent callers share the one
 * in-flight init.
 */
let powerSyncDbInstance: PowerSyncDatabase | null = null;
let powerSyncDrizzleDbInstance: PowerSyncSQLiteDatabase<Schema> | null = null;
let powerSyncInitPromise: Promise<{
  db: PowerSyncDatabase;
  drizzleDb: PowerSyncSQLiteDatabase<Schema>;
}> | null = null;

export async function initPowerSyncDb(): Promise<{
  db: PowerSyncDatabase;
  drizzleDb: PowerSyncSQLiteDatabase<Schema>;
}> {
  if (powerSyncDbInstance && powerSyncDrizzleDbInstance) {
    return { db: powerSyncDbInstance, drizzleDb: powerSyncDrizzleDbInstance };
  }
  if (!powerSyncInitPromise) {
    powerSyncInitPromise = (async () => {
      const key = await getDbKey();
      const db = createPowerSyncDatabase(key);
      const drizzleDb = getPowerSyncDrizzleDb(db);
      registerPowerSyncDrizzleDb(drizzleDb);
      powerSyncDbInstance = db;
      powerSyncDrizzleDbInstance = drizzleDb;
      return { db, drizzleDb };
    })();
  }
  try {
    return await powerSyncInitPromise;
  } catch (err) {
    powerSyncInitPromise = null;
    throw err;
  }
}

export function getPowerSyncDb(): PowerSyncDatabase {
  if (!powerSyncDbInstance) {
    throw new Error(
      'POWERSYNC_DB_NOT_INITIALIZED: call initPowerSyncDb() before touching the PowerSync database',
    );
  }
  return powerSyncDbInstance;
}

export function isPowerSyncDbInitialized(): boolean {
  return powerSyncDbInstance !== null;
}

export async function connectPowerSync(getToken: () => Promise<string>) {
  const { db } = await initPowerSyncDb();
  await db.connect({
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
  const { db } = await initPowerSyncDb();
  await db.connect({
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

/**
 * The `PowerSyncPort` `@avuny/sync` runs against (see host.ts):
 * the only place the PowerSync SDK is touched. `subscribeStatus`
 * forwards the SDK's download state; the package engine fires its
 * remote-change listeners when a download finishes (downloading
 * true → false). `disconnect` is safe before init (no-op).
 */
export const powerSyncPort: PowerSyncPort = {
  getToken: (orgId) => getPowerSyncToken(orgId),
  connect: (orgId) => connectPowerSyncWithServer(orgId),
  disconnect: async () => {
    if (isPowerSyncDbInitialized()) {
      await getPowerSyncDb().disconnect();
    }
  },
  isInitialized: () => isPowerSyncDbInitialized(),
  subscribeStatus: (listener) =>
    getPowerSyncDb().registerListener({
      statusChanged: (status) => listener({ downloading: status.downloading }),
    }),
  status: () => {
    const current = getPowerSyncDb().currentStatus;
    return { connected: current.connected, connecting: current.connecting };
  },
};
