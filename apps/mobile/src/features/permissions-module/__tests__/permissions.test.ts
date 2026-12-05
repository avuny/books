import { describe, expect, it } from 'vitest';
import {
  canCreateModule,
  canReadModule,
  hasModulePermission,
  hasPermission,
  permissionKeyFor,
  type PermissionSnapshot,
} from '../lib/permissions';
import { toPermissionSnapshot } from '../permissions-api';
import type { MyPermissionsDto } from '@avuny/contracts/role';

/**
 * Fixtures are real registry keys (`create:vendor-bill`,
 * `read:customer`, … — `packages/contracts/src/modules/registry.ts`
 * via `PERMISSION_CATALOG`). No key is invented: every key asserted
 * here is grantable in the registry, and the `null` cases are actions
 * the registry marks event-only (`create_journal` on `accounting`)
 * or modules with no such action.
 */
const MEMBER_STATEMENTS: PermissionSnapshot = {
  isOwner: false,
  statements: [
    { effect: 'allow', resource: 'vendor_bill', action: 'read', resourceId: '*' },
    { effect: 'allow', resource: 'vendor_bill', action: 'create', resourceId: '*' },
    { effect: 'allow', resource: 'customer', action: 'read', resourceId: '*' },
    { effect: 'allow', resource: 'inventory_adjustment', action: 'create', resourceId: '*' },
    { effect: 'allow', resource: 'inventory_adjustment', action: 'confirm', resourceId: '*' },
    { effect: 'deny', resource: 'inventory_adjustment', action: 'confirm', resourceId: '*' },
  ],
};

const OWNER: PermissionSnapshot = { isOwner: true, statements: [] };

describe('permissionKeyFor', () => {
  it('derives the exact registry key for a grantable action', () => {
    expect(permissionKeyFor('vendorBill', 'create')).toBe('create:vendor-bill');
    expect(permissionKeyFor('vendorBill', 'read')).toBe('read:vendor-bill');
    expect(permissionKeyFor('customer', 'create')).toBe('create:customer');
    expect(permissionKeyFor('customerPayment', 'create')).toBe(
      'create:customer-payment',
    );
    expect(permissionKeyFor('inventoryAdjustment', 'confirm')).toBe(
      'confirm:inventory-adjustment',
    );
    expect(permissionKeyFor('accounting', 'create')).toBe('create:accounting');
    expect(permissionKeyFor('organizationUser', 'read')).toBe(
      'read:organization-user',
    );
  });

  it('returns null for event-only actions and unknown modules', () => {
    // `create_journal` is logged only, never grantable (registry:
    // accounting actions) — there is no `create_journal:accounting` key.
    expect(permissionKeyFor('accounting', 'create_journal')).toBeNull();
    expect(permissionKeyFor('accounting', 'post_journal')).toBeNull();
    expect(
      permissionKeyFor('nonexistent' as never, 'read'),
    ).toBeNull();
  });
});

describe('hasPermission (fail-closed wrapper)', () => {
  it('returns false when the snapshot has not loaded', () => {
    expect(hasPermission(undefined, 'create:vendor-bill')).toBe(false);
    expect(hasPermission(null, 'create:vendor-bill')).toBe(false);
  });

  it('grants what the statements allow', () => {
    expect(hasPermission(MEMBER_STATEMENTS, 'create:vendor-bill')).toBe(true);
    expect(hasPermission(MEMBER_STATEMENTS, 'read:customer')).toBe(true);
    expect(hasPermission(MEMBER_STATEMENTS, 'create:customer')).toBe(false);
    expect(hasPermission(MEMBER_STATEMENTS, 'read:vendor-bill')).toBe(true);
    expect(hasPermission(MEMBER_STATEMENTS, 'delete:vendor-bill')).toBe(false);
  });

  it('deny beats allow for the same key', () => {
    expect(
      hasPermission(MEMBER_STATEMENTS, 'confirm:inventory-adjustment'),
    ).toBe(false);
  });

  it('an owner holds every key', () => {
    expect(hasPermission(OWNER, 'create:vendor-bill')).toBe(true);
    expect(hasPermission(OWNER, 'delete:organization-user')).toBe(true);
  });

  it('a malformed key fails closed instead of throwing', () => {
    expect(hasPermission(MEMBER_STATEMENTS, 'not-a-key')).toBe(false);
    expect(hasPermission(MEMBER_STATEMENTS, '')).toBe(false);
  });

  it('a wildcard statement grants', () => {
    const wildcard: PermissionSnapshot = {
      isOwner: false,
      statements: [
        { effect: 'allow', resource: '*', action: '*', resourceId: '*' },
      ],
    };
    expect(hasPermission(wildcard, 'create:item')).toBe(true);
  });
});

describe('hasModulePermission / canReadModule / canCreateModule', () => {
  it('checks the derived key for the module', () => {
    expect(
      hasModulePermission(MEMBER_STATEMENTS, 'vendorBill', 'create'),
    ).toBe(true);
    expect(
      hasModulePermission(MEMBER_STATEMENTS, 'customer', 'create'),
    ).toBe(false);
    expect(canReadModule(MEMBER_STATEMENTS, 'customer')).toBe(true);
    expect(canCreateModule(MEMBER_STATEMENTS, 'customer')).toBe(false);
    expect(canCreateModule(MEMBER_STATEMENTS, 'vendorBill')).toBe(true);
  });

  it('fails closed without a snapshot or without a registry key', () => {
    expect(canReadModule(undefined, 'vendorBill')).toBe(false);
    expect(canCreateModule(null, 'vendorBill')).toBe(false);
    // No grantable `create_journal` on accounting: no key, no grant.
    expect(
      hasModulePermission(MEMBER_STATEMENTS, 'accounting', 'create_journal'),
    ).toBe(false);
  });
});

describe('toPermissionSnapshot', () => {
  it('keeps owner + statements, including tokens the catalog does not know', () => {
    const dto: MyPermissionsDto = {
      isOwner: false,
      statements: [
        {
          effect: 'allow',
          resource: 'vendor_bill',
          action: 'create',
          resourceId: '*',
        },
        {
          effect: 'allow',
          resource: 'future_module',
          action: 'read',
          resourceId: '*',
        },
      ],
    };
    const snapshot = toPermissionSnapshot(dto);
    expect(snapshot.isOwner).toBe(false);
    expect(snapshot.statements).toHaveLength(2);
    // The evaluator is purely string-based, so a consistent spelling
    // would match — what makes the unknown token inert is that no
    // gating call ever asks for it: `permissionKeyFor` only derives
    // keys from the catalog, and `futureModule` is not in it.
    expect(permissionKeyFor('futureModule' as never, 'read')).toBeNull();
    expect(hasPermission(snapshot, 'create:vendor-bill')).toBe(true);
  });
});
