import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';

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
 * These tests are the tripwire rather than the memory: one reads the server's own route file and
 * fails if `MODULE_ROOTS` drifts from it, the other reads every call in this app and fails on a
 * first segment the server does not mount. When the rest of the `*-api.ts` files arrive from the
 * mobile branch, an unprefixed path fails here instead of on a device.
 */

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

const serverMounts = (): string[] => {
  const source = readFileSync(here('../../../server/src/api/routes.ts'), 'utf8');
  const mounts = [...source.matchAll(/app\.route\("([^"]*)"/g)].map((match) => match[1]!);
  return [...new Set(mounts.filter((mount) => mount !== '/'))].sort();
};

const sourceFiles = (dir: string): string[] =>
  readdirSync(dir, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => join(entry.parentPath, entry.name))
    .filter((file) => /\.tsx?$/.test(file) && !/\.test\.tsx?$/.test(file));

describe('the server module roots (#1265)', () => {
  it('matches the mounts the server actually declares', () => {
    expect([...MODULE_ROOTS].sort()).toEqual(serverMounts());
  });

  it('builds a path under its root and refuses a root the server does not mount', () => {
    expect(modulePath('/item', '/organizations/org-1/items')).toBe(
      '/item/organizations/org-1/items',
    );
    expect(modulePath('/item', 'organizations/org-1/items')).toBe(
      '/item/organizations/org-1/items',
    );
    expect(() => modulePath('/items' as never, '/organizations/org-1/items')).toThrow(
      /not a server module root/,
    );
  });

  it('finds no call in this app that names a segment the server does not mount', () => {
    const mounts = new Set(serverMounts());
    const offenders: string[] = [];

    for (const file of sourceFiles(here('..'))) {
      const source = readFileSync(file, 'utf8');
      const calls = [
        ...source.matchAll(/apiClient\.(?:get|post)\(\s*[`'"]([^`'"]*)/g),
        ...source.matchAll(/modulePath\(\s*'([^']*)'/g),
      ];
      for (const call of calls) {
        const path = call[1]!;
        if (!path.startsWith('/')) continue;
        const [root] = path.split('/').filter(Boolean);
        if (!root || !mounts.has(`/${root}`)) offenders.push(`${file}: ${path}`);
      }
    }

    expect(offenders).toEqual([]);
  });
});
