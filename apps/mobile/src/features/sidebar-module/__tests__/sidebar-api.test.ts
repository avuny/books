import { describe, expect, it } from 'vitest';
import {
  normalizeSidebar,
  sidebarHasOption,
} from '../sidebar-api';
import type { SidebarDto } from '../types';

/**
 * Fixture is a real sidebar shape: heading names from SIDEBAR_GROUPS and
 * option names from the registry-derived SidebarOptionName enum
 * (`packages/contracts/src/modules/registry.ts`,
 * `packages/contracts/src/sidebar/constants.ts`). Labels/paths match the
 * registry entries for those modules; no option names are invented.
 */
const SIDEBAR: SidebarDto = [
  {
    id: 'heading-sales',
    name: 'sales',
    label: 'Sales',
    icon: 'badge-percent',
    options: [
      {
        id: 'opt-sales-invoice',
        name: 'salesInvoice',
        label: 'Sales invoices',
        icon: 'file-text',
        path: '/sales-invoices',
      },
      {
        id: 'opt-customer-payment',
        name: 'customerPayment',
        label: 'Customer payments',
        icon: 'wallet',
        path: '/customer-payments',
      },
    ],
  },
  {
    id: 'heading-purchases',
    name: 'purchases',
    label: 'Purchases',
    icon: 'shopping-cart',
    options: [
      {
        id: 'opt-vendor-bill',
        name: 'vendorBill',
        label: 'Vendor bills',
        icon: 'file-text',
        path: '/vendor-bills',
      },
    ],
  },
  {
    id: 'heading-inventory',
    name: 'inventory',
    label: 'Inventory',
    icon: 'boxes',
    options: [],
  },
];

describe('normalizeSidebar', () => {
  it('accepts the success envelope and keeps heading order', () => {
    const sidebar = normalizeSidebar({ success: true, data: SIDEBAR });
    expect(sidebar).toHaveLength(3);
    expect(sidebar[0]?.name).toBe('sales');
    expect(sidebar[0]?.options).toHaveLength(2);
    expect(sidebar[2]?.options).toEqual([]);
  });

  it('accepts an empty sidebar', () => {
    expect(normalizeSidebar({ success: true, data: [] })).toEqual([]);
  });

  it('rejects a body without the success envelope or with a bad option', () => {
    expect(() => normalizeSidebar(SIDEBAR)).toThrow();
    expect(() =>
      normalizeSidebar({
        success: true,
        data: [
          {
            id: 'h',
            name: 'sales',
            label: 'Sales',
            icon: null,
            options: [{ id: 'o', name: 'notARealOption', label: 'x', icon: null, path: '/' }],
          },
        ],
      }),
    ).toThrow();
  });
});

// `sidebarImpliesCreate` was removed 2026-12-01: the Create sheet and
// quick actions now gate on the per-key `useMyPermissions` snapshot
// (`GET /roles/me/organizations/{orgId}/permissions`), so inferring
// `create` from sidebar visibility is no longer needed — and was never
// authoritative (a visible option only proves at least one of
// read/create/update/delete). `sidebarHasOption` stays as the honest
// visibility predicate for the sidebar response itself.
describe('sidebarHasOption', () => {
  it('finds a visible module in any heading', () => {
    expect(sidebarHasOption(SIDEBAR, 'salesInvoice')).toBe(true);
    expect(sidebarHasOption(SIDEBAR, 'vendorBill')).toBe(true);
    expect(sidebarHasOption(SIDEBAR, 'customerPayment')).toBe(true);
  });

  it('returns false for a module that is not visible', () => {
    expect(sidebarHasOption(SIDEBAR, 'item')).toBe(false);
  });

  it('returns false for an empty sidebar', () => {
    expect(sidebarHasOption([], 'salesInvoice')).toBe(false);
  });
});
