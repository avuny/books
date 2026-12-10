/**
 * Activity-feed tap-through + pagination contract (RN-free, no network).
 * Tested in `__tests__/activity-feed.test.ts` without any API client
 * import.
 *
 * Tap-through: a `recent_activity` row carries only the document `id`
 * (see `dashboard.activity.ts`: `ACTIVITY_LIMIT = 10`, one query per
 * type, newest POSTED first). Three of the six types resolve to a real
 * mobile detail route; the other three do not, and tapping them must
 * do nothing rather than navigate somewhere fabricated:
 * - `sales_invoice` -> `/organization/[orgId]/sales-invoices/[id]`
 * - `vendor_bill` -> `/organization/[orgId]/vendor-bills/[id]`
 * - `vendor_payment` -> `/organization/[orgId]/vendor-payments/[id]`
 * - `customer_payment` -> null: no customer-payment detail route
 *   exists (only the list and the record screen), so there is nowhere
 *   to open a single payment.
 * - `purchase_receipt` -> null: the receipt detail route is nested
 *   under its purchase order
 *   (`/purchase-orders/[orderId]/receipts/[receiptId]`) and the row
 *   carries no `orderId`. Guessing the order would be fabrication.
 * - `sales_delivery` -> null: same nesting problem under its sales
 *   order (`/sales-orders/[orderId]/deliveries/[deliveryId]`).
 * A flat receipt/delivery detail route, or an `orderId` on the row,
 * would unlock the last two; see TODO.md.
 *
 * The inert rows are also visually inert: the list renders a chevron
 * only on openable rows (`ActivityFeedItem showChevron`), so a
 * customer-payment / receipt / delivery row no longer looks
 * tappable — it used to be identical to an openable row except for
 * the missing press behaviour.
 *
 * Pagination: there is NO paginated feed endpoint — the widget's rows
 * are the whole feed (AUDIT.md gap 2). `ActivityFeedPage` is the
 * pagination-ready contract the feed list renders against: `hasMore`
 * is false and `onLoadMore`/`loadMoreLabel` are absent until such an
 * endpoint exists, so no phantom "load more" UI ever appears. The
 * container builds the page with `widgetFeedPage`, which always
 * reports `hasMore: false` for the widget source.
 */
import type { RecentActivityRow } from '../dashboard-api';

/** Detail route for a row, or `null` when no detail screen is reachable. */
export function activityDetailHref(
  row: RecentActivityRow,
  orgId: string,
): string | null {
  if (!orgId) return null;
  const org = encodeURIComponent(orgId);
  const id = encodeURIComponent(row.id);
  switch (row.type) {
    case 'sales_invoice':
      return `/organization/${org}/sales-invoices/${id}`;
    case 'vendor_bill':
      return `/organization/${org}/vendor-bills/${id}`;
    case 'vendor_payment':
      return `/organization/${org}/vendor-payments/${id}`;
    case 'customer_payment':
    case 'purchase_receipt':
    case 'sales_delivery':
      return null;
    default:
      return null;
  }
}

/**
 * Pagination-ready feed state, driven by the data source. The list
 * renders a Load More control only when `hasMore` is true AND an
 * `onLoadMore` handler AND a translated `loadMoreLabel` are present;
 * any of them missing means no control, never a dead button.
 */
export interface ActivityFeedPage {
  hasMore: boolean;
  isLoadingMore: boolean;
  onLoadMore?: () => void;
  loadMoreLabel?: string;
}

/**
 * The page for the `recent_activity` widget source: the widget returns
 * at most its capped rows and there is no endpoint for a next page,
 * so there is never more to load. Callers pass their own `onLoadMore`
 * / `loadMoreLabel` only when a paginated source exists.
 */
export function widgetFeedPage(): ActivityFeedPage {
  return { hasMore: false, isLoadingMore: false };
}
