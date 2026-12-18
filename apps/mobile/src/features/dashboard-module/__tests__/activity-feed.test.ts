/**
 * Activity-feed tap-through + pagination-contract tests. No network,
 * no React Native imports: `lib/activity-feed.ts` only imports types,
 * so these run without `EXPO_PUBLIC_API_URL`.
 *
 * The mapping is the contract the Home routes navigate by: a row
 * resolves to a real detail route, or to `null` — never to a
 * fabricated one.
 */
import { describe, expect, it } from 'vitest';
import type { RecentActivityRow } from '../dashboard-api';
import { activityDetailHref, widgetFeedPage } from '../lib/activity-feed';

function activityRow(overrides: Partial<RecentActivityRow>): RecentActivityRow {
  return {
    type: 'sales_invoice',
    id: 'doc-1',
    number: 'INV-0001',
    date: '2026-12-01',
    amount: '10000',
    currency: 'EGP',
    counterparty: 'Acme',
    postedAt: '2026-12-01T10:00:00.000Z',
    ...overrides,
  };
}

describe('activityDetailHref', () => {
  it('resolves the three types with a real detail route', () => {
    expect(
      activityDetailHref(
        activityRow({ type: 'sales_invoice', id: 'inv-1' }),
        'org-1',
      ),
    ).toBe('/organization/org-1/sales-invoices/inv-1');
    expect(
      activityDetailHref(
        activityRow({ type: 'vendor_bill', id: 'bill-2' }),
        'org-1',
      ),
    ).toBe('/organization/org-1/vendor-bills/bill-2');
    expect(
      activityDetailHref(
        activityRow({ type: 'vendor_payment', id: 'pay-3' }),
        'org-1',
      ),
    ).toBe('/organization/org-1/vendor-payments/pay-3');
  });

  it('returns null for a customer payment: no detail route exists', () => {
    expect(
      activityDetailHref(
        activityRow({ type: 'customer_payment', id: 'pay-4' }),
        'org-1',
      ),
    ).toBeNull();
  });

  it('returns null for receipts and deliveries: their detail routes need a parent order id the row does not carry', () => {
    expect(
      activityDetailHref(
        activityRow({ type: 'purchase_receipt', id: 'rec-5' }),
        'org-1',
      ),
    ).toBeNull();
    expect(
      activityDetailHref(
        activityRow({ type: 'sales_delivery', id: 'del-6' }),
        'org-1',
      ),
    ).toBeNull();
  });

  it('returns null for an unknown type and without an org — never a fabricated route', () => {
    expect(
      activityDetailHref(
        activityRow({ type: 'something_new' as never, id: 'x-1' }),
        'org-1',
      ),
    ).toBeNull();
    expect(
      activityDetailHref(activityRow({ type: 'sales_invoice' }), ''),
    ).toBeNull();
  });

  it('encodes org and document ids', () => {
    expect(
      activityDetailHref(
        activityRow({ type: 'sales_invoice', id: 'inv/1?x=2' }),
        'org 1',
      ),
    ).toBe('/organization/org%201/sales-invoices/inv%2F1%3Fx%3D2');
  });
});

describe('widgetFeedPage', () => {
  it('reports no next page: the widget rows are the whole feed', () => {
    expect(widgetFeedPage()).toEqual({
      hasMore: false,
      isLoadingMore: false,
    });
  });
});
