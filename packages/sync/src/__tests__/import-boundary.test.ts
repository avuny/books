import { describe, expect, it } from 'vitest';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const SRC = join(dirname(fileURLToPath(import.meta.url)), '..');

/** Every .ts source file under packages/sync/src (tests excluded). */
function sourceFiles(dir: string): string[] {
  const out: string[] = [];
  for (const entry of readdirSync(dir)) {
    const path = join(dir, entry);
    if (statSync(path).isDirectory()) {
      if (entry === '__tests__') continue;
      out.push(...sourceFiles(path));
    } else if (entry.endsWith('.ts')) {
      out.push(path);
    }
  }
  return out;
}

/**
 * PINNED boundary: `@avuny/sync` is host-agnostic by construction.
 * No Expo / React Native imports, no PowerSync SDK, no app code,
 * no Node-only APIs, no server package — the platform pieces
 * (SQLite driver, key storage, PowerSync) arrive through the
 * `SyncHost` injected via `configureSync` (see host.ts). If a
 * file needs a platform capability, add it to the host contract
 * — do not import the platform here.
 */
describe('import boundary: @avuny/sync is host-agnostic', () => {
  const files = sourceFiles(SRC);

  it('has source files to check', () => {
    expect(files.length).toBeGreaterThan(0);
  });

  it('imports no expo-*, react-native, @powersync/* or apps/mobile code', () => {
    const banned = [
      /from\s+['"]expo-/,
      /from\s+['"]react-native['"/]/,
      /from\s+['"]@powersync\//,
      /from\s+['"]@avuny\/db['"/]/,
      // An import of app code (mentions in comments are fine).
      /from\s+['"][^'"]*apps\/mobile/,
      /import\(\s*['"][^'"]*apps\/mobile/,
      // Drizzle drivers are host-owned: only the sqlite-core
      // table/query builders may be imported, never a driver.
      /from\s+['"]drizzle-orm\/(expo-sqlite|better-sqlite3|node-postgres|neon-http|postgres-js|bun-sqlite|d1|libsql|planetscale|turso|vercel-postgres|aws-data-api|pglite|bun-sql)/,
      // No Node-only APIs: the package runs on phones and Electron.
      /from\s+['"]node:/,
      /from\s+['"]fs['"/]/,
      /from\s+['"]path['"/]/,
      /process\.env/,
    ];
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const pattern of banned) {
        expect(text, `${file}: matches ${pattern}`).not.toMatch(pattern);
      }
    }
  });

  it('imports drizzle only from drizzle-orm and drizzle-orm/sqlite-core', () => {
    for (const file of files) {
      const text = readFileSync(file, 'utf8');
      for (const match of text.matchAll(/from\s+['"](drizzle-orm[^'"]*)['"]/g)) {
        expect(
          ['drizzle-orm', 'drizzle-orm/sqlite-core'].includes(match[1]!),
          `${file}: drizzle import ${match[1]!} is not sqlite-core`,
        ).toBe(true);
      }
    }
  });
});
