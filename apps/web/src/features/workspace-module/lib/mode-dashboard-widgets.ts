import {
  DASHBOARD_WIDGET_IDS,
  type DashboardWidgetId,
} from "@avuny/contracts/dashboard"
import type { WorkspaceWidget } from "../types"

/**
 * Binding a workspace widget to its dashboard card (#622 slice 3).
 *
 * The workspace response is authoritative for which widgets a mode shows and in
 * what order: the server already filtered by entitlement and permission and
 * sorted by position, so the client renders `widgets` in response order and
 * never re-filters or re-sorts. All the client decides is which card a
 * widget's handler names — `dashboard.<kebab-id>` in the catalog — and how
 * wide its assigned size sits in the grid. A handler this client does not know
 * renders as a label/description card, never invented data.
 */
export function dashboardWidgetIdForHandler(
  handler: string
): DashboardWidgetId | null {
  if (!handler.startsWith("dashboard.")) return null
  const id = handler.slice("dashboard.".length).replace(/-/g, "_")
  return (DASHBOARD_WIDGET_IDS as readonly string[]).includes(id)
    ? (id as DashboardWidgetId)
    : null
}

const SIZE_SPANS: Record<WorkspaceWidget["size"], string> = {
  kpi: "col-span-12 sm:col-span-6 xl:col-span-3",
  third: "col-span-12 md:col-span-6 xl:col-span-4",
  half: "col-span-12 md:col-span-6",
  wide: "col-span-12 xl:col-span-8",
}

export function widgetSizeSpan(size: WorkspaceWidget["size"]): string {
  return SIZE_SPANS[size]
}
