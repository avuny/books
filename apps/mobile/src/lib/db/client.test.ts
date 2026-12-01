import { beforeEach, describe, expect, it, vi } from 'vitest';

const fakeExpoDrizzle = vi.hoisted(() => ({ __kind: 'expo' }));
const fakePsDrizzle = vi.hoisted(() => ({ __kind: 'powersync' }));
const mockGetFirstSync = vi.hoisted(() => vi.fn());
const mockExecSync = vi.hoisted(() => vi.fn());
const mockCloseSync = vi.hoisted(() => vi.fn());
const mockOpenDatabaseSync = vi.hoisted(() => vi.fn());
const mockDeleteDatabaseSync = vi.hoisted(() => vi.fn());
const mockMigrateToPowerSync = vi.hoisted(() => vi.fn());
const mockCompleteMigration = vi.hoisted(() => vi.fn());
const mockPsInit = vi.hoisted(() => vi.fn());
const mockPsExecute = vi.hoisted(() => vi.fn());
const mockPsGetOptional = vi.hoisted(() => vi.fn());
const mockGetDbKey = vi.hoisted(() => vi.fn());
// initLocalDb dispatches on SQL: cipher_version → the SQLCipher
// version, the sqlite_master probe → a row (or a throw when
// probeThrowsFirst), the sync_state SELECT → syncStateRow.
const mockState = vi.hoisted(() => ({
  syncStateRow: null as { sync_engine: string | null } | null,
  syncStateError: null as Error | null,
  cipherVersion: '4.7.0' as string | null,
  probeThrowsFirst: false,
  probeCalls: 0,
}));

vi.mock('expo-sqlite', () => ({
  openDatabaseSync: (...args: unknown[]) => {
    mockOpenDatabaseSync(...args);
    return {
      closeSync: mockCloseSync,
      getFirstSync: mockGetFirstSync,
      getAllSync: vi.fn(() => []),
      execSync: mockExecSync,
    };
  },
  deleteDatabaseSync: mockDeleteDatabaseSync,
}));

vi.mock('drizzle-orm/expo-sqlite', () => ({
  drizzle: vi.fn(() => fakeExpoDrizzle),
}));

vi.mock('drizzle-orm/expo-sqlite/migrator', () => ({
  migrate: vi.fn(),
}));

vi.mock('@powersync/drizzle-driver', () => ({
  wrapPowerSyncWithDrizzle: vi.fn(() => fakePsDrizzle),
}));

vi.mock('./migrate-to-powersync', () => ({
  migrateToPowerSync: mockMigrateToPowerSync,
  completePowerSyncMigration: mockCompleteMigration,
}));

vi.mock('./db-key', () => ({
  getDbKey: mockGetDbKey,
  dbKeyPragma: (key: string) => `PRAGMA key = "x'${key}'"`,
  dbRekeyPragma: (key: string) => `PRAGMA rekey = "x'${key}'"`,
}));

vi.mock('../sync/powersync', () => ({
  initPowerSyncDb: vi.fn(async () => ({
    db: {
      init: mockPsInit,
      execute: mockPsExecute,
      getOptional: mockPsGetOptional,
    },
    drizzleDb: fakePsDrizzle,
  })),
}));

async function freshClient() {
  vi.resetModules();
  return import('./client');
}

function installGetFirstSync() {
  mockGetFirstSync.mockImplementation((sql: unknown) => {
    if (typeof sql === 'string' && sql.includes('cipher_version')) {
      return mockState.cipherVersion
        ? { cipher_version: mockState.cipherVersion }
        : null;
    }
    if (typeof sql === 'string' && sql.includes('sqlite_master')) {
      mockState.probeCalls++;
      if (mockState.probeThrowsFirst && mockState.probeCalls === 1) {
        throw new Error('file is not a database');
      }
      return { '1': 1 };
    }
    if (mockState.syncStateError) throw mockState.syncStateError;
    return mockState.syncStateRow;
  });
}

