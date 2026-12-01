import { beforeEach, describe, expect, it, vi } from 'vitest';

const fakeExpoDrizzle = vi.hoisted(() => ({ __kind: 'expo' }));
const fakePsDrizzle = vi.hoisted(() => ({ __kind: 'powersync' }));
const mockGetFirstSync = vi.hoisted(() => vi.fn());
const mockCloseSync = vi.hoisted(() => vi.fn());
const mockOpenDatabaseSync = vi.hoisted(() => vi.fn());
const mockDeleteDatabaseSync = vi.hoisted(() => vi.fn());
const mockMigrateToPowerSync = vi.hoisted(() => vi.fn());
const mockCompleteMigration = vi.hoisted(() => vi.fn());
const mockPsInit = vi.hoisted(() => vi.fn());
const mockPsExecute = vi.hoisted(() => vi.fn());
const mockPsGetOptional = vi.hoisted(() => vi.fn());

vi.mock('expo-sqlite', () => ({
  openDatabaseSync: (...args: unknown[]) => {
    mockOpenDatabaseSync(...args);
    return {
      closeSync: mockCloseSync,
      getFirstSync: mockGetFirstSync,
      getAllSync: vi.fn(() => []),
      execSync: vi.fn(),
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

vi.mock('../sync/powersync', () => ({
  powerSyncDb: {
    init: mockPsInit,
    execute: mockPsExecute,
    getOptional: mockPsGetOptional,
  },
  powerSyncDrizzleDb: fakePsDrizzle,
}));

async function freshClient() {
  vi.resetModules();
  return import('./client');
}

describe('getDb routing (Phase 1d)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetFirstSync.mockReturnValue(null);
    mockPsGetOptional.mockResolvedValue(null);
    mockPsInit.mockResolvedValue(undefined);
    mockPsExecute.mockResolvedValue({ rowsAffected: 0, rows: [] });
    mockMigrateToPowerSync.mockResolvedValue({ verified: { ok: true } });
    mockCompleteMigration.mockResolvedValue({ deletedOldDb: true });
  });

  it('returns the expo-sqlite instance by default, same instance on repeat calls', async () => {
    const client = await freshClient();
    expect(client.getDb()).toBe(fakeExpoDrizzle);
    expect(client.getDb()).toBe(client.getDb());
    expect(client.getActiveEngine()).toBe('checkpoint');
  });

  it('refuses to activate PowerSync without a registered instance', async () => {
    const client = await freshClient();
    expect(() => client.setActiveEngine('powersync')).toThrow(
      'POWERSYNC_DB_NOT_REGISTERED',
    );
    expect(client.getDb()).toBe(fakeExpoDrizzle);
  });

  it('returns the PowerSync instance after registration + switch, and back after switching to checkpoint', async () => {
    const client = await freshClient();
    client.registerPowerSyncDrizzleDb(fakePsDrizzle as never);
    client.setActiveEngine('powersync');
    expect(client.getDb()).toBe(fakePsDrizzle);
    expect(client.getDb()).toBe(client.getDb());
    client.setActiveEngine('checkpoint');
    expect(client.getDb()).toBe(fakeExpoDrizzle);
  });

  it('refreshActiveDb reads sync_engine=powersync from the expo file', async () => {
    const client = await freshClient();
    client.registerPowerSyncDrizzleDb(fakePsDrizzle as never);
    mockGetFirstSync.mockReturnValue({ sync_engine: 'powersync' });
    await expect(client.refreshActiveDb()).resolves.toBe('powersync');
    expect(client.getDb()).toBe(fakePsDrizzle);
  });

  it('refreshActiveDb reads sync_engine=checkpoint from the expo file', async () => {
    const client = await freshClient();
    client.registerPowerSyncDrizzleDb(fakePsDrizzle as never);
    mockGetFirstSync.mockReturnValue({ sync_engine: 'checkpoint' });
    await expect(client.refreshActiveDb()).resolves.toBe('checkpoint');
    expect(client.getDb()).toBe(fakeExpoDrizzle);
  });

  it('refreshActiveDb falls through to the PowerSync file when the expo file has no syncState rows (post-cutover restart)', async () => {
    const client = await freshClient();
    client.registerPowerSyncDrizzleDb(fakePsDrizzle as never);
    mockGetFirstSync.mockReturnValue(null);
    mockPsGetOptional.mockResolvedValue({ sync_engine: 'powersync' });
    await expect(client.refreshActiveDb()).resolves.toBe('powersync');
    expect(client.getDb()).toBe(fakePsDrizzle);
  });

  it('refreshActiveDb defaults to checkpoint when the sync_engine column does not exist yet', async () => {
    const client = await freshClient();
    client.registerPowerSyncDrizzleDb(fakePsDrizzle as never);
    mockGetFirstSync.mockImplementation(() => {
      throw new Error('no such column: sync_engine');
    });
    mockPsGetOptional.mockRejectedValue(new Error('no such column: sync_engine'));
    await expect(client.refreshActiveDb()).resolves.toBe('checkpoint');
    expect(client.getDb()).toBe(fakeExpoDrizzle);
  });
});

describe('ensurePowerSyncMigration / completePowerSyncCutover entry points', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetFirstSync.mockReturnValue(null);
    mockPsGetOptional.mockResolvedValue(null);
    mockPsInit.mockResolvedValue(undefined);
    mockPsExecute.mockResolvedValue({ rowsAffected: 0, rows: [] });
    mockMigrateToPowerSync.mockResolvedValue({ verified: { ok: true } });
    mockCompleteMigration.mockResolvedValue({ deletedOldDb: true });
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
