import { describe, expect, it } from 'vitest';

/**
 * Import boundary (SyncEngine seam, audit §2.9): only the sync
 * seam files may import from '@powersync/*'. No feature,
 * repository, screen or other lib file may — they go through
 * getDb() and the SyncEngine interface. Test files are excluded:
 * they vi.mock('@powersync/*'), which is mocking, not a real
 * dependency.
 *
 * Implemented with import.meta.glob(?raw) so the test reads file
 * contents without node:fs (no @types/node in this app).
 */
// import.meta.glob is typed by the global ImportMeta augmentation in
// src/i18n/__tests__/keys-resolve.test.ts; vitest provides it at runtime.
const SOURCES = import.meta.glob('../../../**/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
}) as Record<string, string>;

// Files allowed to import @powersync/*, relative to src/.
const ALLOWED = new Set([
  'lib/sync/powersync.ts',
  'lib/db/client.ts',
  'lib/db/migrate-to-powersync.ts',
]);

const POWERSYNC_IMPORT = /(?:from\s+|import\(\s*|require\(\s*)['"]@powersync\//;

/** Glob keys are relative to this test file's directory; resolve them against it to get src-relative paths. */
function toSrcRel(key: string): string {
  const parts = key.split('/');
  let ups = 0;
  while (parts[0] === '..') {
    parts.shift();
    ups++;
  }
  const base = ['lib', 'sync', '__tests__'].slice(0, 3 - ups);
  return [...base, ...parts].join('/');
}

function sourceFiles(): [rel: string, content: string][] {
  return Object.entries(SOURCES)
    .map(([key, content]) => [toSrcRel(key), content] as [string, string])
    .filter(
      ([rel]) => !rel.includes('__tests__') && !rel.endsWith('.test.ts'),
    );
}

describe('PowerSync import boundary', () => {
  it('no file outside the sync seam imports @powersync/*', () => {
    const violations: string[] = [];
    for (const [rel, content] of sourceFiles()) {
      if (POWERSYNC_IMPORT.test(content) && !ALLOWED.has(rel)) {
        violations.push(rel);
      }
    }
    expect(violations).toEqual([]);
  });

  it('the seam files are exactly the allowed set', () => {
    const importers: string[] = [];
    for (const [rel, content] of sourceFiles()) {
      if (POWERSYNC_IMPORT.test(content)) importers.push(rel);
    }
    expect(importers.sort()).toEqual([...ALLOWED].sort());
  });
});