describe('getDb routing (Phase 1d)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.syncStateRow = null;
    mockState.syncStateError = null;
    mockState.cipherVersion = '4.7.0';
    mockState.probeThrowsFirst = false;
    mockState.probeCalls = 0;
    mockGetDbKey.mockResolvedValue('ab'.repeat(32));
    mockPsGetOptional.mockResolvedValue(null);
    mockPsInit.mockResolvedValue(undefined);
    mockPsExecute.mockResolvedValue({ rowsAffected: 0, rows: [] });
    mockMigrateToPowerSync.mockResolvedValue({ verified: { ok: true } });
    mockCompleteMigration.mockResolvedValue({ deletedOldDb: true });
    installGetFirstSync();
  });

  it('getDb throws DB_NOT_INITIALIZED before initLocalDb, then returns the expo-sqlite instance', async () => {
    const client = await freshClient();
    expect(() => client.getDb()).toThrow('DB_NOT_INITIALIZED');
    const db = await client.initLocalDb();
    expect(db).toBe(fakeExpoDrizzle);
    expect(client.getDb()).toBe(fakeExpoDrizzle);
    expect(client.getDb()).toBe(client.getDb());
    expect(client.getActiveEngine()).toBe('checkpoint');
  });

  it('initLocalDb is idempotent: the file is opened once', async () => {
    const client = await freshClient();
    await client.initLocalDb();
    await client.initLocalDb();
    expect(mockOpenDatabaseSync).toHaveBeenCalledTimes(1);
  });

  it('initLocalDb keys a plaintext file in place with PRAGMA rekey (never deletes it)', async () => {
    const client = await freshClient();
    await client.initLocalDb();
    expect(mockExecSync).toHaveBeenCalledWith(
      `PRAGMA rekey = "x'${'ab'.repeat(32)}'"`,
    );
    expect(mockDeleteDatabaseSync).not.toHaveBeenCalled();
  });

  it('initLocalDb opens an already-encrypted file with PRAGMA key and verifies it', async () => {
    mockState.probeThrowsFirst = true;
    const client = await freshClient();
    await client.initLocalDb();
    expect(mockExecSync).toHaveBeenCalledWith(
      `PRAGMA key = "x'${'ab'.repeat(32)}'"`,
    );
    // Probe ran twice: once before the key (threw), once after.
    expect(mockState.probeCalls).toBe(2);
  });

  it('initLocalDb throws DB_KEY_MISMATCH when the stored key does not open the file', async () => {
    mockState.probeThrowsFirst = true;
    mockGetFirstSync.mockImplementation((sql: unknown) => {
      if (typeof sql === 'string' && sql.includes('cipher_version')) {
        return { cipher_version: '4.7.0' };
      }
      throw new Error('file is not a database');
    });
    const client = await freshClient();
    await expect(client.initLocalDb()).rejects.toThrow('DB_KEY_MISMATCH');
  });

  it('initLocalDb fails closed when the build has no SQLCipher', async () => {
    mockState.cipherVersion = null;
    const client = await freshClient();
    await expect(client.initLocalDb()).rejects.toThrow(
      'DB_SQLCIPHER_NOT_ENABLED',
    );
    expect(() => client.getDb()).toThrow('DB_NOT_INITIALIZED');
  });

  it('refuses to activate PowerSync without a registered instance', async () => {
    const client = await freshClient();
    expect(() => client.setActiveDbEngine('powersync')).toThrow(
      'POWERSYNC_DB_NOT_REGISTERED',
    );
    await client.initLocalDb();
    expect(client.getDb()).toBe(fakeExpoDrizzle);
  });

  it('returns the PowerSync instance after registration + switch, and back after switching to checkpoint', async () => {
    const client = await freshClient();
    await client.initLocalDb();
    client.registerPowerSyncDrizzleDb(fakePsDrizzle as never);
    client.setActiveDbEngine('powersync');
    expect(client.getDb()).toBe(fakePsDrizzle);
    expect(client.getDb()).toBe(client.getDb());
    client.setActiveDbEngine('checkpoint');
    expect(client.getDb()).toBe(fakeExpoDrizzle);
  });

  it('refreshActiveDb reads sync_engine=powersync from the expo file', async () => {
    const client = await freshClient();
    client.registerPowerSyncDrizzleDb(fakePsDrizzle as never);
    mockState.syncStateRow = { sync_engine: 'powersync' };
    await expect(client.refreshActiveDb()).resolves.toBe('powersync');
    expect(client.getDb()).toBe(fakePsDrizzle);
  });

  it('refreshActiveDb reads sync_engine=checkpoint from the expo file', async () => {
    const client = await freshClient();
    client.registerPowerSyncDrizzleDb(fakePsDrizzle as never);
    mockState.syncStateRow = { sync_engine: 'checkpoint' };
    await expect(client.refreshActiveDb()).resolves.toBe('checkpoint');
    await client.initLocalDb();
    expect(client.getDb()).toBe(fakeExpoDrizzle);
  });

  it('refreshActiveDb falls through to the PowerSync file when the expo file has no syncState rows (post-cutover restart)', async () => {
    const client = await freshClient();
    client.registerPowerSyncDrizzleDb(fakePsDrizzle as never);
    mockState.syncStateRow = null;
    mockPsGetOptional.mockResolvedValue({ sync_engine: 'powersync' });
    await expect(client.refreshActiveDb()).resolves.toBe('powersync');
    expect(client.getDb()).toBe(fakePsDrizzle);
  });

  it('refreshActiveDb defaults to checkpoint when the sync_engine column does not exist yet', async () => {
    const client = await freshClient();
    client.registerPowerSyncDrizzleDb(fakePsDrizzle as never);
    mockState.syncStateError = new Error('no such column: sync_engine');
    mockPsGetOptional.mockRejectedValue(
      new Error('no such column: sync_engine'),
    );
    await expect(client.refreshActiveDb()).resolves.toBe('checkpoint');
    await client.initLocalDb();
    expect(client.getDb()).toBe(fakeExpoDrizzle);
  });
});

