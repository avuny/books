import { APP_MODES, GLOBAL_DESTINATIONS } from '@avuny/contracts/modes';

/**
 * Mobile readiness truth (#623 slice 0).
 *
 * The catalog (`@avuny/contracts/modes`) owns `ready.mobile`: true only
 * when a destination's page, its data and its tests exist on mobile.
 * This map is the mobile half of that claim — which Expo route would
 * serve a catalog destination, and whether that screen is real yet.
 *
 * Audited against `dev` on 2026-12-17: the Expo app has four tab
 * routes (overview, items, sales orders, settings) and every one of
 * them renders a scaffold screen (a translated title, an empty list,
 * or hard-coded sync counts) with no feature tests. No other catalog
 * destination has an Expo route at all. So every entry below is
 * `scaffold`, no destination is `ready.mobile`, and nothing is
 * advertised. That emptiness is the deliverable: the selector slices
 * that follow must not offer a destination until both gates open.
 * Slice 5 closes the last advertising surface: the legacy Expo tab
 * bar gates every tab's `href` on this same advertised set
 * (`tabHrefForDestination`), so a scaffold tab is not presented as
 * available while it waits for both gates.
 *
 * A destination is advertised only when BOTH hold:
 *   1. the catalog says `ready.mobile === true`, and
 *   2. this map has an entry for it with `status: 'ready'`.
 * Flipping one without the other advertises nothing, so a scaffold
 * screen can never be offered by a catalog edit alone, and a finished
 * screen stays hidden until the catalog flip lands with its tests.
 */
export interface MobileDestinationRoute {
  /** Catalog destination id, e.g. `inventory.items`. */
  destinationId: string;
  /** Expo Router href for the destination's primary screen. */
  expoRoute: string;
  /** Route file under `apps/mobile/src/`, proving the route exists. */
  routeFile: string;
  /** Screen file under `apps/mobile/src/` the route renders. */
  screenFile: string;
  /**
   * `scaffold`: route exists but the screen is a placeholder — never
   * advertised. `ready`: real screen, data and tests — may be
   * advertised once the catalog also flips `ready.mobile`.
   */
  status: 'scaffold' | 'ready';
  /** Why the status is what it is, from the audit. */
  reason: string;
}

export const MOBILE_DESTINATION_ROUTES: readonly MobileDestinationRoute[] = [
  {
    destinationId: 'global.overview',
    expoRoute: '/(tabs)',
    routeFile: 'app/(tabs)/index.tsx',
    screenFile: 'features/dashboard-module/index.tsx',
    status: 'scaffold',
    reason:
      'DashboardView renders only the translated dashboard title; no widgets, data or tests.',
  },
  {
    destinationId: 'inventory.items',
    expoRoute: '/(tabs)/items',
    routeFile: 'app/(tabs)/items.tsx',
    screenFile: 'features/item-module/list/item-list.tsx',
    status: 'scaffold',
    reason:
      'ItemList renders the title and an empty FlatList; not wired to the API or local SQLite, no tests.',
  },
  {
    destinationId: 'sales.orders',
    expoRoute: '/(tabs)/sales-orders',
    routeFile: 'app/(tabs)/sales-orders.tsx',
    screenFile: 'features/sales-order-module/index.tsx',
    status: 'scaffold',
    reason:
      'SalesOrderList renders only the translated title; no data, posting path or tests.',
  },
  {
    destinationId: 'global.settings',
    expoRoute: '/(tabs)/settings',
    routeFile: 'app/(tabs)/settings.tsx',
    screenFile: 'app/(tabs)/settings.tsx',
    status: 'scaffold',
    reason:
      'Settings tab renders the title and a sync status with hard-coded zero counts; no settings surface or tests.',
  },
];

/** The Expo route mapped to a destination, advertised or not. */
export function mobileRouteForDestination(
  destinationId: string,
  routes: readonly MobileDestinationRoute[] = MOBILE_DESTINATION_ROUTES,
): MobileDestinationRoute | undefined {
  return routes.find((r) => r.destinationId === destinationId);
}

interface CatalogDestinationReadiness {
  id: string;
  ready: { mobile: boolean };
}

/** Every catalog destination (mode and global) with its readiness. */
export function catalogDestinations(): CatalogDestinationReadiness[] {
  return [
    ...APP_MODES.flatMap((mode) => mode.destinations),
    ...GLOBAL_DESTINATIONS,
  ];
}

/**
 * Destinations mobile may advertise: catalog `ready.mobile` AND a
 * `ready` route in this map. Scaffold-only destinations are never in
 * the result, whatever either side says on its own.
 */
export function advertisedMobileDestinations(
  destinations: readonly CatalogDestinationReadiness[] = catalogDestinations(),
  routes: readonly MobileDestinationRoute[] = MOBILE_DESTINATION_ROUTES,
): MobileDestinationRoute[] {
  const readyIds = new Set(
    destinations.filter((d) => d.ready.mobile).map((d) => d.id),
  );
  return routes.filter(
    (r) => r.status === 'ready' && readyIds.has(r.destinationId),
  );
}

/**
 * Tab-bar `href` for a legacy tab destination (#623 slice 5,
 * criterion 7): `undefined` (Expo Router's default href, tab shown)
 * only when the destination is in the dual-gate advertised set;
 * `null` (tab hidden, route still registered) otherwise. A scaffold
 * screen therefore never appears in the tab bar as available, and
 * the tab returns on its own once catalog `ready.mobile` and a
 * `ready` route both land — no layout edit needed at flip time.
 */
export function tabHrefForDestination(
  destinationId: string,
  advertised: readonly MobileDestinationRoute[] = advertisedMobileDestinations(),
): undefined | null {
  return advertised.some((r) => r.destinationId === destinationId)
    ? undefined
    : null;
}
