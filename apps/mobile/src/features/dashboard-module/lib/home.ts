/**
 * Home-screen pure logic (RN-free, no network): org initials, quick-action
 * gating, activity grouping, chart totals. Tested in
 * `__tests__/home.test.ts` without any API client import.
 *
 * Deliberate omissions (AUDIT.md §c — no backend exists for these):
 * - No greeting: no `greeting` / "good morning" key exists in any contracts
 *   locale (checked 2026-12-01), so no greeting function lives here. The
 *   header shows the org name + the dashboard subtitle instead. Do not
 *   invent a locale key or hard-code a greeting.
 * - No "Record expense" quick action: there is no `expense` module in
 *   `packages/contracts/src/modules/registry.ts` and no expense route in
 *   `apps/server/src/api/routes.ts`, so there is no sidebar option to gate
 *   it on and no endpoint to call. It is omitted, not faked.
 * - No "Create invoice" quick action: no standalone invoice-create
 *   screen exists on mobile or on web — invoices are created from a
 *   POSTED delivery (`CreateInvoiceFromDeliveryDialog` on web,
 *   `POST /sales-invoices/from-delivery` on the server), and mobile
 *   has no from-delivery flow yet. The action is omitted, not faked;
 *   see TODO.md. It was removed 2026-12-01 (Phase 4 workstream B)
 *   when the quick actions were wired to real destinations: before
 *   that it rendered a button that did nothing.
 * - No notifications: gap 1, no backend. Nothing here renders a badge.
 * - No user profile/avatar data: gap 4, no `GET /me` endpoint. The avatar
 *   is the org's initials (`orgInitials`), never a person's name.
 */
import type { PermissionSnapshot } from '@avuny/contracts/role';
import type { SidebarOptionName } from '@avuny/contracts/sidebar';
import { hasModulePermission } from '../../permissions-module/lib/permissions';
import type { ChartData, RecentActivityRow } from '../dashboard-api';

/* ------------------------------ org avatar ------------------------------ */

/**
 * Initials for the org avatar circle: first letters of the first two
 * words, or the first two characters of a single word. Arabic names work
 * the same way (`toUpperCase` is a no-op on them). Empty name -> ''.
 */
export function orgInitials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean);
  if (words.length === 0) return '';
  if (words.length === 1) return words[0]!.slice(0, 2).toUpperCase();
  return `${words[0]![0] ?? ''}${words[1]![0] ?? ''}`.toUpperCase();
}

/* ---------------------------- quick actions ----------------------------- */

/**
 * Quick actions the Home screen can offer. Each maps to the registry
 * module whose `create` permission gates it — resolved through the
 * permission catalog (`permissionKeyFor`), e.g. `customerPayment` →
 * `create:customer-payment`, the same key the server create route
 * checks. This replaces the old sidebar-visibility inference
 * (`sidebarImpliesCreate` — a visible option only meant the caller
 * held at least one grantable action, so a read-only user was
 * offered creates that 403'd at submit).
 *
 * Order is the brief's order. `record_expense` is deliberately absent:
 * no expense module/endpoint exists (see the header comment).
 */
export type QuickActionKey =
  | 'record_payment'
  | 'create_sales_order'
  | 'add_customer'
  | 'create_purchase_order'
  | 'add_item'
  | 'stock_adjustment';

export const QUICK_ACTION_ORDER: readonly QuickActionKey[] = [
  'record_payment',
  'create_sales_order',
  'add_customer',
  'create_purchase_order',
  'add_item',
  'stock_adjustment',
];

/** Registry module keys (camelCase) behind each action. `customer` — not
 * `party` — is the registry/sidebar key for customers
 * (`packages/contracts/src/modules/registry.ts`: `customer`, `vendor`). */
export const QUICK_ACTION_MODULES: Record<QuickActionKey, SidebarOptionName> =
  {
    record_payment: 'customerPayment',
    create_sales_order: 'salesOrder',
    add_customer: 'customer',
    create_purchase_order: 'purchaseOrder',
    add_item: 'item',
    stock_adjustment: 'inventoryAdjustment',
  };

