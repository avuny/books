import { describe, expect, it } from 'vitest';
import {
  clearSavedMode,
  modePreferenceKey,
  readSavedMode,
  resolveRequestedMode,
  savedModeIsStale,
  writeSavedMode,
  type ModePreferenceStorage,
} from './mode-preference';

function fakeStorage(initial: Record<string, string> = {}) {
  const map = new Map(Object.entries(initial));
  const storage: ModePreferenceStorage = {
    get: async (key) => map.get(key) ?? null,
    set: async (key, value) => void map.set(key, value),
    remove: async (key) => void map.delete(key),
  };
  return { map, storage };
}

const failing: ModePreferenceStorage = {
  get: async () => {
    throw new Error('keychain unavailable');
  },
  set: async () => {
    throw new Error('keychain unavailable');
  },
  remove: async () => {
    throw new Error('keychain unavailable');
  },
};

describe('mobile mode preference (#623 slice 1)', () => {
  it('keys by member + org with a SecureStore-safe key', () => {
    const key = modePreferenceKey('member-1', 'org-1');
    expect(key).toBe('avuny.mode-pref.v1.member-1.org-1');
    // SecureStore keys: alphanumerics, '.', '-', '_' only.
    expect(key).toMatch(/^[\w.-]+$/);
  });

  it('round-trips per member+org and does not leak across either', async () => {
    const { storage } = fakeStorage();
    await writeSavedMode(storage, 'member-1', 'org-1', 'sales');
    expect(await readSavedMode(storage, 'member-1', 'org-1')).toBe('sales');
    expect(await readSavedMode(storage, 'member-2', 'org-1')).toBeUndefined();
    expect(await readSavedMode(storage, 'member-1', 'org-2')).toBeUndefined();
  });

  it('no member id means no read or write', async () => {
    const { map, storage } = fakeStorage();
    expect(await writeSavedMode(storage, undefined, 'org-1', 'sales')).toBe(false);
    expect(map.size).toBe(0);
    expect(await readSavedMode(storage, undefined, 'org-1')).toBeUndefined();
  });

  it('never persists POS and keeps the previous preference', async () => {
    const { storage } = fakeStorage();
    await writeSavedMode(storage, 'member-1', 'org-1', 'inventory');
    expect(await writeSavedMode(storage, 'member-1', 'org-1', 'pos')).toBe(false);
    expect(await readSavedMode(storage, 'member-1', 'org-1')).toBe('inventory');
  });

  it('stored POS is stale: cleared, never requested', async () => {
    const key = modePreferenceKey('member-1', 'org-1');
    const { map, storage } = fakeStorage({ [key]: 'pos' });
    expect(await readSavedMode(storage, 'member-1', 'org-1')).toBeUndefined();
    expect(map.has(key)).toBe(false);
  });

  it('storage failures are swallowed', async () => {
    expect(await readSavedMode(failing, 'member-1', 'org-1')).toBeUndefined();
    expect(await writeSavedMode(failing, 'member-1', 'org-1', 'sales')).toBe(false);
    await expect(clearSavedMode(failing, 'member-1', 'org-1')).resolves.toBeUndefined();
  });

  it('explicit beats saved beats none; saved POS ignored', () => {
    expect(resolveRequestedMode({ explicitMode: 'sales', savedMode: 'inventory' }))
      .toEqual({ mode: 'sales', source: 'explicit' });
    expect(resolveRequestedMode({ explicitMode: undefined, savedMode: 'inventory' }))
      .toEqual({ mode: 'inventory', source: 'saved' });
    expect(resolveRequestedMode({ explicitMode: undefined, savedMode: 'pos' }))
      .toEqual({ mode: undefined, source: 'none' });
    expect(resolveRequestedMode({ explicitMode: undefined, savedMode: undefined }))
      .toEqual({ mode: undefined, source: 'none' });
  });

  it('stale saved mode is detected for clearing, never overwritten', () => {
    const saved = { mode: 'retired', source: 'saved' as const };
    expect(savedModeIsStale({ requested: saved, fallbackApplied: true, selectedModeId: 'inventory' })).toBe(true);
    expect(savedModeIsStale({ requested: saved, fallbackApplied: false, selectedModeId: 'inventory' })).toBe(true);
    expect(savedModeIsStale({ requested: saved, fallbackApplied: false, selectedModeId: 'retired' })).toBe(false);
    expect(
      savedModeIsStale({
        requested: { mode: 'retired', source: 'explicit' },
        fallbackApplied: true,
        selectedModeId: 'inventory',
      }),
    ).toBe(false);
  });
});
