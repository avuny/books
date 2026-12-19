import { beforeEach, describe, expect, it } from 'vitest';
import type { ModeWorkspaceResponse } from '@avuny/contracts/navigation';
import { asyncStorage } from '../../../lib/storage/async-storage';
import {
  __asyncStorageStubEntries,
  __resetAsyncStorageStub,
} from '../../../lib/storage/__tests__/async-storage.stub';
import { createConnectivityMonitor } from './connectivity';
import { writeSavedMode } from './mode-preference';
import {
  classifyNavigationCache,
  evictNavigationCacheOnIdentityChange,
  navigationCacheKey,
  readNavigationCache,
  writeNavigationCache,
  NAVIGATION_CACHE_FRESH_MS,
  NAVIGATION_CACHE_MAX_AGE_MS,
} from './navigation-cache';

/**
 * #623 slice 4 (ruling board #1659 comment 7862121890 item 4):
 * the navigation cache actually persists — through the real
 * AsyncStorage adapter above the vitest stub — with ruled
 * defaults (fresh 30s, hard expiry 7 days, evict on 403/404 —
 * slice 2 tests — logout and organisation switch), holds no
 * tokens/sensitive data, and neither a mode switch nor a
 * reconnect clears local data / outbox state (criteria 4+5, as
 * far as provable while session wiring is parked in PR #439).
 */
const NOW = 1_700_000_000_000;

function response(orgId = 'org-1'): ModeWorkspaceResponse {
  return {
    orgId,
    applications: [],
    globals: [],
    selectedModeId: 'inventory',
    fallbackApplied: false,
    availableModes: [
      {
        modeId: 'inventory',
        label: 'Inventory',
        icon: 'box',
        layout: 'standard',
        applicationKey: 'general',
        versionId: 'v1',
        isDefault: true,
        sections: [],
      },
    ],
    widgets: [],
    version: 1,
  };
}

function allKeysDeep(value: unknown, into: string[] = []): string[] {
  if (Array.isArray(value)) {
    for (const item of value) allKeysDeep(item, into);
  } else if (value && typeof value === 'object') {
    for (const [key, item] of Object.entries(value)) {
      into.push(key);
      allKeysDeep(item, into);
    }
  }
  return into;
}

beforeEach(() => {
  __resetAsyncStorageStub();
});

describe('navigation cache persistence via AsyncStorage (#623 slice 4)', () => {
  it('round-trips through the real adapter, keyed by member + org', async () => {
    await expect(
      writeNavigationCache(asyncStorage, 'member-1', 'org-1', response(), NOW),
    ).resolves.toBe(true);
    expect(__asyncStorageStubEntries().map(([key]) => key)).toEqual([
      navigationCacheKey('member-1', 'org-1'),
    ]);
    const read = await readNavigationCache(
      asyncStorage,
      'member-1',
      'org-1',
      NOW,
    );
    expect(read?.fetchedAt).toBe(NOW);
    expect(read?.response).toEqual(response());
    // A different member/org never reads it back.
    await expect(
      readNavigationCache(asyncStorage, 'member-2', 'org-1', NOW),
    ).resolves.toBeUndefined();
    await expect(
      readNavigationCache(asyncStorage, 'member-1', 'org-2', NOW),
    ).resolves.toBeUndefined();
  });

  it('persists no tokens or sensitive data: exact envelope keys, injected fields stripped', async () => {
    const poisoned = {
      ...response(),
      accessToken: 'must-never-persist',
      refreshToken: 'must-never-persist',
    } as ModeWorkspaceResponse;
    await writeNavigationCache(asyncStorage, 'member-1', 'org-1', poisoned, NOW);
    const [[, raw]] = __asyncStorageStubEntries();
    expect(raw).not.toContain('must-never-persist');
    const payload = JSON.parse(raw) as Record<string, unknown>;
    expect(Object.keys(payload).sort()).toEqual([
      'fetchedAt',
      'memberId',
      'orgId',
      'platform',
      'response',
      'v',
    ]);
    for (const key of allKeysDeep(payload)) {
      expect(key).not.toMatch(/token|secret|password|authorization|cookie/i);
    }
  });

  it('ruled defaults: fresh 30s, stale after, hard expiry 7 days evicts on read', async () => {
    expect(NAVIGATION_CACHE_FRESH_MS).toBe(30_000);
    expect(NAVIGATION_CACHE_MAX_AGE_MS).toBe(7 * 24 * 60 * 60 * 1000);
    expect(
      classifyNavigationCache({ fetchedAt: NOW }, NOW + NAVIGATION_CACHE_FRESH_MS),
    ).toBe('fresh');
    expect(
      classifyNavigationCache(
        { fetchedAt: NOW },
        NOW + NAVIGATION_CACHE_FRESH_MS + 1,
      ),
    ).toBe('stale');
    expect(
      classifyNavigationCache(
        { fetchedAt: NOW },
        NOW + NAVIGATION_CACHE_MAX_AGE_MS,
      ),
    ).toBe('stale');
    expect(
      classifyNavigationCache(
        { fetchedAt: NOW },
        NOW + NAVIGATION_CACHE_MAX_AGE_MS + 1,
      ),
    ).toBe('expired');

    await writeNavigationCache(asyncStorage, 'member-1', 'org-1', response(), NOW);
    await expect(
      readNavigationCache(
        asyncStorage,
        'member-1',
        'org-1',
        NOW + NAVIGATION_CACHE_MAX_AGE_MS + 1,
      ),
    ).resolves.toBeUndefined();
    // Hard expiry is an eviction, not just a hidden read.
    expect(__asyncStorageStubEntries()).toEqual([]);
  });
});

