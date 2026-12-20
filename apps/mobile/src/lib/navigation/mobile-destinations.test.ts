import { describe, expect, it } from 'vitest';
import {
  APP_MODES,
  GLOBAL_DESTINATIONS,
  mobilePrimaryDestinations,
  selectableModes,
} from '@avuny/contracts/modes';
import {
  MOBILE_DESTINATION_ROUTES,
  advertisedMobileDestinations,
  catalogDestinations,
  mobileRouteForDestination,
  tabHrefForDestination,
  type MobileDestinationRoute,
} from './mobile-destinations';

/**
 * #623 slice 0 — readiness truth. Scaffold-only destinations are
 * never advertised: a destination needs the catalog's `ready.mobile`
 * AND a `ready` Expo route in the map, and today it has neither.
 */

// Raw sources under src/, so the audit claims below are checked
// against the files that actually ship (same pattern as the sync
// import-boundary test; no node:fs types in this app).
// @ts-expect-error — import.meta.glob has no types in this app; vitest provides it at runtime.
const SOURCES = import.meta.glob('../../**/*.tsx', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

function sourceOf(srcRelPath: string): string | undefined {
  const key = Object.keys(SOURCES).find((k) =>
    k.endsWith(`/${srcRelPath}`),
  );
  return key ? SOURCES[key] : undefined;
}

describe('mobile readiness truth (#623 slice 0)', () => {
  it('no catalog destination or mode is mobile-ready yet', () => {
    for (const mode of APP_MODES) {
      expect(mode.ready.mobile, mode.id).toBe(false);
      expect(mobilePrimaryDestinations(mode), mode.id).toEqual([]);
    }
    for (const destination of catalogDestinations()) {
      expect(destination.ready.mobile, destination.id).toBe(false);
    }
    expect(selectableModes('mobile')).toEqual([]);
    expect(advertisedMobileDestinations()).toEqual([]);
  });

  it('maps only real catalog destinations, once each', () => {
    const catalogIds = new Set(catalogDestinations().map((d) => d.id));
    const mapped = MOBILE_DESTINATION_ROUTES.map((r) => r.destinationId);
    expect(new Set(mapped).size).toBe(mapped.length);
    for (const id of mapped) expect(catalogIds.has(id), id).toBe(true);
    // The four tab routes are the whole Expo surface on dev; every
    // other destination has no route and therefore no map entry.
    expect(mapped.sort()).toEqual([
      'global.overview',
      'global.settings',
      'inventory.items',
      'sales.orders',
    ]);
    expect(mobileRouteForDestination('inventory.warehouses')).toBeUndefined();
    expect(GLOBAL_DESTINATIONS.length).toBeGreaterThan(0);
  });

  it('every mapped route and screen file exists and is scaffold', () => {
    for (const route of MOBILE_DESTINATION_ROUTES) {
      expect(route.status, route.destinationId).toBe('scaffold');
      expect(sourceOf(route.routeFile), route.routeFile).toBeDefined();
      const screen = sourceOf(route.screenFile);
      expect(screen, route.screenFile).toBeDefined();
      // The screen still calls itself scaffold. When a real screen
      // lands this fails, forcing the re-audit that flips the map
      // entry and the catalog together instead of drifting.
      expect(screen, route.screenFile).toMatch(/scaffold/i);
    }
  });

  it('a scaffold route is never advertised, even if the catalog flips', () => {
    const flipped = catalogDestinations().map((d) => ({
      ...d,
      ready: { mobile: true },
    }));
    expect(advertisedMobileDestinations(flipped)).toEqual([]);
  });

  it('a ready route stays hidden until the catalog flips too', () => {
    const readyRoutes: MobileDestinationRoute[] =
      MOBILE_DESTINATION_ROUTES.map((r) => ({ ...r, status: 'ready' }));
    expect(
      advertisedMobileDestinations(catalogDestinations(), readyRoutes),
    ).toEqual([]);
  });

  it('advertises only when catalog and route are both ready', () => {
    const destinations = catalogDestinations().map((d) => ({
      ...d,
      ready: { mobile: d.id === 'inventory.items' },
    }));
    const routes: MobileDestinationRoute[] = MOBILE_DESTINATION_ROUTES.map(
      (r) =>
        r.destinationId === 'inventory.items'
          ? { ...r, status: 'ready' as const }
          : r,
    );
    expect(
      advertisedMobileDestinations(destinations, routes).map(
        (r) => r.destinationId,
      ),
    ).toEqual(['inventory.items']);
  });

  it('advertises a mobile-ready destination whether or not it is web-ready (#623 criterion 2)', () => {
    // The advertised set's input type carries only ready.mobile, so the
    // web flag is structurally invisible; these fixtures carry it anyway
    // to prove its value cannot change the outcome either way.
    type WithWeb = { id: string; ready: { web: boolean; mobile: boolean } };
    const routes: MobileDestinationRoute[] = MOBILE_DESTINATION_ROUTES.map(
      (r) =>
        r.destinationId === 'inventory.items'
          ? { ...r, status: 'ready' as const }
          : r,
    );
    const mobileOnly: WithWeb[] = [
      { id: 'inventory.items', ready: { web: false, mobile: true } },
    ];
    const bothReady: WithWeb[] = [
      { id: 'inventory.items', ready: { web: true, mobile: true } },
    ];
    expect(
      advertisedMobileDestinations(mobileOnly, routes).map(
        (r) => r.destinationId,
      ),
    ).toEqual(['inventory.items']);
    expect(
      advertisedMobileDestinations(bothReady, routes).map(
        (r) => r.destinationId,
      ),
    ).toEqual(['inventory.items']);
  });

  it('never advertises a web-only destination, even with a ready route (#623 criterion 2)', () => {
    type WithWeb = { id: string; ready: { web: boolean; mobile: boolean } };
    const routes: MobileDestinationRoute[] = MOBILE_DESTINATION_ROUTES.map(
      (r) => ({ ...r, status: 'ready' as const }),
    );
    const webOnly: WithWeb[] = MOBILE_DESTINATION_ROUTES.map((r) => ({
      id: r.destinationId,
      ready: { web: true, mobile: false },
    }));
    const neither: WithWeb[] = MOBILE_DESTINATION_ROUTES.map((r) => ({
      id: r.destinationId,
      ready: { web: false, mobile: false },
    }));
    expect(advertisedMobileDestinations(webOnly, routes)).toEqual([]);
    expect(advertisedMobileDestinations(neither, routes)).toEqual([]);
  });

  it('no scaffold tab is advertised in the tab bar today (#623 slice 5)', () => {
    // Criterion 7 at the last advertising surface: every legacy tab
    // destination resolves to href null against the real advertised
    // set, so the tab bar presents none of them as available.
    for (const route of MOBILE_DESTINATION_ROUTES) {
      expect(
        tabHrefForDestination(route.destinationId),
        route.destinationId,
      ).toBeNull();
    }
  });

  it('a catalog flip alone does not surface a scaffold tab', () => {
    const flipped = catalogDestinations().map((d) => ({
      ...d,
      ready: { mobile: true },
    }));
    const advertised = advertisedMobileDestinations(flipped);
    for (const route of MOBILE_DESTINATION_ROUTES) {
      expect(
        tabHrefForDestination(route.destinationId, advertised),
        route.destinationId,
      ).toBeNull();
    }
  });

  it('a tab surfaces only when catalog and route are both ready', () => {
    const destinations = catalogDestinations().map((d) => ({
      ...d,
      ready: { mobile: d.id === 'inventory.items' },
    }));
    const routes: MobileDestinationRoute[] = MOBILE_DESTINATION_ROUTES.map(
      (r) =>
        r.destinationId === 'inventory.items'
          ? { ...r, status: 'ready' as const }
          : r,
    );
    const advertised = advertisedMobileDestinations(destinations, routes);
    expect(
      tabHrefForDestination('inventory.items', advertised),
    ).toBeUndefined();
    expect(tabHrefForDestination('sales.orders', advertised)).toBeNull();
    expect(tabHrefForDestination('global.overview', advertised)).toBeNull();
    expect(tabHrefForDestination('global.settings', advertised)).toBeNull();
    // An unmapped destination never gets a tab.
    expect(tabHrefForDestination('inventory.warehouses', advertised)).toBeNull();
  });

  it('the tab layout gates every legacy tab on the advertised set', () => {
    // Source pin (same pattern as the route/screen audit above): the
    // layout must ask tabHrefForDestination for each scaffold tab
    // destination, so a future edit cannot silently re-advertise one
    // by dropping the href gate.
    const layout = sourceOf('app/(tabs)/_layout.tsx');
    expect(layout).toBeDefined();
    for (const route of MOBILE_DESTINATION_ROUTES) {
      expect(layout, route.destinationId).toContain(
        `tabHrefForDestination('${route.destinationId}', advertised)`,
      );
    }
  });
  it('one primary surface: legacy tab bar hides while the shell is visible (#623 slice 6)', () => {
    // Criterion 1 at the composed surface: with the shell visible
    // the mode tab bar (<=5 primaries + More) / tablet rail is the
    // only primary navigation. If the legacy Expo tab bar also
    // showed, an advertised primary (and More) would appear twice.
    const layout = sourceOf('app/(tabs)/_layout.tsx');
    expect(layout).toBeDefined();
    expect(layout).toContain(
      'const showTabBar = !model.visible && advertised.length > 0;',
    );
    expect(layout).not.toContain('model.visible || advertised.length > 0');
  });

});
