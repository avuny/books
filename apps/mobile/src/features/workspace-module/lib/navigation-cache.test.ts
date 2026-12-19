import { describe, expect, it } from 'vitest';
import type { ModeWorkspaceResponse } from '@avuny/contracts/navigation';
import {
  classifyNavigationCache,
  evictNavigationCache,
  navigationCacheKey,
  parseNavigationCache,
  readNavigationCache,
  shouldEvictNavigationCache,
  writeNavigationCache,
  NAVIGATION_CACHE_MAX_AGE_MS,
  type NavigationCacheStorage,
} from './navigation-cache';

/**
 * #623 slice 2 — presentation-only navigation cache against a
 * synthetic fixture response and a fake injected storage (no
 * concrete adapter is ruled/wired yet).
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

function fakeStorage() {
  const map = new Map<string, string>();
  const storage: NavigationCacheStorage = {
    get: async (key) => map.get(key) ?? null,
    set: async (key, value) => {
      map.set(key, value);
    },
    remove: async (key) => {
      map.delete(key);
    },
  };
  return { map, storage };
}

describe('navigation cache (#623 slice 2)', () => {
  it('round-trips verbatim, keyed by member + org', async () => {
    const { map, storage } = fakeStorage();
    await expect(
      writeNavigationCache(storage, 'member-1', 'org-1', response(), NOW),
    ).resolves.toBe(true);
    expect([...map.keys()]).toEqual([navigationCacheKey('member-1', 'org-1')]);
    const read = await readNavigationCache(storage, 'member-1', 'org-1', NOW);
    expect(read?.fetchedAt).toBe(NOW);
    expect(read?.response).toEqual(response());
  });

  it('no storage / no member / org mismatch writes and reads nothing', async () => {
    const { map, storage } = fakeStorage();
    await expect(
      writeNavigationCache(null, 'member-1', 'org-1', response(), NOW),
    ).resolves.toBe(false);
    await expect(
      writeNavigationCache(storage, undefined, 'org-1', response(), NOW),
    ).resolves.toBe(false);
    await expect(
      writeNavigationCache(storage, 'member-1', 'org-2', response(), NOW),
    ).resolves.toBe(false);
    expect(map.size).toBe(0);
    await expect(
      readNavigationCache(storage, 'member-1', 'org-1', NOW),
    ).resolves.toBeUndefined();
  });

  it('corrupt, foreign-member and foreign-org envelopes are absent', async () => {
    const { map, storage } = fakeStorage();
    await writeNavigationCache(storage, 'member-1', 'org-1', response(), NOW);
    const raw = map.get(navigationCacheKey('member-1', 'org-1'))!;
    expect(parseNavigationCache('not json', 'member-1', 'org-1', NOW)).toBeUndefined();
    expect(parseNavigationCache(raw, 'member-2', 'org-1', NOW)).toBeUndefined();
    expect(parseNavigationCache(raw, 'member-1', 'org-2', NOW)).toBeUndefined();
    const tampered = JSON.parse(raw) as Record<string, unknown>;
    tampered.response = { availableModes: 'nope' };
    expect(
      parseNavigationCache(JSON.stringify(tampered), 'member-1', 'org-1', NOW),
    ).toBeUndefined();
    const wrongOrg = JSON.parse(raw) as { response: { orgId: string } };
    wrongOrg.response.orgId = 'org-9';
    expect(
      parseNavigationCache(JSON.stringify(wrongOrg), 'member-1', 'org-1', NOW),
    ).toBeUndefined();
  });

  it('classifies fresh / stale / expired; expired is dropped on read', async () => {
    expect(classifyNavigationCache({ fetchedAt: NOW }, NOW)).toBe('fresh');
    expect(classifyNavigationCache({ fetchedAt: NOW }, NOW + 60_000)).toBe('stale');
    expect(
      classifyNavigationCache(
        { fetchedAt: NOW },
        NOW + NAVIGATION_CACHE_MAX_AGE_MS + 1,
      ),
    ).toBe('expired');
    const { storage } = fakeStorage();
    await writeNavigationCache(storage, 'member-1', 'org-1', response(), NOW);
    await expect(
      readNavigationCache(
        storage,
        'member-1',
        'org-1',
        NOW + NAVIGATION_CACHE_MAX_AGE_MS + 1,
      ),
    ).resolves.toBeUndefined();
  });

  it('evicts only on definitive 403/404, keeps on transient', async () => {
    expect(shouldEvictNavigationCache(403)).toBe(true);
    expect(shouldEvictNavigationCache(404)).toBe(true);
    expect(shouldEvictNavigationCache(500)).toBe(false);
    expect(shouldEvictNavigationCache(401)).toBe(false);
    expect(shouldEvictNavigationCache(undefined)).toBe(false);
    const { map, storage } = fakeStorage();
    await writeNavigationCache(storage, 'member-1', 'org-1', response(), NOW);
    await evictNavigationCache(storage, 'member-1', 'org-1');
    expect(map.size).toBe(0);
  });

  it('storage errors are swallowed, never thrown into the shell', async () => {
    const broken: NavigationCacheStorage = {
      get: async () => {
        throw new Error('nope');
      },
      set: async () => {
        throw new Error('nope');
      },
      remove: async () => {
        throw new Error('nope');
      },
    };
    await expect(
      readNavigationCache(broken, 'member-1', 'org-1', NOW),
    ).resolves.toBeUndefined();
    await expect(
      writeNavigationCache(broken, 'member-1', 'org-1', response(), NOW),
    ).resolves.toBe(false);
    await expect(
      evictNavigationCache(broken, 'member-1', 'org-1'),
    ).resolves.toBeUndefined();
  });
});
