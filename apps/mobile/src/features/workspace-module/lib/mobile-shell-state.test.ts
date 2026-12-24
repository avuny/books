import { describe, expect, it } from 'vitest';
import { APP_MODES, MODE_MOBILE_PRIMARY_MAX } from '@avuny/contracts/modes';
import type { ModeWorkspaceResponse } from '@avuny/contracts/navigation';
import type { MobileDestinationRoute } from '../../../lib/navigation/mobile-destinations';
import { deriveMobileShellModel } from './mobile-shell-state';

/**
 * #623 slice 1 — shell derivation against synthetic fixture
 * responses (labelled as such; the real mobile response is empty
 * today and the first test pins that the shell stays invisible).
 * Fixture destination keys use catalog destination ids; aligning
 * the workspace DTO's moduleKey to those ids is the #736 follow-up.
 */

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

function destination(key: string, locked = false) {
  return {
    key,
    label: key,
    icon: 'box',
    route: `/${key}`,
    permissionKeys: [],
    ...(locked ? { locked: { module: 'inventory', plan: 'pro' } } : {}),
  };
}

function mode(
  modeId: string,
  keys: string[],
  extra: { layout?: string; lockedKeys?: string[] } = {},
) {
  return {
    modeId,
    label: modeId,
    icon: 'box',
    layout: extra.layout ?? 'standard',
    applicationKey: 'general',
    versionId: 'v1',
    isDefault: modeId === 'inventory',
    sections: [
      {
        key: 'main',
        label: 'Main',
        icon: 'box',
        destinations: keys.map((key) =>
          destination(key, extra.lockedKeys?.includes(key)),
        ),
      },
    ],
  };
}

function response(
  overrides: Partial<ModeWorkspaceResponse> = {},
): ModeWorkspaceResponse {
  return {
    orgId: 'org-1',
    applications: [],
    globals: [destination('global.overview'), destination('global.settings')],
    selectedModeId: 'inventory',
    fallbackApplied: false,
    availableModes: [mode('inventory', ['inventory.items', 'inventory.warehouses'])],
    widgets: [],
    version: 1,
    ...overrides,
  };
}

const ADVERTISED = [
  route('inventory.items'),
  route('inventory.warehouses'),
  route('sales.orders'),
  route('global.overview'),
  route('global.settings'),
];

