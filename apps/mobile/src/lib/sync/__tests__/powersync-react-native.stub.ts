/**
 * Test stub for `@powersync/react-native` (#1457).
 *
 * The real package's `lib/index.js` imports `./db/PowerSyncDatabase` without an extension, which
 * vitest's resolver refuses, and inlining the package instead makes rolldown fail to parse it.
 * Metro resolves it, so this is a headless-only problem. Every test that exercises the database
 * mocks this module or the app's own wrapper above it; this stub exists so the modules that merely
 * import it can be loaded, and it mirrors the fake already used in `powersync.test.ts`.
 */
export class PowerSyncDatabase {
  currentStatus = { connected: false, connecting: false, downloading: false };

  constructor(_options?: unknown) {}

  async connect(): Promise<void> {}

  async disconnect(): Promise<void> {}

  async init(): Promise<void> {}

  async getAll<T = unknown>(_sql: string, _params?: unknown): Promise<T[]> {
    return [];
  }

  async getOptional<T = unknown>(_sql: string, _params?: unknown): Promise<T | null> {
    return null;
  }

  async execute(
    _sql: string,
    _params?: unknown,
  ): Promise<{ rowsAffected: number; rows: unknown[] }> {
    return { rowsAffected: 0, rows: [] };
  }

  registerListener(_listener: unknown): () => void {
    return () => {};
  }
}

export default { PowerSyncDatabase };