/**
 * The quick actions whose `create` permission the caller holds for
 * this user+org, in brief order. `null` / `undefined` (permissions
 * not loaded / failed) shows nothing rather than ungated actions —
 * fail closed, like the Create sheet. Kept free of the API client:
 * the caller passes the already-loaded snapshot
 * (`useMyPermissions`).
 */
export function visibleQuickActions(
  permissions: PermissionSnapshot | undefined | null,
): QuickActionKey[] {
  if (!permissions) return [];
  return QUICK_ACTION_ORDER.filter((key) =>
    hasModulePermission(permissions, QUICK_ACTION_MODULES[key], 'create'),
  );
}

/**
 * Destination for a quick action: the real Phase 3 route for that
 * flow, or `null` when there is no org (or no destination — every
 * key in `QUICK_ACTION_ORDER` has one; a key with none must not be
 * added to the order). The route decides what to do with `null`
 * (nothing: no dead navigation, no dialog). Mirrors
 * `createActionHref` in `src/lib/navigation/create-actions.ts`.
 */
export function quickActionHref(
  key: QuickActionKey,
  orgId: string,
): string | null {
  if (!orgId) return null;
  const org = encodeURIComponent(orgId);
  switch (key) {
    case 'record_payment':
      return `/organization/${org}/customer-payments/record`;
    case 'create_sales_order':
      return `/organization/${org}/sales-orders/create`;
    case 'add_customer':
      return `/organization/${org}/customers/create`;
    case 'create_purchase_order':
      return `/organization/${org}/purchase-orders/create`;
    case 'add_item':
      return `/organization/${org}/items/create`;
    case 'stock_adjustment':
      return `/organization/${org}/inventory-adjustments/create`;
  }
}

/* ---------------------------- activity feed ----------------------------- */

/** Local `YYYY-MM-DD` for a Date (org/user local time, not UTC). */
export function localDateKey(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

export type ActivityGroupKey = 'today' | 'yesterday' | 'earlier';

export interface ActivityGroup {
  key: ActivityGroupKey;
  rows: RecentActivityRow[];
}

/**
 * Group `recent_activity` rows (already newest-first from the server)
 * by their `date` (first 10 chars, `YYYY-MM-DD`) relative to `now`:
 * today, yesterday, earlier. Only non-empty groups are returned, in
 * that order; row order inside a group is preserved. The feed is the
 * widget's 10 rows only — there is no pagination or "view all"
 * (AUDIT.md gap 2: no feed endpoint exists).
 */
export function groupActivityRows(
  rows: readonly RecentActivityRow[],
  now: Date,
): ActivityGroup[] {
  const today = localDateKey(now);
  const yesterdayDate = new Date(now);
  yesterdayDate.setDate(yesterdayDate.getDate() - 1);
  const yesterday = localDateKey(yesterdayDate);
  const groups: ActivityGroup[] = [
    { key: 'today', rows: [] },
    { key: 'yesterday', rows: [] },
    { key: 'earlier', rows: [] },
  ];
  for (const row of rows) {
    const day = row.date.slice(0, 10);
    const group =
      day === today
        ? groups[0]!
        : day === yesterday
          ? groups[1]!
          : groups[2]!;
    group.rows.push(row);
  }
  return groups.filter((group) => group.rows.length > 0);
}

/* ------------------------------ chart ----------------------------------- */

/** Exact per-series totals (minor-unit strings, BigInt math) for the
 * `main_chart` text summary. No chart is rendered (Phase 4); the Home
 * screen shows these totals as numbers only, never a fake chart. */
export function chartSeriesTotals(
  chart: ChartData,
): Array<{ key: ChartData['series'][number]['key']; total: string }> {
  return chart.series.map((series) => ({
    key: series.key,
    total: series.points.reduce(
      (acc, point) => (BigInt(acc) + BigInt(point.value)).toString(),
      '0',
    ),
  }));
}