describe('deriveMobileShellModel (#623 slice 1)', () => {
  it('no response or empty response is invisible', () => {
    expect(deriveMobileShellModel(undefined)).toEqual({ visible: false });
    expect(
      deriveMobileShellModel(
        response({ availableModes: [], globals: [], selectedModeId: '' }),
        { advertised: ADVERTISED },
      ),
    ).toEqual({ visible: false });
  });

  it('real dual gate today: nothing advertised, shell invisible', () => {
    // No options: the real advertised set is empty (slice 0), so
    // even a populated response renders nothing new.
    expect(deriveMobileShellModel(response())).toEqual({ visible: false });
  });

  it('unadvertised/scaffold destination in response is excluded', () => {
    const model = deriveMobileShellModel(
      response({
        availableModes: [
          mode('inventory', ['inventory.items', 'inventory.secret-scaffold']),
        ],
      }),
      { advertised: ADVERTISED, declaredPrimariesByMode: { inventory: [] } },
    );
    expect(model.visible).toBe(true);
    if (!model.visible) return;
    const more = model.moreSections.flatMap((s) => s.destinations);
    expect(more.map((d) => d.id)).toEqual(['inventory.items']);
  });

  it('never invents primaries: none declared means all in More', () => {
    const model = deriveMobileShellModel(response(), {
      advertised: ADVERTISED,
      declaredPrimariesByMode: { inventory: [] },
    });
    expect(model.visible).toBe(true);
    if (!model.visible) return;
    expect(model.primaries).toEqual([]);
    expect(
      model.moreSections.flatMap((s) => s.destinations).map((d) => d.id),
    ).toEqual(['inventory.items', 'inventory.warehouses']);
  });

  it('declared primaries are capped at five, remainder to More', () => {
    const keys = Array.from({ length: 7 }, (_, i) => `inventory.d${i}`);
    const model = deriveMobileShellModel(
      response({ availableModes: [mode('inventory', keys)], globals: [] }),
      {
        advertised: keys.map(route),
        declaredPrimariesByMode: { inventory: keys },
      },
    );
    expect(model.visible).toBe(true);
    if (!model.visible) return;
    expect(model.primaries.map((d) => d.id)).toEqual(keys.slice(0, 5));
    expect(
      model.moreSections.flatMap((s) => s.destinations).map((d) => d.id),
    ).toEqual(keys.slice(5));
  });

  it('locked destination is a More signpost, never a primary', () => {
    const model = deriveMobileShellModel(
      response({
        availableModes: [
          mode('inventory', ['inventory.items', 'inventory.warehouses'], {
            lockedKeys: ['inventory.items'],
          }),
        ],
      }),
      {
        advertised: ADVERTISED,
        declaredPrimariesByMode: {
          inventory: ['inventory.items', 'inventory.warehouses'],
        },
      },
    );
    expect(model.visible).toBe(true);
    if (!model.visible) return;
    expect(model.primaries.map((d) => d.id)).toEqual(['inventory.warehouses']);
    const more = model.moreSections.flatMap((s) => s.destinations);
    expect(more.map((d) => d.id)).toEqual(['inventory.items']);
    expect(more[0]?.locked).toEqual({ module: 'inventory', plan: 'pro' });
  });

  it('globals stay outside modes and survive a mode switch', () => {
    const modes = [
      mode('inventory', ['inventory.items']),
      mode('sales', ['sales.orders']),
    ];
    for (const selectedModeId of ['inventory', 'sales']) {
      const model = deriveMobileShellModel(
        response({ availableModes: modes, selectedModeId }),
        { advertised: ADVERTISED, declaredPrimariesByMode: {} },
      );
      expect(model.visible).toBe(true);
      if (!model.visible) return;
      expect(model.selectedModeId).toBe(selectedModeId);
      expect(model.globals.map((d) => d.id)).toEqual([
        'global.overview',
        'global.settings',
      ]);
      expect(model.modes.filter((m) => m.active)).toHaveLength(1);
    }
  });

  it('POS is never derived: unknown selection picks non-POS', () => {
    const model = deriveMobileShellModel(
      response({
        availableModes: [
          mode('pos', ['sales.orders'], { layout: 'pos' }),
          mode('inventory', ['inventory.items']),
        ],
        selectedModeId: 'retired-mode',
      }),
      { advertised: ADVERTISED, declaredPrimariesByMode: {} },
    );
    expect(model.visible).toBe(true);
    if (!model.visible) return;
    expect(model.selectedModeId).toBe('inventory');
  });

  it('POS-only without server selection stays invisible', () => {
    const model = deriveMobileShellModel(
      response({
        availableModes: [mode('pos', ['sales.orders'], { layout: 'pos' })],
        selectedModeId: '',
        globals: [],
      }),
      { advertised: ADVERTISED, declaredPrimariesByMode: {} },
    );
    expect(model).toEqual({ visible: false });
  });

  it('explicit server-selected POS is honoured', () => {
    const model = deriveMobileShellModel(
      response({
        availableModes: [mode('pos', ['sales.orders'], { layout: 'pos' })],
        selectedModeId: 'pos',
        globals: [],
      }),
      { advertised: ADVERTISED, declaredPrimariesByMode: {} },
    );
    expect(model.visible).toBe(true);
    if (!model.visible) return;
    expect(model.selectedModeId).toBe('pos');
  });
  it('offline override derives the chosen mode from one response, labelled cache', () => {
    const model = deriveMobileShellModel(
      response({
        availableModes: [
          mode('inventory', ['inventory.items']),
          mode('sales', ['sales.orders']),
        ],
        selectedModeId: 'inventory',
      }),
      {
        advertised: ADVERTISED,
        declaredPrimariesByMode: {},
        selectedModeIdOverride: 'sales',
        presentation: { source: 'cache', fetchedAt: 123 },
      },
    );
    expect(model.visible).toBe(true);
    if (!model.visible) return;
    expect(model.selectedModeId).toBe('sales');
    expect(model.presentation).toEqual({ source: 'cache', fetchedAt: 123 });
    expect(model.globals.map((d) => d.id)).toEqual([
      'global.overview',
      'global.settings',
    ]);
  });

  it('cache derivation still dual-gates and keeps locked signposts', () => {
    const model = deriveMobileShellModel(
      response({
        availableModes: [
          mode('inventory', ['inventory.items', 'inventory.secret-scaffold'], {
            lockedKeys: ['inventory.items'],
          }),
        ],
      }),
      {
        advertised: ADVERTISED,
        declaredPrimariesByMode: { inventory: ['inventory.items'] },
        selectedModeIdOverride: 'inventory',
        presentation: { source: 'cache' },
      },
    );
    expect(model.visible).toBe(true);
    if (!model.visible) return;
    expect(model.primaries).toEqual([]);
    const more = model.moreSections.flatMap((section) => section.destinations);
    expect(more.map((d) => d.id)).toEqual(['inventory.items']);
    expect(more[0]?.locked).toEqual({ module: 'inventory', plan: 'pro' });
  });

  it('POS override honoured only when the response offered it', () => {
    const offered = deriveMobileShellModel(
      response({
        availableModes: [
          mode('inventory', ['inventory.items']),
          mode('pos', ['sales.orders'], { layout: 'pos' }),
        ],
        globals: [],
      }),
      {
        advertised: ADVERTISED,
        declaredPrimariesByMode: {},
        selectedModeIdOverride: 'pos',
        presentation: { source: 'cache' },
      },
    );
    expect(offered.visible && offered.selectedModeId).toBe('pos');

    const unoffered = deriveMobileShellModel(response(), {
      advertised: ADVERTISED,
      declaredPrimariesByMode: {},
      selectedModeIdOverride: 'pos',
      presentation: { source: 'cache' },
    });
    expect(unoffered.visible && unoffered.selectedModeId).toBe('inventory');
  });

  it('live derivation defaults to live presentation', () => {
    const model = deriveMobileShellModel(response(), {
      advertised: ADVERTISED,
      declaredPrimariesByMode: {},
    });
    expect(model.visible && model.presentation).toEqual({ source: 'live' });
  });
  it('duplicate declared primaries cannot consume cap slots (#623 slice 6)', () => {
    const keys = Array.from({ length: 7 }, (_, i) => `inventory.d${i}`);
    const model = deriveMobileShellModel(
      response({ availableModes: [mode('inventory', keys)], globals: [] }),
      {
        advertised: keys.map(route),
        declaredPrimariesByMode: {
          inventory: [keys[0]!, keys[0]!, keys[0]!, ...keys.slice(1)],
        },
      },
    );
    expect(model.visible).toBe(true);
    if (!model.visible) return;
    expect(model.primaries.map((d) => d.id)).toEqual(keys.slice(0, 5));
    expect(
      model.moreSections.flatMap((section) => section.destinations).map((d) => d.id),
    ).toEqual(keys.slice(5));
  });

  it('criterion 1 for every catalog mode: <=5 primaries, remainder discoverable in More', () => {
    // Synthetic advertised set (every destination of the mode, as if
    // both slice-0 gates had opened) and every destination declared
    // primary — the worst case for the cap. Primaries must stay
    // within MODE_MOBILE_PRIMARY_MAX, be unique and unlocked, and
    // primaries + More must partition the mode's destinations so
    // nothing is lost; globals stay outside the partition.
    for (const catalogMode of APP_MODES) {
      const keys = catalogMode.destinations.map((d) => d.id);
      const lockedKey = keys[0];
      const model = deriveMobileShellModel(
        response({
          availableModes: [
            mode(catalogMode.id, keys, {
              layout: catalogMode.layout,
              lockedKeys: lockedKey ? [lockedKey] : [],
            }),
          ],
          selectedModeId: catalogMode.id,
        }),
        {
          advertised: [...keys.map(route), route('global.overview'), route('global.settings')],
          declaredPrimariesByMode: { [catalogMode.id]: keys },
        },
      );
      expect(model.visible, catalogMode.id).toBe(true);
      if (!model.visible) continue;
      const primaryIds = model.primaries.map((d) => d.id);
      const moreIds = model.moreSections.flatMap((section) =>
        section.destinations.map((d) => d.id),
      );
      expect(primaryIds.length, catalogMode.id).toBeLessThanOrEqual(
        MODE_MOBILE_PRIMARY_MAX,
      );
      expect(new Set(primaryIds).size, catalogMode.id).toBe(primaryIds.length);
      expect(model.primaries.every((d) => !d.locked), catalogMode.id).toBe(true);
      expect([...primaryIds, ...moreIds].sort(), catalogMode.id).toEqual(
        [...keys].sort(),
      );
      expect(primaryIds.filter((id) => moreIds.includes(id)), catalogMode.id).toEqual([]);
      if (lockedKey) expect(moreIds, catalogMode.id).toContain(lockedKey);
      expect(model.globals.map((d) => d.id), catalogMode.id).toEqual([
        'global.overview',
        'global.settings',
      ]);
    }
  });

});
