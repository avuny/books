import { describe, expect, it } from 'vitest';
import { DASHBOARD_WIDGET_IDS } from '@avuny/contracts/dashboard';
import { resources } from '../resources';

/**
 * Every static `t()` key used in src must resolve against the
 * contracts locales the app actually renders (Phase 5 QA §3.1/§3.3:
 * 172 calls rendered an English default or a raw key fragment
 * because the key did not exist). This test is the regression net:
 * adding a `t('ns:key')` call without the contracts key fails here
 * before it can ship as a raw key or an English-only string.
 *
 * Scope: static string-literal keys only. Dynamic template keys
 * (`t(`labels.status.${s}`)`) are not statically verifiable and are
 * skipped — except the dashboard widget labels, which are checked
 * exhaustively below via DASHBOARD_WIDGET_IDS. Calls inside comments
 * are ignored (comment stripping is string-aware, so `//` inside a
 * string literal does not hide a call).
 *
 * Source is read with `import.meta.glob(..., '?raw')` rather than
 * node:fs: this package has no node types and no node: imports.
 */

// Minimal typing for Vite's import.meta.glob — vite/client types are
// not resolvable from this package (vitest is its only vite-adjacent
// dependency), and the glob is a test-only file reader.
declare global {
  interface ImportMeta {
    glob(
      pattern: string,
      options: { eager: true; query: string; import: string },
    ): Record<string, string>;
  }
}

const SOURCES = import.meta.glob('../../**/*.{ts,tsx}', {
  eager: true,
  query: '?raw',
  import: 'default',
});

function stripComments(text: string): string {
  let out = '';
  let i = 0;
  const n = text.length;
  while (i < n) {
    const c = text[i];
    if (c === '/' && text[i + 1] === '/') {
      const end = text.indexOf('\n', i);
      out += '\n';
      i = end === -1 ? n : end + 1;
      continue;
    }
    if (c === '/' && text[i + 1] === '*') {
      const end = text.indexOf('*/', i + 2);
      i = end === -1 ? n : end + 2;
      continue;
    }
    if (c === "'" || c === '"' || c === '`') {
      const quote = c;
      let j = i + 1;
      while (j < n) {
        if (text[j] === '\\') {
          j += 2;
          continue;
        }
        if (text[j] === quote) break;
        if (quote !== '`' && text[j] === '\n') break;
        j += 1;
      }
      out += text.slice(i, Math.min(j + 1, n));
      i = Math.min(j + 1, n);
      continue;
    }
    out += c;
    i += 1;
  }
  return out;
}

function lookup(
  lang: 'en' | 'ar',
  namespace: string,
  key: string,
): unknown {
  const ns = (resources as unknown as Record<string, Record<string, unknown>>)[
    lang
  ]?.[namespace];
  if (ns === undefined) return undefined;
  return key.split('.').reduce<unknown>(
    (acc, part) =>
      acc !== null && typeof acc === 'object'
        ? (acc as Record<string, unknown>)[part]
        : undefined,
    ns,
  );
}

describe('every static t() key resolves', () => {
  it('has no missing keys in src (en and ar)', () => {
    const missing: string[] = [];
    const callPattern = /\bt\(\s*(['"])((?:\\.|(?!\1).)*?)\1/g;
    for (const [globPath, raw] of Object.entries(SOURCES)) {
      const path = globPath.replace(/^\.\.\/\.\.\//, 'src/');
      if (path.includes('__tests__') || path.includes('.test.')) continue;
      if (path.endsWith('.d.ts')) continue;
      const text = stripComments(raw);
      const nsMatch = text.match(/useTranslation\(\s*['"]([^'"]+)['"]\s*\)/);
      const defaultNs = nsMatch?.[1] ?? 'common';
      for (const match of text.matchAll(callPattern)) {
        const rawKey = match[2];
        if (rawKey.includes('${')) continue;
        const [ns, key] = rawKey.includes(':')
          ? (rawKey.split(/:(.*)/s).slice(0, 2) as [string, string])
          : [defaultNs, rawKey];
        if (lookup('en', ns, key) === undefined) {
          missing.push(`${path}: ${ns}:${key} (en)`);
        } else if (lookup('ar', ns, key) === undefined) {
          missing.push(`${path}: ${ns}:${key} (ar)`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('resolves every dashboard widget label (dynamic widgetLabel template)', () => {
    // `widgetLabel` in features/dashboard-module/index.tsx renders
    // t(`dashboard:widgets.${id}`) for every widget id; the ids come
    // from the server layout, so each one must have a contracts key.
    const missing: string[] = [];
    for (const id of DASHBOARD_WIDGET_IDS) {
      if (lookup('en', 'dashboard', `widgets.${id}`) === undefined) {
        missing.push(`dashboard:widgets.${id} (en)`);
      }
      if (lookup('ar', 'dashboard', `widgets.${id}`) === undefined) {
        missing.push(`dashboard:widgets.${id} (ar)`);
      }
    }
    expect(missing).toEqual([]);
  });
});
