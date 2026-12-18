import { describe, expect, it, vi, beforeEach, afterEach } from 'vitest';
import { createFakeQueryTarget } from './fake-tx';
import type { SyncChange } from '../types';
import {
  assertApplyOwner,
  assertNotSwitching,
  CheckpointEngine,
  EngineOwnerError,
  getActiveEngine,
  getActiveEngineName,
  getEngine,
  initSyncEngines,
  isSwitching,
  PowerSyncEngine,
  readPersistedEngineName,
  resetSyncEngineRegistry,
  setActiveEngine,
  switchEngine,
  writePersistedEngineName,
  type SyncEngineContext,
} from '../engine';

const CTX: SyncEngineContext = {
  tenantId: 'org-1',
  userId: 'user-1',
  deviceId: 'device-1',
  orgId: 'org-1',
};

const holder = vi.hoisted(() => {
  // powerSyncDb must be ONE stable object: the vi.mock factory
  // below captures the reference at import time, so replacing it
  // in beforeEach would leave the mock pointing at null.
  const psListeners: ((s: { downloading: boolean }) => void)[] = [];
  const powerSyncDb = {
    disconnectCalls: 0,
    disconnect: async () => {
      powerSyncDb.disconnectCalls++;
    },
    registerListener: (l: {
      statusChanged?: (s: { downloading: boolean }) => void;
    }) => {
      if (l.statusChanged) psListeners.push(l.statusChanged);
      return () => undefined;
    },
    currentStatus: { connected: true, connecting: false, downloading: false },
  };
  return {
    db: null as unknown,
    dbFlips: [] as string[],
    migrationCalls: [] as number[],
    connectResult: { connected: true, streams: ['sync_reference'] } as
      | { connected: true; streams: string[] }
      | { connected: false; reason: 'not-configured' | 'no-endpoint' },
    pullCalls: [] as unknown[][],
    pullError: null as unknown,
    powerSyncDb,
    psListeners,
  };
});

const mockGetToken = vi.hoisted(() => vi.fn());
const mockConnectPs = vi.hoisted(() => vi.fn());
const mockEnsureMigration = vi.hoisted(() => vi.fn());

vi.mock('../../db/client', () => ({
  getDb: () => holder.db,
  setActiveDbEngine: (name: string) => {
    holder.dbFlips.push(name);
  },
  ensurePowerSyncMigration: mockEnsureMigration,
}));
vi.mock('../powersync', () => ({
  connectPowerSyncWithServer: mockConnectPs,
  getPowerSyncToken: mockGetToken,
  getPowerSyncDb: () => holder.powerSyncDb,
  isPowerSyncDbInitialized: () => true,
  // #1457: the port is the module's own facade over the same fakes this test already drives, so the
  // mock delegates to them rather than to a second set of stand-ins.
  powerSyncPort: {
    getToken: (orgId: string) => mockGetToken(orgId),
    connect: (orgId: string) => mockConnectPs(orgId),
    disconnect: async () => {
      await holder.powerSyncDb.disconnect();
    },
    isInitialized: () => true,
    subscribeStatus: (listener: (s: { downloading: boolean }) => void) => {
      holder.psListeners.push(listener);
      return () => {
        const at = holder.psListeners.indexOf(listener);
        if (at >= 0) holder.psListeners.splice(at, 1);
      };
    },
    status: () => ({
      connected: holder.powerSyncDb.currentStatus?.connected ?? false,
      connecting: holder.powerSyncDb.currentStatus?.connecting ?? false,
    }),
  },
}));
vi.mock('../../../api/sync', () => ({
  // #1457: the engine takes its API through `configureSync`, so the app's `src/api/sync` is the
  // seam that reaches it. Recording the calls here is the same signal the `../checkpoint` mock
  // used to give, without a second copy of the engine.
  syncApi: {
    pull: async (...args: unknown[]) => {
      holder.pullCalls.push(args);
      if (holder.pullError) throw holder.pullError;
      return { changes: [], checkpoint: null };
    },
  },
}));
// The engine under test is the @avuny/sync class (../engine only
// re-exports it since #557), so pullSince must be stubbed where
// that class imports it — the package's checkpoint module — not
// the app's ../checkpoint, which nothing in this graph imports.
vi.mock('../../../../../../packages/sync/dist/checkpoint.js', () => ({
  pullSince: async (...args: unknown[]) => {
    holder.pullCalls.push(args);
    if (holder.pullError) throw holder.pullError;
  },
}));

