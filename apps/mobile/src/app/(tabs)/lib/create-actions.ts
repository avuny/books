import type { PermissionSnapshot } from '@avuny/contracts/role';
import type { SidebarOptionName } from '../../../features/sidebar-module/types';
import { hasModulePermission } from '../../../features/permissions-module/lib/permissions';

/**
 * Create-sheet actions. Pure, string-free: the container translates
 * each id into its label with `t()` (contracts locales) and decides
 * the destination. The sheet itself never submits anything — a tap
 * navigates to the real Phase 3 create screen for that action.
 * Offline creates go through the sync outbox as captures when the
 * Phase 3 screens land; this sheet never POSTs a domain endpoint
 * directly.
 *
 * `new-invoice` was removed 2026-12-01 (Phase 4 workstream B): no
 * standalone invoice-create screen exists on mobile or on web —
 * invoices are created from a POSTED delivery
 * (`CreateInvoiceFromDeliveryDialog` on web,
 * `POST /sales-invoices/from-delivery` on the server), and mobile
 * has no from-delivery flow yet. Offering it showed a "not built
 * yet" dialog — a dead end. See TODO.md; every remaining action has
 * a real destination in `createActionHref`.
 */

export type CreateActionId =
  | 'new-bill'
  | 'new-customer'
  | 'stock-adjustment'
  | 'record-payment';

export interface CreateActionSpec {
  id: CreateActionId;
  /**
   * Registry module key (camelCase — the `name` field of a
   * `SidebarOptionDto`, derived from the module registry) whose
   * `create` permission gates this action. `customer` is the
   * `customer` module (party domain); the sidebar option is named
   * `customer`. The key is resolved through the permission catalog
   * (`permissionKeyFor`) — e.g. `vendorBill` → `create:vendor-bill`,
   * the same key the server create route checks.
   */
  moduleKey: SidebarOptionName;
}

/** Sheet order. All four actions, in the order the task lists them. */
export const CREATE_ACTIONS: readonly CreateActionSpec[] = [
  { id: 'new-bill', moduleKey: 'vendorBill' },
  { id: 'new-customer', moduleKey: 'customer' },
  { id: 'stock-adjustment', moduleKey: 'inventoryAdjustment' },
  { id: 'record-payment', moduleKey: 'customerPayment' },
];

/**
 * Which Create-sheet actions to offer for this caller's effective
 * permissions (`GET /roles/me/organizations/{orgId}/permissions`,
 * `useMyPermissions`).
 *
 * Gating is per-key: an action is offered iff the caller holds
 * `create:<module>` (deny wins; owner holds everything). This
 * replaces the old sidebar-visibility inference (`sidebarImpliesCreate`):
 * a visible sidebar option only meant the caller held AT LEAST ONE
 * grantable action on the module, so a caller with only
 * `read:vendor-bill` was offered "New bill" and failed at submit
 * with a server 403. The server 403 remains the enforcement; this
 * helper only decides what the sheet shows, never what is allowed.
 *
 * Fail CLOSED: when `permissions` is `undefined` — not loaded yet,
 * the query failed, or no org is selected — NO action is offered.
 * The sheet shows an error/empty state with retry instead of
 * offering creates it cannot verify (the old fail-open behaviour —
 * all four actions on a sidebar outage — is gone; see the tab
 * layout, which renders the error state).
 */
export function getVisibleCreateActions(
  permissions: PermissionSnapshot | undefined | null,
): CreateActionId[] {
  if (!permissions) return [];
  return CREATE_ACTIONS.filter((action) =>
    hasModulePermission(permissions, action.moduleKey, 'create'),
  ).map((action) => action.id);
}

/**
 * Destination for a Create-sheet action: the real Phase 3 create
 * screen for that flow, or `null` when there is no org. Every action
 * in `CREATE_ACTIONS` has a destination; an action with none must not
 * be added to the list (see the `new-invoice` note above). The
 * layout does nothing on `null` — no dead navigation, no dialog.
 */
export function createActionHref(
  actionId: CreateActionId,
  orgId: string,
): string | null {
  if (!orgId) return null;
  const org = encodeURIComponent(orgId);
  switch (actionId) {
    case 'new-bill':
      return `/organization/${org}/vendor-bills/create`;
    case 'new-customer':
      return `/organization/${org}/customers/create`;
    case 'stock-adjustment':
      return `/organization/${org}/inventory-adjustments/create`;
    case 'record-payment':
      return `/organization/${org}/customer-payments/record`;
  }
}
