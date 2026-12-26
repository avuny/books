import { describe, expect, it, vi } from 'vitest';

// The real client throws without EXPO_PUBLIC_API_URL at import time;
// vi.hoisted runs before the imports below are evaluated.
vi.hoisted(() => {
  process.env.EXPO_PUBLIC_API_URL = 'https://api.example.com/api';
});

import { MODULE_ROOTS, modulePath } from './client';

/**
 * #1265: 42 call sites in the mobile online data layer asked for `/organizations/{orgId}/...`
 * without their server module segment. The client prefixed only `/api`, so the request went to a
 * mount that does not exist and the screen rendered an empty list - items were the visible one
 * because its tab finally painted (#439) and the list request started failing behind it.
 *
 * `modulePath` is the cure at the call: a path is built under a root the server actually mounts,
 * and a root it does not mount throws here instead of 404ing on a device.
 *
 * The two guards that keep the class from coming back - the root list matching
 * `apps/server/src/api/routes.ts`, and no call in this app naming a segment that is not a mount -
 * live in `scripts/check-module-roots.mjs`, because they read files and this package typechecks
 * without Node's types. `pnpm test` runs both.
 */
describe('module roots (#1265)', () => {
  it('lists the server mounts it knows, with no duplicate and no trailing slash', () => {
    expect(MODULE_ROOTS.length).toBeGreaterThan(50);
    expect(new Set(MODULE_ROOTS).size).toBe(MODULE_ROOTS.length);
    for (const root of MODULE_ROOTS) {
      expect(root.startsWith('/')).toBe(true);
      expect(root.endsWith('/')).toBe(false);
      expect(root).not.toBe('/');
    }
  });

  it('builds a path under its root, with or without a leading slash on the tail', () => {
    expect(modulePath('/item', '/organizations/org-1/items')).toBe(
      '/item/organizations/org-1/items',
    );
    expect(modulePath('/item', 'organizations/org-1/items')).toBe(
      '/item/organizations/org-1/items',
    );
  });

  it('refuses a root the server does not mount', () => {
    expect(() => modulePath('/items' as never, '/organizations/org-1/items')).toThrow(
      /not a server module root/,
    );
  });
});
