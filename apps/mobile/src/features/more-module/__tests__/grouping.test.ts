import { describe, expect, it } from 'vitest';
import {
  groupSidebar,
  MORE_SECTION_ORDER,
  SIDEBAR_HEADING_TO_MORE_SECTION,
} from '../lib/grouping';
import type { SidebarDto } from '@avuny/contracts/sidebar';

/**
 * Fixture is a real sidebar shape: heading names from SIDEBAR_GROUPS and
 * option names/labels/paths from the module registry
 * (`packages/contracts/src/modules/registry.ts`,
 * `packages/contracts/src/sidebar/constants.ts`). No option names are
 * invented — every row below is a registry module with a sidebar entry.
 */
const FULL_SIDEBAR: SidebarDto = [
  {
    id: 'heading-users',
    name: 'users',
    label: 'Users',
    icon: 'users',
    options: [
      { id: 'opt-role', name: 'role', label: 'Roles', icon: 'shield-check', path: '/roles' },
      {
        id: 'opt-organization-user',
        name: 'organizationUser',
        label: 'Members',
        icon: 'users-round',
        path: '/users',
      },
    ],
  },
  {
    id: 'heading-sales',
    name: 'sales',
    label: 'Sales',
    icon: 'badge-percent',
    options: [
      { id: 'opt-customer', name: 'customer', label: 'Customers', icon: 'contact', path: '/customers' },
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
        icon: 'badge-dollar-sign',
        path: '/customer-payments',
      },
    ],
  },
  {
    id: 'heading-crm',
    name: 'crm',
    label: 'CRM',
    icon: 'handshake',
    options: [
      { id: 'opt-lead', name: 'lead', label: 'Leads', icon: 'user-plus', path: '/crm/leads' },
      {
        id: 'opt-opportunity',
        name: 'opportunity',
        label: 'Deals',
        icon: 'target',
        path: '/crm/opportunities',
      },
    ],
  },
  {
    id: 'heading-purchases',
    name: 'purchases',
    label: 'Purchases',
    icon: 'shopping-cart',
    options: [
      { id: 'opt-vendor', name: 'vendor', label: 'Vendors', icon: 'truck', path: '/vendors' },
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
    options: [
      { id: 'opt-item', name: 'item', label: 'Items', icon: 'package', path: '/items' },
      {
        id: 'opt-warehouse',
        name: 'warehouse',
        label: 'Warehouses',
        icon: 'warehouse',
        path: '/warehouses',
      },
      {
        id: 'opt-inventory-adjustment',
        name: 'inventoryAdjustment',
        label: 'Inventory adjustments',
        icon: 'sliders',
        path: '/inventory-adjustments',
      },
      {
        id: 'opt-inventory-transfer',
        name: 'inventoryTransfer',
        label: 'Inventory transfers',
        icon: 'truck',
        path: '/inventory-transfers',
      },
    ],
  },
  {
    id: 'heading-accounting',
    name: 'accounting',
    label: 'Accounting',
    icon: 'calculator',
    options: [
      {
        id: 'opt-accounting',
        name: 'accounting',
        label: 'Accounting',
        icon: 'book-open',
        path: '/accounting',
      },
    ],
  },
];

describe('SIDEBAR_HEADING_TO_MORE_SECTION', () => {
  it('covers every server sidebar group', () => {
    expect(Object.keys(SIDEBAR_HEADING_TO_MORE_SECTION).sort()).toEqual([
      'accounting',
      'crm',
      'hr',
      'inventory',
      'purchases',
      'sales',
      'users',
    ]);
  });

  it('maps the commerce groups to Business', () => {
    expect(SIDEBAR_HEADING_TO_MORE_SECTION.sales).toBe('business');
    expect(SIDEBAR_HEADING_TO_MORE_SECTION.crm).toBe('business');
    expect(SIDEBAR_HEADING_TO_MORE_SECTION.purchases).toBe('business');
  });

  it('maps inventory, accounting, users and hr to their own sections', () => {
    expect(SIDEBAR_HEADING_TO_MORE_SECTION.inventory).toBe('inventory');
    expect(SIDEBAR_HEADING_TO_MORE_SECTION.accounting).toBe('finance');
    expect(SIDEBAR_HEADING_TO_MORE_SECTION.users).toBe('administration');
    expect(SIDEBAR_HEADING_TO_MORE_SECTION.hr).toBe('peopleOperations');
  });
});

describe('MORE_SECTION_ORDER', () => {
  it('lists the brief sections in display order, including the currently empty People and operations section', () => {
    expect(MORE_SECTION_ORDER).toEqual([
      'business',
      'inventory',
      'finance',
      'peopleOperations',
      'administration',
    ]);
  });
});

describe('groupSidebar', () => {
  it('buckets the six fixture headings into the brief sections, in brief order', () => {
    const sections = groupSidebar(FULL_SIDEBAR);
    expect(sections.map((s) => s.id)).toEqual([
      'business',
      'inventory',
      'finance',
      'administration',
    ]);
  });

  it('merges sales, crm and purchases into one Business section in server order', () => {
    const [business] = groupSidebar(FULL_SIDEBAR);
    expect(business?.id).toBe('business');
    expect(business?.modules.map((m) => m.key)).toEqual([
      'customer',
      'salesInvoice',
      'customerPayment',
      'lead',
      'opportunity',
      'vendor',
      'vendorBill',
    ]);
  });

  it('keeps the inventory and finance rows, with the single Accounting option as the whole Finance section', () => {
    const sections = groupSidebar(FULL_SIDEBAR);
    const inventory = sections.find((s) => s.id === 'inventory');
    expect(inventory?.modules.map((m) => m.key)).toEqual([
      'item',
      'warehouse',
      'inventoryAdjustment',
      'inventoryTransfer',
    ]);
    const finance = sections.find((s) => s.id === 'finance');
    expect(finance?.modules.map((m) => m.key)).toEqual(['accounting']);
  });

  it('puts the users group in Administration', () => {
    const sections = groupSidebar(FULL_SIDEBAR);
    const admin = sections.find((s) => s.id === 'administration');
    expect(admin?.modules.map((m) => m.key)).toEqual([
      'role',
      'organizationUser',
    ]);
  });

  it('never produces a People and operations section from a sidebar with no hr heading — no HR module has a sidebar entry yet', () => {
    const sections = groupSidebar(FULL_SIDEBAR);
    expect(sections.some((s) => s.id === 'peopleOperations')).toBe(false);
  });

  it('returns an empty list for an empty sidebar', () => {
    expect(groupSidebar([])).toEqual([]);
  });

  it('omits headings that have no options', () => {
    const sidebar: SidebarDto = [
      {
        id: 'heading-sales',
        name: 'sales',
        label: 'Sales',
        icon: 'badge-percent',
        options: [],
      },
      {
        id: 'heading-inventory',
        name: 'inventory',
        label: 'Inventory',
        icon: 'boxes',
        options: [
          { id: 'opt-item', name: 'item', label: 'Items', icon: 'package', path: '/items' },
        ],
      },
    ];
    expect(groupSidebar(sidebar).map((s) => s.id)).toEqual(['inventory']);
  });

  it('keeps the server-localised label and the registry path on each row', () => {
    const [business] = groupSidebar(FULL_SIDEBAR);
    const invoice = business?.modules.find((m) => m.key === 'salesInvoice');
    expect(invoice).toEqual({
      key: 'salesInvoice',
      label: 'Sales invoices',
      path: '/sales-invoices',
      icon: 'file-text',
    });
  });
});
