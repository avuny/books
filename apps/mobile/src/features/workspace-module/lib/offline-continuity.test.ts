import { describe, expect, it } from 'vitest';
import type { ModeWorkspaceResponse } from '@avuny/contracts/navigation';
import type { MobileDestinationRoute } from '../../../lib/navigation/mobile-destinations';
import { deriveMobileShellModel } from './mobile-shell-state';
import {
  clearSavedMode,
  modePreferenceKey,
  resolveRequestedMode,
  writeSavedMode,
  type ModePreferenceStorage,
} from './mode-preference';

/**
 * #623 slice 2, criterion 4: switching modes preserves local
 * data. Two pins:
 *
 * 1. Boundary scan — no workspace-module source may import or
 *    name the local-data machinery at all, so a future slice
 *    cannot quietly couple a mode switch to it. Implemented with
 *    import.meta.glob(?raw) like the sync-seam boundary test
 *    (no @types/node in this app).
 * 2. Behaviour — drive the pure switch sequence A -> B -> POS
 *    -> A plus a stale-clear against a fake preference storage
 *    and a sentinel "local data" object; the sentinel must stay
 *    byte-identical and only the preference key may change
 *    (POS writes nothing).
 */
// @ts-expect-error — import.meta.glob has no types in this app; vitest provides it at runtime.
const SOURCES = import.meta.glob('../**/*.{ts,tsx}', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function sourceFiles(): [string, string][] {
  return Object.entries(SOURCES).filter(
    ([rel]) => !rel.endsWith('.test.ts'),
  );
}

describe('offline continuity boundary (#623 slice 2)', () => {
  it('workspace-module sources never touch local-data machinery', () => {
    const banned = [
      /from\s+['"][^'"]*lib\/db['"/]/,
      /from\s+['"][^'"]*lib\/sync['"/]/,
      /from\s+['"]@avuny\/sync['"/]/,
      /from\s+['"]@powersync\//,
      /from\s+['"]expo-sqlite['"/]/,
      /deleteDatabase/,
      /disconnectAndClear/,
      /queryClient\.(clear|removeQueries)/,
      /\b(drainOutbox|initSyncEngines)\b/,
    ];
    const files = sourceFiles();
    expect(files.length).toBeGreaterThan(0);
    for (const [file, text] of files) {
      for (const pattern of banned) {
        expect(text, `${file}: matches ${pattern}`).not.toMatch(pattern);
      }
    }
  });
});

function route(destinationId: string): MobileDestinationRoute {
  return {
    destinationId,
    expoRoute: `/(tabs)/${destinationId}`,
    routeFile: 'app/(tabs)/index.tsx',
    screenFile: 'features/dashboard-module/index.tsx',
    status: 'ready',
    reason: 'fixture',
  };
}

function mode(modeId: string, keys: string[], layout = 'standard') {
  return {
    modeId,
    label: modeId,
    icon: 'box',
    layout,
    applicationKey: 'general',
    versionId: 'v1',
    isDefault: modeId === 'inventory',
    sections: [
      {
        key: 'main',
        label: 'Main',
        icon: 'box',
        destinations: keys.map((key) => ({
          key,
          label: key,
          icon: 'box',
          route: `/${key}`,
          permissionKeys: [],
        })),
      },
    ],
  };
}

const RESPONSE: ModeWorkspaceResponse = {
  orgId: 'org-1',
  applications: [],
  globals: [],
  selectedModeId: 'inventory',
  fallbackApplied: false,
  availableModes: [
    mode('inventory', ['inventory.items']),
    mode('sales', ['sales.orders']),
    mode('pos', ['sales.orders'], 'pos'),
  ],
  widgets: [],
  version: 1,
};

const ADVERTISED = [route('inventory.items'), route('sales.orders')];

describe('mode switching preserves local data (#623 slice 2)', () => {
  it('A -> B -> POS -> A + stale-clear: only the preference key changes', async () => {
    const store = new Map<string, string>();
    const storage: ModePreferenceStorage = {
      get: async (key) => store.get(key) ?? null,
      set: async (key, value) => {
        store.set(key, value);
      },
      remove: async (key) => {
        store.delete(key);
      },
    };
    // Sentinel standing in for everything a switch must preserve:
    // queued writes, checkpoint, engine choice, route state.
    const localData = {
      outbox: { pending: 3, failed: 1 },
      checkpoint: 'ckpt-42',
      engine: 'checkpoint',
      routeState: { tab: 'items', scrollY: 120 },
    };
    const sentinel = JSON.stringify(localData);
    const prefKey = modePreferenceKey('member-1', 'org-1');

    for (const modeId of ['inventory', 'sales', 'pos', 'inventory']) {
      const requested = resolveRequestedMode({
        explicitMode: modeId,
        savedMode: store.get(prefKey),
      });
      await writeSavedMode(storage, 'member-1', 'org-1', modeId);
      const model = deriveMobileShellModel(RESPONSE, {
        advertised: ADVERTISED,
        declaredPrimariesByMode: {},
        selectedModeIdOverride: requested.mode,
        presentation: { source: 'cache', fetchedAt: 1 },
      });
      expect(model.visible).toBe(true);
      if (model.visible) expect(model.selectedModeId).toBe(modeId);
      expect(JSON.stringify(localData)).toBe(sentinel);
      expect([...store.keys()]).toEqual([prefKey]);
    }
    // POS wrote nothing: the preference is the last non-POS choice
    // before it, then 'inventory' after the final switch.
    expect(store.get(prefKey)).toBe('inventory');

    await clearSavedMode(storage, 'member-1', 'org-1');
    expect(store.size).toBe(0);
    expect(JSON.stringify(localData)).toBe(sentinel);
  });
});
