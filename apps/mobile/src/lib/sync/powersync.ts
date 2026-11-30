import { PowerSyncDatabase } from '@powersync/react-native';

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
export const powerSyncDb = new PowerSyncDatabase({
  database: { dbFilename: 'avuny-books-powersync.db' },
  schema: {
    // Define the client-side schema here in Phase 2, mirroring
    // the Sync Streams deployed on PowerSync Cloud.
    tables: [],
  } as never,
});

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