function firePowerSyncStatus(downloading: boolean) {
  for (const l of holder.psListeners) l({ downloading });
}

function installDb(selectQueue: Record<string, unknown>[][]) {
  const queue = [...selectQueue];
  const target = createFakeQueryTarget(() => queue.shift() ?? []);
  // #1457: the package applies a pulled page inside `db.transaction(...)`, and the fake target is a
  // query surface without one. The callback gets the same target, so every write it makes is still
  // recorded on the calls the tests assert against.
  const withTransaction = {
    ...target,
    transaction: async (cb: (tx: unknown) => unknown) => cb(target),
  };
  holder.db = withTransaction;
  return withTransaction;
}

beforeEach(() => {
  resetSyncEngineRegistry();
  vi.clearAllMocks();
  holder.dbFlips = [];
  holder.migrationCalls = [];
  holder.pullCalls = [];
  holder.pullError = null;
  holder.connectResult = { connected: true, streams: ['sync_reference'] };
  holder.psListeners.length = 0;
  holder.powerSyncDb.disconnectCalls = 0;
  holder.powerSyncDb.currentStatus = {
    connected: true,
    connecting: false,
    downloading: false,
  };
  mockGetToken.mockResolvedValue({
    token: 'tok-1',
    endpoint: 'https://ps.example',
    expiresAt: new Date(Date.now() + 900_000).toISOString(),
    streams: ['sync_reference'],
  });
  mockConnectPs.mockImplementation(async () => holder.connectResult);
  // Simulate the real migration's onMigrated flip: the migration
  // flips getDb() routing to the PowerSync file when it runs.
  mockEnsureMigration.mockImplementation(async () => {
    holder.migrationCalls.push(1);
    holder.dbFlips.push('powersync');
    return { verified: { ok: true } };
  });
  installDb([[{ syncSwitching: 0 }], []]);
  vi.useRealTimers();
});

afterEach(() => {
  vi.useRealTimers();
});

describe('registry + persisted owner', () => {
  it('defaults to checkpoint when PowerSync is not configured at all', async () => {
    const active = await initSyncEngines(CTX);
    expect(active).toBe('checkpoint');
    expect(getActiveEngineName()).toBe('checkpoint');
    expect(getEngine('checkpoint')).toBeDefined();
    expect(getEngine('powersync')).toBeDefined();
    expect(holder.dbFlips).toContain('checkpoint');
  });

  it('resumes the persisted owner across restarts', async () => {
    installDb([[{ syncSwitching: 0 }], [{ syncEngine: 'powersync' }]]);
    const active = await initSyncEngines(CTX);
    expect(active).toBe('powersync');
    expect(getActiveEngineName()).toBe('powersync');
    expect(holder.dbFlips).toContain('powersync');
  });

  it('clears a stale persisted switching flag left by a crash mid-switch', async () => {
    const target = installDb([[{ syncSwitching: 1 }], []]);
    await initSyncEngines(CTX);
    expect(isSwitching()).toBe(false);
    expect(
      target.calls.some(
        (c) =>
          c.kind === 'insert' &&
          c.table === 'sync_state' &&
          c.values?.syncSwitching === 0,
      ),
    ).toBe(true);
  });

  it('setActiveEngine writes the sync_engine key and flips getDb routing', async () => {
    await initSyncEngines(CTX);
    const target = holder.db as ReturnType<typeof createFakeQueryTarget>;
    await setActiveEngine('powersync', CTX);
    expect(getActiveEngineName()).toBe('powersync');
    expect(holder.dbFlips).toContain('powersync');
    expect(
      target.calls.some(
        (c) =>
          c.kind === 'insert' &&
          c.table === 'sync_state' &&
          c.values?.syncEngine === 'powersync',
      ),
    ).toBe(true);
    expect(await readPersistedEngineName(CTX)).toBeNull();
  });

  it('writePersistedEngineName round-trips through the fake db', async () => {
    const target = installDb([[{ syncEngine: 'powersync' }]]);
    await writePersistedEngineName(CTX, 'powersync');
    expect(
      target.calls.some(
        (c) => c.kind === 'insert' && c.values?.syncEngine === 'powersync',
      ),
    ).toBe(true);
    installDb([[{ syncEngine: 'powersync' }]]);
    expect(await readPersistedEngineName(CTX)).toBe('powersync');
  });
});

