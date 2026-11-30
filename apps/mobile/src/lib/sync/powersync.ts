import { PowerSyncDatabase } from '@powersync/react-native';
import { DrizzleAppSchema } from '@powersync/drizzle-driver';
import { schema as drizzleSchema } from '../db/schema';
import { getPowerSyncDrizzleDb } from '../db/client';

/**
 * PowerSync — read sync only. Writes go through POST /sync/mutations
 * in src/lib/sync/mutations.ts, never through the sync channel.
 *
 * Prerequisites (server side, Phase 2): PowerSync Cloud Pro from
 * $49/mo (Free $0 to prototype, deactivates after 1 week idle),
 * Sync Streams scoped by tenant/user from the JWT, and a backend
 * connector that returns a PowerSync token for this device.
 *
 * Expo Go is NOT supported for the native adapter — use a dev build
 * (`pnpm dev`). @powersync/adapter-sql-js is Expo Go only, alpha.
 *
 * Scaffold only: instantiate with a real PowerSync URL and
 * connector in Phase 2. Until then the fallback in
 * src/lib/sync/checkpoint.ts (expo-sqlite + pull) is the path.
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