describe('ensurePowerSyncMigration / completePowerSyncCutover entry points', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockState.syncStateRow = null;
    mockState.syncStateError = null;
    mockState.cipherVersion = '4.7.0';
    mockState.probeThrowsFirst = false;
    mockState.probeCalls = 0;
    mockGetDbKey.mockResolvedValue('ab'.repeat(32));
    mockPsGetOptional.mockResolvedValue(null);
    mockPsInit.mockResolvedValue(undefined);
    mockPsExecute.mockResolvedValue({ rowsAffected: 0, rows: [] });
    mockMigrateToPowerSync.mockResolvedValue({ verified: { ok: true } });
    mockCompleteMigration.mockResolvedValue({ deletedOldDb: true });
    installGetFirstSync();
  });

  it('inits the PowerSync db, runs the copy, flips the engine, and best-effort persists the key', async () => {
    const client = await freshClient();
    const report = await client.ensurePowerSyncMigration();
    expect(report).toEqual({ verified: { ok: true } });
    expect(mockPsInit).toHaveBeenCalledTimes(1);
    expect(mockMigrateToPowerSync).toHaveBeenCalledTimes(1);
    const deps = mockMigrateToPowerSync.mock.calls[0][0];
    expect(deps.sourceDb).toBe(fakeExpoDrizzle);
    expect(deps.targetDb).toBe(fakePsDrizzle);
    // The migration flips the in-memory engine once verified.
    expect(client.getActiveEngine()).toBe('checkpoint');
    deps.onMigrated();
    expect(client.getActiveEngine()).toBe('powersync');
    expect(client.getDb()).toBe(fakePsDrizzle);
    expect(mockPsExecute).toHaveBeenCalledWith(
      'UPDATE sync_state SET sync_engine = ?',
      ['powersync'],
    );
  });

  it('still succeeds when the best-effort key write fails (column does not exist yet)', async () => {
    const client = await freshClient();
    mockPsExecute.mockRejectedValueOnce(new Error('no such column: sync_engine'));
    await expect(client.ensurePowerSyncMigration()).resolves.toEqual({
      verified: { ok: true },
    });
  });

  it('completePowerSyncCutover closes the expo handle and deletes the old file', async () => {
    const client = await freshClient();
    await expect(client.completePowerSyncCutover()).resolves.toEqual({
      deletedOldDb: true,
    });
    expect(mockCompleteMigration).toHaveBeenCalledTimes(1);
    const deps = mockCompleteMigration.mock.calls[0][0];
    expect(deps.sourceDb).toBe(fakeExpoDrizzle);
    expect(deps.targetDb).toBe(fakePsDrizzle);
    await deps.deleteOldDb();
    expect(mockCloseSync).toHaveBeenCalledTimes(1);
    expect(mockDeleteDatabaseSync).toHaveBeenCalledWith('avuny-books.db');
  });
});