describe('owner guard', () => {
  it('assertApplyOwner passes for the owner and throws for anyone else', async () => {
    await initSyncEngines(CTX);
    expect(() => assertApplyOwner('checkpoint')).not.toThrow();
    expect(() => assertApplyOwner('powersync')).toThrow(EngineOwnerError);
    expect(() => assertNotSwitching()).not.toThrow();
  });

  it('a checkpoint connect while PowerSync owns inbound sync is rejected', async () => {
    await initSyncEngines(CTX);
    await setActiveEngine('powersync', CTX);
    const checkpoint = getEngine('checkpoint')!;
    await expect(checkpoint.connect('org-1')).rejects.toThrow(EngineOwnerError);
    expect(holder.pullCalls).toHaveLength(0);
  });
});

describe('PowerSyncEngine', () => {
  it('connect runs the file migration first, then claims ownership on success', async () => {
    await initSyncEngines(CTX);
    const engine = getEngine('powersync') as PowerSyncEngine;
    expect(engine.status()).toBe('not-configured');
    await engine.connect('org-1');
    expect(getActiveEngineName()).toBe('powersync');
    expect(engine.status()).toBe('connected');
    // The migration ran exactly once, BEFORE the SDK connect.
    expect(holder.migrationCalls).toHaveLength(1);
    expect(mockEnsureMigration.mock.invocationCallOrder[0]).toBeLessThan(
      mockConnectPs.mock.invocationCallOrder[0],
    );
    // Switching engines changed what getDb() returns: the
    // migration flipped routing to the PowerSync file, and the
    // claim flipped it again — the last flip is 'powersync'.
    expect(holder.dbFlips[holder.dbFlips.length - 1]).toBe('powersync');
    const seen: number[] = [];
    const unsub = engine.onRemoteChange(() => seen.push(1));
    firePowerSyncStatus(true);
    expect(seen).toHaveLength(0);
    firePowerSyncStatus(false);
    expect(seen).toHaveLength(1);
    unsub();
  });

  it('connect does not migrate or claim anything when the token endpoint 503s (not-configured)', async () => {
    await initSyncEngines(CTX);
    mockGetToken.mockResolvedValueOnce(null);
    const engine = getEngine('powersync') as PowerSyncEngine;
    await engine.connect('org-1');
    expect(engine.status()).toBe('not-configured');
    expect(getActiveEngineName()).toBe('checkpoint');
    expect(holder.migrationCalls).toHaveLength(0);
    expect(mockConnectPs).not.toHaveBeenCalled();
  });

  it('connect does not migrate when no endpoint is known', async () => {
    await initSyncEngines(CTX);
    mockGetToken.mockResolvedValueOnce({
      token: 'tok-1',
      endpoint: null,
      expiresAt: new Date(Date.now() + 900_000).toISOString(),
      streams: [],
    });
    delete process.env.EXPO_PUBLIC_POWERSYNC_URL;
    const engine = getEngine('powersync') as PowerSyncEngine;
    await engine.connect('org-1');
    expect(engine.status()).toBe('not-configured');
    expect(holder.migrationCalls).toHaveLength(0);
  });

  it('connect flips routing back to checkpoint when the SDK connect fails after the migration', async () => {
    await initSyncEngines(CTX);
    holder.connectResult = { connected: false, reason: 'not-configured' };
    const engine = getEngine('powersync') as PowerSyncEngine;
    await engine.connect('org-1');
    expect(engine.status()).toBe('not-configured');
    expect(getActiveEngineName()).toBe('checkpoint');
    // The migration ran (and flipped routing to 'powersync'),
    // then the failed connect flipped it back.
    expect(holder.migrationCalls).toHaveLength(1);
    expect(holder.dbFlips[holder.dbFlips.length - 1]).toBe('checkpoint');
  });
});

describe('CheckpointEngine', () => {
  it('connect pulls once, claims ownership, and polls on an interval', async () => {
    vi.useFakeTimers();
    const engine = new CheckpointEngine(CTX, 1000);
    const seen: number[] = [];
    engine.onRemoteChange(() => seen.push(1));
    await engine.connect('org-1');
    expect(holder.pullCalls).toHaveLength(1);
    expect(engine.status()).toBe('connected');
    await vi.advanceTimersByTimeAsync(2500);
    expect(holder.pullCalls.length).toBeGreaterThanOrEqual(3);
    expect(seen.length).toBeGreaterThanOrEqual(2);
    await engine.disconnect();
    const callsAfterDisconnect = holder.pullCalls.length;
    await vi.advanceTimersByTimeAsync(5000);
    expect(holder.pullCalls.length).toBe(callsAfterDisconnect);
    expect(engine.status()).toBe('offline');
  });
});

