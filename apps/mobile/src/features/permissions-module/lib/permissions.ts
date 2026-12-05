/**
 * Per-key permission gating — pure helpers (RN-free, no network).
 * Tested in `__tests__/permissions.test.ts`.
 *
 * Source of truth: `GET /roles/me/organizations/{orgId}/permissions`
 * (`getMyPermissions`, mounted at `/roles` — see
 * `apps/server/src/api/modules/role/hono-routes/my-permissions.route.ts`).
 * The endpoint returns the caller's effective permissions in the org
 * (`MyPermissionsDtoSchema` in `@avuny/contracts/role`): `isOwner` plus
 * the role statements. The evaluation itself lives in contracts
 * (`hasPermission` in `@avuny/contracts/role/rbac.ts` — deny wins,
 * wildcard `*` matches, no matching statement = implicit deny); this
 * module only adapts it to mobile's fail-closed UI rule and derives
 * the permission keys from the registry, never inventing them.
 *
 * Permission keys are derived from the contracts permission catalog
 * (`PERMISSION_CATALOG` in `@avuny/contracts/role`, itself derived
 * from the module registry
 * `packages/contracts/src/modules/registry.ts`): a catalog entry's
 * snake_case resource (`vendor_bill`) becomes the camelCase sidebar
 * module key (`vendorBill`) and the hyphenated permission resource
 * (`vendor-bill`), so `create` on `vendorBill` is the registry key
 * `create:vendor-bill` — the same key the server route checks
 * (`apps/server/src/api/modules/vendor-bill/hono-routes/create-vendor-bill.route.ts`).
 * An action that is not grantable in the registry (event-only, e.g.
 * `create_journal` on `accounting`) has no key: `permissionKeyFor`
 * returns `null` and the caller must gate on the closest grantable
 * key and note the gap — never invent one.
 *
 * Fail-closed: every helper here returns `false` when the snapshot is
 * missing (not loaded, or the query failed). UI hiding is cosmetic —
 * the server 403 remains the enforcement — but a button must not be
 * offered on the basis of permissions the client could not load.
 */
import {
  hasPermission as contractsHasPermission,
  PERMISSION_CATALOG,
  type PermissionSnapshot,
} from '@avuny/contracts/role';
import type { SidebarOptionName } from '@avuny/contracts/sidebar';

export type { PermissionSnapshot } from '@avuny/contracts/role';

const snakeToCamel = (value: string): string =>
  value.replace(/_([a-z])/g, (_match, c: string) => c.toUpperCase());

const snakeToKebab = (value: string): string => value.replace(/_/g, '-');

/**
 * Registry module key (camelCase sidebar name) → its grantable actions
 * → the exact permission key the server checks. Built once from
 * `PERMISSION_CATALOG`; a module/action absent from the catalog has
 * no entry here.
 */
const MODULE_PERMISSION_KEYS: ReadonlyMap<
  string,
  ReadonlyMap<string, string>
> = new Map(
  PERMISSION_CATALOG.map((entry) => [
    snakeToCamel(entry.resource),
    new Map(
      entry.actions.map(
        (action) =>
          [action, `${action}:${snakeToKebab(entry.resource)}`] as const,
      ),
    ),
  ]),
);

/**
 * The exact permission key for `action` on `moduleKey`, or `null`
 * when the registry grants no such permission (event-only action, or
 * unknown module). Never invents a key.
 */
export function permissionKeyFor(
  moduleKey: SidebarOptionName,
  action: string,
): string | null {
  return MODULE_PERMISSION_KEYS.get(moduleKey)?.get(action) ?? null;
}

/**
 * Fail-closed permission check against a loaded snapshot. `undefined`
 * / `null` (not loaded, or the query failed) is always `false` — the
 * caller must not offer the gated action. A malformed key also fails
 * closed instead of throwing: a typo in a gating call must hide a
 * button, never crash the screen (the contracts helper throws on a
 * malformed key by design; the UI layer swallows that into a deny).
 */
export function hasPermission(
  snapshot: PermissionSnapshot | undefined | null,
  key: string,
  resourceId?: string,
): boolean {
  if (!snapshot) return false;
  try {
    return contractsHasPermission(snapshot, key, resourceId);
  } catch {
    return false;
  }
}

/**
 * Fail-closed check for one grantable action on one registry module.
 * Returns `false` when the snapshot is missing OR the registry grants
 * no such action (no key exists) — the caller gates on the closest
 * existing key instead and notes the gap.
 */
export function hasModulePermission(
  snapshot: PermissionSnapshot | undefined | null,
  moduleKey: SidebarOptionName,
  action: string,
): boolean {
  const key = permissionKeyFor(moduleKey, action);
  if (!key) return false;
  return hasPermission(snapshot, key);
}

/** Fail-closed `read:<module>` — whether the module may be opened. */
export function canReadModule(
  snapshot: PermissionSnapshot | undefined | null,
  moduleKey: SidebarOptionName,
): boolean {
  return hasModulePermission(snapshot, moduleKey, 'read');
}

/** Fail-closed `create:<module>` — whether a create may be offered. */
export function canCreateModule(
  snapshot: PermissionSnapshot | undefined | null,
  moduleKey: SidebarOptionName,
): boolean {
  return hasModulePermission(snapshot, moduleKey, 'create');
}
