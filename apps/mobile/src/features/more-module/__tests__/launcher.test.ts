import { describe, expect, it } from 'vitest';
import type { PermissionSnapshot } from '@avuny/contracts/role';
import { filterLauncherSections } from '../lib/launcher';
import type { MoreSection } from '../types';

/**
 * Fixture sections are grouped-sidebar shapes (`groupSidebar`
 * output): server-localised labels, registry module keys. The
 * unmapped keys below are the QA §2A dead taps — `role`,
 * `organizationUser`, `lead`, `salesCreditNote`, `itemCategory`,
 * `unit` — real sidebar options with no mobile screen.
 */
const SECTIONS: MoreSection[] = [
  {
    id: 'business',
    modules: [
      { key: 'customer', label: 'Customers', path: '/customers', icon: 'contact' },
      { key: 'salesOrder', label: 'Sales orders', path: '/sales-orders', icon: 'shopping-bag' },
      { key: 'lead', label: 'Leads', path: '/crm/leads', icon: 'user-plus' },
      { key: 'salesCreditNote', label: 'Credit notes', path: '/credit-notes', icon: 'file-text' },
    ],
  },
  {
    id: 'inventory',
    modules: [
      { key: 'item', label: 'Items', path: '/items', icon: 'boxes' },
      { key: 'itemCategory', label: 'Item categories', path: '/item-categories', icon: 'tag' },
      { key: 'unit', label: 'Units', path: '/units', icon: 'ruler' },
    ],
  },
  {
    id: 'finance',
    modules: [
      { key: 'accounting', label: 'Accounting', path: '/accounting', icon: 'calculator' },
    ],
  },
  {
    id: 'administration',
    modules: [
      { key: 'role', label: 'Roles', path: '/roles', icon: 'shield-check' },
      {
        key: 'organizationUser',
        label: 'Members',
        path: '/users',
        icon: 'users-round',
      },
    ],
  },
];

const LABELS = {
  banking: 'Cash & bank',
  journalEntries: 'Journal entries',
  reports: 'Financial reports',
};

function snapshotWith(
  statements: PermissionSnapshot['statements'],
): PermissionSnapshot {
  return { isOwner: false, statements };
}

const keysOf = (sections: MoreSection[]): string[] =>
  sections.flatMap((s) => s.modules.map((m) => m.key));

describe('filterLauncherSections', () => {
  it('drops rows with no mobile destination', () => {
    const out = filterLauncherSections(SECTIONS, undefined, LABELS);
    expect(keysOf(out)).toEqual([
      'customer',
      'salesOrder',
      'item',
      'accounting',
      'accountingBanking',
      'accountingJournalEntries',
      'accountingReports',
    ]);
    // The administration section is empty once its rows are dropped.
    expect(out.map((s) => s.id)).toEqual([
      'business',
      'inventory',
      'finance',
    ]);
  });

  it('appends the accounting sub-screens after the accounting row', () => {
    const out = filterLauncherSections(SECTIONS, undefined, LABELS);
    const finance = out.find((s) => s.id === 'finance')!;
    expect(finance.modules.map((m) => m.label)).toEqual([
      'Accounting',
      'Cash & bank',
      'Journal entries',
      'Financial reports',
    ]);
  });

  it('fails OPEN for navigation when permissions did not load', () => {
    // No snapshot: sidebar rows stay (the sidebar response is
    // already server-filtered by permission).
    expect(keysOf(filterLauncherSections(SECTIONS, undefined, LABELS))).toContain(
      'customer',
    );
    expect(keysOf(filterLauncherSections(SECTIONS, null, LABELS))).toContain(
      'item',
    );
  });

  it('drops rows the caller cannot read when the snapshot loaded', () => {
    const out = filterLauncherSections(
      SECTIONS,
      snapshotWith([
        { effect: 'allow', resource: 'customer', action: 'read', resourceId: '*' },
        { effect: 'allow', resource: 'item', action: 'read', resourceId: '*' },
      ]),
      LABELS,
    );
    // salesOrder + accounting are gone (no read grant); with them
    // go the accounting sub-rows.
    expect(keysOf(out)).toEqual(['customer', 'item']);
  });

  it('keeps the accounting sub-rows when read:accounting is held', () => {
    const out = filterLauncherSections(
      SECTIONS,
      snapshotWith([
        { effect: 'allow', resource: 'accounting', action: 'read', resourceId: '*' },
      ]),
      LABELS,
    );
    expect(keysOf(out)).toEqual([
      'accounting',
      'accountingBanking',
      'accountingJournalEntries',
      'accountingReports',
    ]);
  });
});
