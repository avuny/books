import { describe, expect, it } from 'vitest';
import { resources } from '../resources';

/**
 * Pagination summaries (Phase 5 QA §3.2): the contracts values use
 * single braces (`{from}–{to} of {total}`) and the list containers
 * fill them with the manual `.replace` pattern — i18next-options
 * interpolation does not apply, so a template that survives the
 * replace chain renders literal `{from}` on screen. These tests run
 * the exact replace chain the containers use against the real
 * contracts values and assert no `{…}` placeholder survives, in
 * both languages, for a page and for the empty list.
 */
function summarize(
  template: string,
  from: number,
  to: number,
  total: number,
): string {
  return template
    .replace('{from}', String(from))
    .replace('{to}', String(to))
    .replace('{total}', String(total));
}

function get(en: string, path: string): string {
  const value = path
    .split('.')
    .reduce<unknown>(
      (acc, part) =>
        acc !== null && typeof acc === 'object'
          ? (acc as Record<string, unknown>)[part]
          : undefined,
      (resources as unknown as Record<string, Record<string, unknown>>)[en],
    );
  if (typeof value !== 'string') throw new Error(`missing ${en}:${path}`);
  return value;
}

const CASES: Array<{
  path: string;
  en: string;
  ar: string;
  enEmpty: string;
  arEmpty: string;
}> = [
  {
    path: 'item.pagination.summary',
    en: '1–10 of 42',
    ar: '1–10 من 42',
    enEmpty: '0–0 of 0',
    arEmpty: '0–0 من 0',
  },
  {
    path: 'stock-movement.pagination.summary',
    en: '1–10 of 42',
    ar: '1–10 من 42',
    enEmpty: '0–0 of 0',
    arEmpty: '0–0 من 0',
  },
  {
    path: 'inventory-adjustment.pagination.showing',
    en: 'Showing 1 to 10 of 42 adjustments',
    ar: 'عرض 1 إلى 10 من أصل 42 تسوية',
    enEmpty: 'Showing 0 to 0 of 0 adjustments',
    arEmpty: 'عرض 0 إلى 0 من أصل 0 تسوية',
  },
  {
    path: 'warehouse.pagination.summary',
    en: '1–10 of 42',
    ar: '1–10 من 42',
    enEmpty: '0–0 of 0',
    arEmpty: '0–0 من 0',
  },
  {
    path: 'inventory-transfer.ui.summary',
    en: 'Showing 1 to 10 of 42 transfers',
    ar: 'عرض 1 إلى 10 من 42 تحويل',
    enEmpty: 'Showing 0 to 0 of 0 transfers',
    arEmpty: 'عرض 0 إلى 0 من 0 تحويل',
  },
];

describe('pagination summaries', () => {
  it.each(CASES)(
    '$path renders without placeholders',
    ({ path, en, ar, enEmpty, arEmpty }) => {
      expect(summarize(get('en', path), 1, 10, 42)).toBe(en);
      expect(summarize(get('ar', path), 1, 10, 42)).toBe(ar);
      expect(summarize(get('en', path), 0, 0, 0)).toBe(enEmpty);
      expect(summarize(get('ar', path), 0, 0, 0)).toBe(arEmpty);
      for (const lang of ['en', 'ar'] as const) {
        const rendered = summarize(get(lang, path), 1, 10, 42);
        expect(rendered).not.toContain('{');
        expect(rendered).not.toContain('}');
      }
    },
  );
});
