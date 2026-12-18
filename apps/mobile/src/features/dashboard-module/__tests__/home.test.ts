/**
 * Home-screen pure logic tests. No network, no React Native imports:
 * `lib/home.ts` only imports types, so these run without
 * `EXPO_PUBLIC_API_URL` (set anyway by the runner, like the other
 * feature tests). No greeting test exists: no greeting key exists in
 * contracts, so there is no greeting selection to test.
 */
import { describe, expect, it } from 'vitest';
import type {
  PermissionSnapshot,
  PermissionStatement,
} from '@avuny/contracts/role';
import type { RecentActivityRow } from '../dashboard-api';
import {
  chartSeriesTotals,
  groupActivityRows,
  localDateKey,
  orgInitials,
  QUICK_ACTION_ORDER,
  quickActionHref,
  visibleQuickActions,
} from '../lib/home';

function activityRow(overrides: Partial<RecentActivityRow>): RecentActivityRow {
  return {
    type: 'sales_invoice',
    id: 'row-1',
    number: 'INV-0001',
    date: '2026-12-01',
    amount: '10000',
    currency: 'EGP',
    counterparty: 'Acme',
    postedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

/**
 * Fixture is a real permission snapshot: `create:sales-order`,
 * `read:customer-payment`, … are registry keys
 * (`packages/contracts/src/modules/registry.ts` via
 * `PERMISSION_CATALOG`). The read-only case is the regression the
 * per-key gating fixes: `read:customer-payment` alone must NOT offer
 * "Record payment" (the old sidebar-visibility inference did).
 */
function snapshotWith(
  statements: PermissionSnapshot['statements'],
): PermissionSnapshot {
  return { isOwner: false, statements };
}

function snapshotWithCreates(
  moduleKeys: PermissionStatement['resource'][],
): PermissionSnapshot {
  return snapshotWith(
    moduleKeys.map((resource) => ({
      effect: 'allow' as const,
      resource,
      action: 'create' as const,
      resourceId: '*',
    })),
  );
}

describe('orgInitials', () => {
  it('takes the first letters of the first two words', () => {
    expect(orgInitials('Avuny Books')).toBe('AB');
    expect(orgInitials('  acme   trading co  ')).toBe('AT');
  });

  it('takes the first two characters of a single word', () => {
    expect(orgInitials('Acme')).toBe('AC');
    expect(orgInitials('A')).toBe('A');
  });

  it('returns empty for a blank name and keeps Arabic letters', () => {
    expect(orgInitials('   ')).toBe('');
    expect(orgInitials('شركة النور')).toBe('شا');
  });
});

describe('visibleQuickActions', () => {
  it('shows nothing when permissions have not loaded', () => {
    expect(visibleQuickActions(null)).toEqual([]);
    expect(visibleQuickActions(undefined)).toEqual([]);
  });

  it('shows only actions whose create permission is held, in brief order', () => {
    expect(
      visibleQuickActions(snapshotWithCreates(['item', 'customer_payment'])),
    ).toEqual(['record_payment', 'add_item']);
  });

  it('shows every action when every create permission is held', () => {
    expect(
      visibleQuickActions(
        snapshotWithCreates([
          'customer_payment',
          'sales_order',
          'customer',
          'purchase_order',
          'item',
          'inventory_adjustment',
        ]),
      ),
    ).toEqual([...QUICK_ACTION_ORDER]);
  });

  it('does NOT offer a create for read-only permission', () => {
    expect(
      visibleQuickActions(
        snapshotWith([
          {
            effect: 'allow',
            resource: 'customer_payment',
            action: 'read',
            resourceId: '*',
          },
        ]),
      ),
    ).toEqual([]);
  });

  it('never offers a record-expense action: no expense module exists', () => {
    expect(QUICK_ACTION_ORDER).not.toContain('record_expense');
  });

  it('never offers a create-invoice action: no standalone invoice-create flow exists', () => {
    // Invoices are created from a POSTED delivery only, and mobile
    // has no from-delivery flow yet — so no quick action may point
    // at an invoice create screen that does not exist.
    expect(QUICK_ACTION_ORDER).not.toContain('create_invoice');
    expect(visibleQuickActions(snapshotWithCreates(['sales_invoice']))).toEqual(
      [],
    );
  });
});

describe('quickActionHref', () => {
  it('resolves every quick action to its real Phase 3 route', () => {
    expect(quickActionHref('record_payment', 'org-1')).toBe(
      '/organization/org-1/customer-payments/record',
    );
    expect(quickActionHref('create_sales_order', 'org-1')).toBe(
      '/organization/org-1/sales-orders/create',
    );
    expect(quickActionHref('add_customer', 'org-1')).toBe(
      '/organization/org-1/customers/create',
    );
    expect(quickActionHref('create_purchase_order', 'org-1')).toBe(
      '/organization/org-1/purchase-orders/create',
    );
    expect(quickActionHref('add_item', 'org-1')).toBe(
      '/organization/org-1/items/create',
    );
    expect(quickActionHref('stock_adjustment', 'org-1')).toBe(
      '/organization/org-1/inventory-adjustments/create',
    );
  });

  it('returns null without an org — no dead navigation', () => {
    for (const key of QUICK_ACTION_ORDER) {
      expect(quickActionHref(key, '')).toBeNull();
    }
  });
});

describe('groupActivityRows', () => {
  it('groups by today / yesterday / earlier from the row date', () => {
    const now = new Date(2026, 11, 1, 12, 0, 0); // 1 Dec 2026, local
    const today = localDateKey(now);
    const yesterdayDate = new Date(now);
    yesterdayDate.setDate(yesterdayDate.getDate() - 1);
    const yesterday = localDateKey(yesterdayDate);
    const rows = [
      activityRow({ id: 't1', date: today }),
      activityRow({ id: 't2', date: today }),
      activityRow({ id: 'y1', date: yesterday }),
      activityRow({ id: 'e1', date: '2026-11-20' }),
      activityRow({ id: 'e2', date: '2026-10-05' }),
    ];
    const groups = groupActivityRows(rows, now);
    expect(groups.map((group) => group.key)).toEqual([
      'today',
      'yesterday',
      'earlier',
    ]);
    expect(groups[0]!.rows.map((row) => row.id)).toEqual(['t1', 't2']);
    expect(groups[1]!.rows.map((row) => row.id)).toEqual(['y1']);
    expect(groups[2]!.rows.map((row) => row.id)).toEqual(['e1', 'e2']);
  });

  it('omits empty groups and keeps an empty feed empty', () => {
    const now = new Date(2026, 11, 1, 12, 0, 0);
    expect(groupActivityRows([], now)).toEqual([]);
    expect(
      groupActivityRows(
        [activityRow({ id: 't1', date: localDateKey(now) })],
        now,
      ).map((group) => group.key),
    ).toEqual(['today']);
  });

  it('uses the calendar date, not the time of day', () => {
    const now = new Date(2026, 11, 1, 0, 30, 0);
    const rows = [
      activityRow({ id: 'late', date: '2026-11-30', postedAt: '2026-11-30T23:45:00.000Z' }),
    ];
    expect(groupActivityRows(rows, now).map((group) => group.key)).toEqual([
      'yesterday',
    ]);
  });
});

describe('chartSeriesTotals', () => {
  it('sums exact minor-unit strings without floating point', () => {
    expect(
      chartSeriesTotals({
        currency: 'EGP',
        series: [
          {
            key: 'income',
            basis: 'ledger',
            otherCurrencyCount: 0,
            points: [
              { month: '2026-11', value: '9007199254740993' },
              { month: '2026-12', value: '7' },
            ],
          },
          {
            key: 'expenses',
            basis: 'ledger',
            otherCurrencyCount: 0,
            points: [{ month: '2026-11', value: '-250' }],
          },
        ],
      }),
    ).toEqual([
      { key: 'income', total: '9007199254741000' },
      { key: 'expenses', total: '-250' },
    ]);
  });
});