describe('switchEngine handoff', () => {
  it('switches pull → PowerSync → pull, preserving the outbox (nothing ever touches it)', async () => {
    await initSyncEngines(CTX);
    const target = holder.db as ReturnType<typeof createFakeQueryTarget>;
    const prepared: string[] = [];
    const result = await switchEngine('powersync', CTX, {
      preparePowerSync: async () => {
        prepared.push('migrated');
      },
    });
    expect(result).toBe('switched');
    expect(prepared).toEqual(['migrated']);
    expect(getActiveEngineName()).toBe('powersync');

    const bootstrapped: { changes: SyncChange[]; checkpoint: string }[] = [];
    const replaced: { changes: SyncChange[]; checkpoint: string }[] = [];
    const back = await switchEngine('checkpoint', CTX, {
      bootstrapSnapshot: async () => {
        const snapshot = {
          changes: [
            {
              entity: 'item',
              id: 'it-1',
              op: 'upsert',
              data: { name: 'Widget' },
              version: 1,
              changeId: 1,
            } as SyncChange,
          ],
          checkpoint: '42',
        };
        bootstrapped.push(snapshot);
        return snapshot;
      },
      replaceLocalStore: async (changes, checkpoint) => {
        replaced.push({ changes, checkpoint });
      },
    });
    expect(back).toBe('switched');
    expect(bootstrapped).toHaveLength(1);
    expect(replaced).toEqual([
      {
        changes: [
          {
            entity: 'item',
            id: 'it-1',
            op: 'upsert',
            data: { name: 'Widget' },
            version: 1,
            changeId: 1,
          },
        ],
        checkpoint: '42',
      },
    ]);
    expect(getActiveEngineName()).toBe('checkpoint');
    expect(isSwitching()).toBe(false);
    // The switching flag was set and cleared.
    expect(
      target.calls.filter(
        (c) =>
          c.kind === 'insert' &&
          c.table === 'sync_state' &&
          c.values?.syncSwitching === 0,
      ).length,
    ).toBeGreaterThan(0);
    // No step in either direction touched the outbox. It is read, by the guard in `pullSince` that
    // refuses to pull while the queue is non-empty, and that read is the point of the guard; what
    // must not happen is a write, so that is what this asserts (#1457).
    expect(target.calls.some((c) => c.table === 'outbox' && c.kind !== 'select')).toBe(false);
    expect(getActiveEngine()).toBe(getEngine('checkpoint'));
    await getEngine('checkpoint')?.disconnect();
  });

  it('refuses to switch to PowerSync when it reports not-configured', async () => {
    await initSyncEngines(CTX);
    holder.connectResult = { connected: false, reason: 'not-configured' };
    await expect(switchEngine('powersync', CTX)).rejects.toThrow(EngineOwnerError);
    expect(getActiveEngineName()).toBe('checkpoint');
    expect(isSwitching()).toBe(false);
  });

  it('refuses to switch to checkpoint without bootstrap hooks — incremental handoff is impossible', async () => {
    await initSyncEngines(CTX);
    await switchEngine('powersync', CTX);
    await expect(switchEngine('checkpoint', CTX)).rejects.toThrow(
      /NEEDS_BOOTSTRAP/,
    );
    expect(getActiveEngineName()).toBe('powersync');
    expect(isSwitching()).toBe(false);
  });

  it('rejects a concurrent apply inside the switch window', async () => {
    await initSyncEngines(CTX);
    await switchEngine('powersync', CTX);
    await expect(
      switchEngine('checkpoint', CTX, {
        bootstrapSnapshot: async () => {
          // A pull racing the switch must be rejected by the guard.
          assertApplyOwner('checkpoint');
          return { changes: [], checkpoint: '0' };
        },
        replaceLocalStore: async () => undefined,
      }),
    ).rejects.toThrow(EngineOwnerError);
    // The flip to checkpoint happens BEFORE the bootstrap, so the
    // failed switch leaves the checkpoint engine owning a
    // stale-but-consistent store (atomic replace) — retryable.
    expect(getActiveEngineName()).toBe('checkpoint');
    expect(isSwitching()).toBe(false);
    await getEngine('checkpoint')?.disconnect();
  });

  it('returns unchanged when already on the target', async () => {
    await initSyncEngines(CTX);
    expect(await switchEngine('checkpoint', CTX)).toBe('unchanged');
    expect(holder.pullCalls).toHaveLength(0);
  });
});