describe('logout / organisation-switch eviction (#623 slice 4)', () => {
  async function seed() {
    await writeNavigationCache(asyncStorage, 'member-1', 'org-1', response('org-1'), NOW);
    await writeNavigationCache(asyncStorage, 'member-1', 'org-2', response('org-2'), NOW);
    await writeNavigationCache(asyncStorage, 'member-2', 'org-1', response('org-1'), NOW);
    // Sentinels a sweep must never touch.
    await asyncStorage.set('avuny.outbox.v1', '{"pending":3}');
    await asyncStorage.set('avuny.mode-pref.v1.member-1.org-1', 'sales');
  }

  it('logout evicts every navigation entry and nothing else', async () => {
    await seed();
    const removed = await evictNavigationCacheOnIdentityChange(
      asyncStorage,
      { memberId: 'member-1', orgId: 'org-1' },
      null,
    );
    expect(removed.sort()).toEqual(
      [
        navigationCacheKey('member-1', 'org-1'),
        navigationCacheKey('member-1', 'org-2'),
        navigationCacheKey('member-2', 'org-1'),
      ].sort(),
    );
    expect(__asyncStorageStubEntries().map(([key]) => key).sort()).toEqual([
      'avuny.mode-pref.v1.member-1.org-1',
      'avuny.outbox.v1',
    ]);
  });

  it('organisation switch evicts the previous org, preserves the incoming key', async () => {
    await seed();
    const removed = await evictNavigationCacheOnIdentityChange(
      asyncStorage,
      { memberId: 'member-1', orgId: 'org-1' },
      { memberId: 'member-1', orgId: 'org-2' },
    );
    expect(removed).not.toContain(navigationCacheKey('member-1', 'org-2'));
    expect(removed).toContain(navigationCacheKey('member-1', 'org-1'));
    await expect(
      readNavigationCache(asyncStorage, 'member-1', 'org-2', NOW),
    ).resolves.toBeDefined();
    await expect(
      readNavigationCache(asyncStorage, 'member-1', 'org-1', NOW),
    ).resolves.toBeUndefined();
  });

  it('first login and unchanged identity evict nothing', async () => {
    await seed();
    await expect(
      evictNavigationCacheOnIdentityChange(asyncStorage, null, {
        memberId: 'member-1',
        orgId: 'org-1',
      }),
    ).resolves.toEqual([]);
    await expect(
      evictNavigationCacheOnIdentityChange(
        asyncStorage,
        { memberId: 'member-1', orgId: 'org-1' },
        { memberId: 'member-1', orgId: 'org-1' },
      ),
    ).resolves.toEqual([]);
    expect(__asyncStorageStubEntries()).toHaveLength(5);
  });
});

describe('criteria 4+5 continuity with a persisted cache (#623 slice 4)', () => {
  it('switching modes never clears the persisted cache, local data or outbox', async () => {
    await writeNavigationCache(asyncStorage, 'member-1', 'org-1', response(), NOW);
    await asyncStorage.set('avuny.outbox.v1', '{"pending":3,"failed":1}');
    const before = new Map(__asyncStorageStubEntries());
    for (const modeId of ['sales', 'pos', 'inventory']) {
      await writeSavedMode(asyncStorage, 'member-1', 'org-1', modeId);
    }
    const after = new Map(__asyncStorageStubEntries());
    expect(after.get(navigationCacheKey('member-1', 'org-1'))).toBe(
      before.get(navigationCacheKey('member-1', 'org-1')),
    );
    expect(after.get('avuny.outbox.v1')).toBe('{"pending":3,"failed":1}');
    // Only the preference key was added; POS wrote nothing, so the
    // last persisted choice is the final non-POS switch.
    expect([...after.keys()].sort()).toEqual(
      [...before.keys(), 'avuny.mode-pref.v1.member-1.org-1'].sort(),
    );
    expect(after.get('avuny.mode-pref.v1.member-1.org-1')).toBe('inventory');
  });

  it('reconnect refreshes navigation (refetch callback) and clears nothing', async () => {
    await writeNavigationCache(asyncStorage, 'member-1', 'org-1', response(), NOW);
    await asyncStorage.set('avuny.outbox.v1', '{"pending":3}');
    let listener: ((online: boolean) => void) | undefined;
    let timerFn: (() => void) | undefined;
    let clock = 0;
    const invalidations: string[] = [];
    const stop = createConnectivityMonitor({
      subscribe: (fn) => {
        listener = fn;
        return () => {
          listener = undefined;
        };
      },
      // Mirrors app-providers: invalidate only mode-workspace.
      onReconnect: () => invalidations.push('mode-workspace'),
      now: () => clock,
      schedule: (fn) => {
        timerFn = fn;
        return () => {
          timerFn = undefined;
        };
      },
    });
    listener?.(true);
    clock = 10;
    listener?.(false);
    clock = 20;
    listener?.(true);
    expect(invalidations).toEqual([]);
    clock = 1020;
    timerFn?.();
    expect(invalidations).toEqual(['mode-workspace']);
    stop();
    // Refetch, never clear: cache and outbox survive the reconnect.
    await expect(
      readNavigationCache(asyncStorage, 'member-1', 'org-1', NOW),
    ).resolves.toBeDefined();
    expect(await asyncStorage.get('avuny.outbox.v1')).toBe('{"pending":3}');
  });
});
