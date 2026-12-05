import { describe, expect, it } from 'vitest';
import {
  CREATE_ACTIONS,
  createActionHref,
  getVisibleCreateActions,
} from '../create-actions';
import type { PermissionSnapshot } from '@avuny/contracts/role';

/**
 * Fixtures are real permission statements: `create:vendor-bill`,
 * `read:vendor-bill`, … are registry keys
 * (`packages/contracts/src/modules/registry.ts` via
 * `PERMISSION_CATALOG`). The read-only case is the regression the
 * per-key gating fixes: `read:vendor-bill` alone must NOT offer
 * "New bill" (the old sidebar-visibility inference did).
 */
function snapshotWith(
  statements: PermissionSnapshot['statements'],
): PermissionSnapshot {
  return { isOwner: false, statements };
}

const ALL_CREATE: PermissionSnapshot = snapshotWith([
  { effect: 'allow', resource: 'vendor_bill', action: 'create', resourceId: '*' },
  { effect: 'allow', resource: 'customer', action: 'create', resourceId: '*' },
  {
    effect: 'allow',
    resource: 'inventory_adjustment',
    action: 'create',
    resourceId: '*',
  },
  {
    effect: 'allow',
    resource: 'customer_payment',
    action: 'create',
    resourceId: '*',
  },
]);

describe('getVisibleCreateActions', () => {
  it('offers all four actions when every create permission is held', () => {
    expect(getVisibleCreateActions(ALL_CREATE)).toEqual([
      'new-bill',
      'new-customer',
      'stock-adjustment',
      'record-payment',
    ]);
  });

  it('offers only the actions whose create permission is held', () => {
    expect(
      getVisibleCreateActions(
        snapshotWith([
          {
            effect: 'allow',
            resource: 'vendor_bill',
            action: 'create',
            resourceId: '*',
          },
        ]),
      ),
    ).toEqual(['new-bill']);
    expect(
      getVisibleCreateActions(
        snapshotWith([
          {
            effect: 'allow',
            resource: 'vendor_bill',
            action: 'create',
            resourceId: '*',
          },
          {
            effect: 'allow',
            resource: 'customer',
            action: 'create',
            resourceId: '*',
          },
        ]),
      ),
    ).toEqual(['new-bill', 'new-customer']);
  });

  it('does NOT offer a create for read-only permission', () => {
    // The regression: `read:vendor-bill` used to imply "New bill"
    // through sidebar visibility; the server then 403'd at submit.
    expect(
      getVisibleCreateActions(
        snapshotWith([
          {
            effect: 'allow',
            resource: 'vendor_bill',
            action: 'read',
            resourceId: '*',
          },
        ]),
      ),
    ).toEqual([]);
  });

  it('never offers a new-invoice action: no standalone invoice-create flow exists', () => {
    // Invoices are created from a POSTED delivery only, and mobile
    // has no from-delivery flow yet — so the sheet must not offer an
    // action that dead-ends.
    expect(CREATE_ACTIONS.map((action) => action.id)).not.toContain(
      'new-invoice',
    );
    expect(
      getVisibleCreateActions(
        snapshotWith([
          {
            effect: 'allow',
            resource: 'sales_invoice',
            action: 'create',
            resourceId: '*',
          },
        ]),
      ),
    ).toEqual([]);
  });

  it('offers nothing when no create permission is held', () => {
    expect(getVisibleCreateActions(snapshotWith([]))).toEqual([]);
  });

  it('fails CLOSED when permissions could not load (server enforces)', () => {
    // undefined = not loaded, query failed, or no org selected yet.
    // Offering creates then would let a read-only user open every
    // create form; the sheet shows an error/empty state with retry
    // instead (see the tab layout).
    expect(getVisibleCreateActions(undefined)).toEqual([]);
    expect(getVisibleCreateActions(null)).toEqual([]);
  });

  it('offers everything to the org owner', () => {
    expect(
      getVisibleCreateActions({ isOwner: true, statements: [] }),
    ).toEqual([
      'new-bill',
      'new-customer',
      'stock-adjustment',
      'record-payment',
    ]);
  });
});

describe('createActionHref', () => {
  it('resolves every sheet action to its real Phase 3 route', () => {
    expect(createActionHref('new-bill', 'org-1')).toBe(
      '/organization/org-1/vendor-bills/create',
    );
    expect(createActionHref('new-customer', 'org-1')).toBe(
      '/organization/org-1/customers/create',
    );
    expect(createActionHref('stock-adjustment', 'org-1')).toBe(
      '/organization/org-1/inventory-adjustments/create',
    );
    expect(createActionHref('record-payment', 'org-1')).toBe(
      '/organization/org-1/customer-payments/record',
    );
  });

  it('returns null without an org — no dead navigation', () => {
    for (const action of CREATE_ACTIONS) {
      expect(createActionHref(action.id, '')).toBeNull();
    }
  });
});
